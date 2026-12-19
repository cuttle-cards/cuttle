/**
 * Endpoint to request/decline playing again
 * If every player accepts the rematch, creates
 * a new game, rotating the seats so the next player goes first
 *
 * New game will be ranked/casual based on previous match
 * with name "p0Username VS p1Username {p0Wins}-{p1Wins}-{stalemates}",
 * listing every player and their wins in the first game's seating order
 */
const GameStatus = require('../../../utils/GameStatus.json');
const CustomErrorType = require('../../errors/customErrorType');
const ForbiddenError = require('../../errors/forbiddenError');
const { seatsOf, seatOf } = require('../../../utils/variants');

module.exports = async function (req, res) {
  let game;
  try {
    const { usr: userId } = req.session;
    let { gameId: oldGameId } = req.params;
    oldGameId = Number(oldGameId);
    const { rematch } = req.body;

    game = await sails.helpers.lockGame(oldGameId);

    // Early return if requesting user was not in the game
    const oldPNum = seatOf(game, userId);
    if (oldPNum === null) {
      throw new ForbiddenError('You are not a player in this game!');
    }

    // Determine whether to start new game
    const seats = seatsOf(game);
    const rematchVal = { [`p${oldPNum}Rematch`]: rematch };

    let gameUpdates = { ...rematchVal };

    const updatedGame = { ...game, ...gameUpdates };
    const everyoneWantsToRematch = seats.every((pNum) => updatedGame[`p${pNum}Rematch`]);

    if (!everyoneWantsToRematch) {
      const { id } = game;
      game = await Game.updateOne({ id }).set(gameUpdates);
      const payload = {
        change: 'rematch',
        game,
        pNum: oldPNum,
      };
      sails.helpers.broadcastGameEvent(id, payload);

      await sails.helpers.unlockGame(game.lock);
      return res.ok();
    }

    // Get all exisiting rematchGames to compute new game name & isRanked
    const [ rematchGames, currentMatch ] = await Promise.all([
      sails.helpers.getRematchGames(game),
      Match.findOne({ id: game.match }),
    ]);

    // List the players in the first game's seating, which every rematch rotates away from, so the
    // name keeps the same order for the whole series. Wins are tallied by user, not seat
    const [ firstGame ] = rematchGames;
    const currentPlayers = seats.map((pNum) => game[`p${pNum}`]);
    const seriesPlayers = seats.map((pNum) =>
      currentPlayers.find(({ id }) => id === firstGame[`p${pNum}`]));
    const winsBySeriesPlayer = seriesPlayers.map(({ id }) =>
      rematchGames.filter(({ winner }) => winner === id).length);
    const stalemates = rematchGames.filter(({ winner }) => !winner).length;

    // Set game name and isRanked
    const newName = `${seriesPlayers.map(({ username }) => username).join(' VS ')} ${[ ...winsBySeriesPlayer, stalemates ].join('-')}`;
    const shouldNewGameBeRanked = currentMatch?.winner ? false : game.isRanked;

    // Rotate the seats by one: p0 always starts, so the next player starts the new game.
    // A player in old seat k sits in new seat newSeatOf(k), which at two players swaps them
    const newPlayers = [ ...currentPlayers.slice(1), currentPlayers[0] ];
    const newSeatOf = (oldSeat) => (oldSeat - 1 + seats.length) % seats.length;

    // Create new game
    const newGame = await Game.create({
      name: newName,
      isRanked: shouldNewGameBeRanked,
      status: GameStatus.STARTED,
      playerCount: seats.length,
      ruleVariants: game.ruleVariants,
      ...Object.fromEntries(seats.flatMap((pNum) => [
        [ `p${pNum}`, newPlayers[pNum].id ],
        [ `p${pNum}Ready`, true ],
      ])),
      players: newPlayers.map(({ id }) => id),
    }).fetch();

    // Update old game's rematchGame & add players to new game
    gameUpdates.rematchGame = newGame.id;
    await Game.updateOne({ id: game.id }).set(gameUpdates);

    newGame.gameStates = [];
    seats.forEach((pNum) => {
      newGame[`p${pNum}`] = { ...newPlayers[pNum] };
    });
    // Deal cards in new game
    const newFullGame = await sails.helpers.gameStates.dealCards(newGame);
    const socketEvents = await sails.helpers.gameStates.createSocketEvents(newGame, newFullGame);

    const payload = {
      change: 'newGameForRematch',
      oldGameId,
      gameId: newGame.id,
    };

    // Subscribe each player to their new seat's room, and send them only that seat's perspective.
    // Both must follow the same rotation, or a player would see another player's hand
    seats.forEach((oldSeat) => {
      const oldRoom = `game_${oldGameId}_p${oldSeat}`;
      const newSeat = newSeatOf(oldSeat);
      sails.sockets.addRoomMembersToRooms(oldRoom, `game_${newGame.id}_p${newSeat}`);
      sails.sockets.broadcast(oldRoom, 'game', { newGame: socketEvents[`p${newSeat}State`].game, ...payload });
    });

    const spectatorRoom = `game_${oldGameId}_spectator`;
    sails.sockets.broadcast(spectatorRoom, 'game', { newGame: socketEvents.spectatorState.game, ...payload });

    await sails.helpers.unlockGame(game.lock);
    return res.ok({ newGameId: newGame.id });
  } catch (err) {
    ///////////////////
    // Handle Errors //
    ///////////////////
    // Ensure the game is unlocked
    try {
      await sails.helpers.unlockGame(game.lock);
    } catch (err) {
      // Swallow if unlockGame errors, then respond based on error type
    }

    const message = err.raw?.message ?? err;
    switch (err?.code) {
      case CustomErrorType.FORBIDDEN:
        return res.forbidden({ message });
      default:
        return res.serverError({ message });
    }
  }
};
