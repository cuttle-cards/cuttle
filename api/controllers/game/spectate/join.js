const GameStatus = require('../../../../utils/GameStatus.json');
const { seatsOf, seatOf, resolveRuleSet } = require('../../../../utils/variants');

module.exports = async function (req, res) {
  let { gameId } = req.params;
  gameId = Number(gameId);

  try {
    const [ spectator, game ] = await Promise.all([
      User.findOne({ id: req.session.usr }),
      Game.findOne(gameId)
        .populate('gameStates')
        .populate('p0')
        .populate('p1')
        .populate('p2'),
    ]);

    if (!spectator) {
      return res.status(404).json({ message: `Couldn't find your user; please log out and log back in` });
    }

    if (!game) {
      return res.status(404).json({ message: `Can't find game ${gameId}` });
    }

    // Can't spectate if you're a player in an ongoing game
    const pNum = seatOf(game, spectator.id);
    if (game.status === GameStatus.STARTED && pNum !== null) {
      return res.status(409).json({ message: 'home.snackbar.cannotSpectate' });
    }

    // Can't spectate if the game hasn't started
    if (game.status === GameStatus.CREATED || !seatsOf(game).every((seat) => game[`p${seat}`])) {
      return res.badRequest({ message: 'home.snackbar.spectateTwoPlayers' });
    }

    if (!game.gameStates.length) {
      return res.badRequest({ message: 'home.snackbar.spectateNoGamestates' });
    }

    // Players may view their finished games with full visibility, but must
    // receive rematch events through their player room to keep new hands private.
    const userRelationship = pNum === null ? 'spectator' : `p${pNum}`;
    sails.sockets.join(req, `game_${gameId}_${userRelationship}`);

    // Add spectating users to table
    const spectatorAlreadyExisted = await UserSpectatingGame.updateOne(
      { gameSpectated: game.id, spectator: spectator.id }
    ).set({ activelySpectating: true });

    if (!spectatorAlreadyExisted) {
      await UserSpectatingGame.create({ gameSpectated: game.id, spectator: spectator.id });
    }

    const { unpackGamestate, createSocketEvents } = sails.helpers.gameStates;
    // Default to first gamestate for finished games, last for live ones
    let gameStateIndex = Number(req.query.gameStateIndex);
    const isValidGameStateIndex = Number.isInteger(gameStateIndex) && gameStateIndex >= -1;
    gameStateIndex = isValidGameStateIndex ? gameStateIndex :
      [ GameStatus.FINISHED, GameStatus.ARCHIVED ]
        .includes(game.status) ? 0 : -1;
    const packedGameState = game.gameStates.at(gameStateIndex);
    if (!packedGameState) {
      return res
        .status(404)
        .json({
          message: `Could not find game state ${gameStateIndex} for game ${game.id}`
        });
    }
    const ruleSet = resolveRuleSet(game);
    const gameState = unpackGamestate(game.gameStates.at(gameStateIndex), ruleSet);
    const socketEvents = await createSocketEvents(game, gameState, ruleSet);

    // Spectators of a finished game can jump between the games of its match; live
    // games skip this so the per-move path stays a single lookup
    if ([ GameStatus.FINISHED, GameStatus.ARCHIVED ].includes(game.status)) {
      const matchGames = await sails.helpers.getMatchGames(game);
      socketEvents.spectatorState.game = {
        ...socketEvents.spectatorState.game,
        matchGames,
      };
    }

    // Only notify others that a spectator joined, do not send full game state
    const payload = {
      gameId,
      change: 'spectatorJoined',
      username: spectator.username,
    };
    sails.helpers.broadcastGameEvent(gameId, payload);

    return res.ok(socketEvents.spectatorState);

  } catch (err) {

    return res.serverError(err);
  }
};
