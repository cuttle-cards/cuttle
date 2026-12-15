const ForbiddenError = require('../../errors/forbiddenError');
const NotFoundError = require('../../errors/notFoundError');
const CustomErrorType = require('../../errors/customErrorType.js');
const { seatsOf, resolveRuleSet } = require('../../../utils/variants');

module.exports = async function (req, res) {
  let { gameId } = req.params;
  gameId = Number(gameId);
  const { usr: userId } = req.session;
  let game;
  let user;
  try {
    [ game, user ] = await Promise.all([
      sails.helpers.lockGame(gameId),
      User.findOne({ id: userId }),
    ]);
    
    if (!game) {
      throw new NotFoundError(`Can't find game ${ gameId }`);
    }

    if (!user) {
      throw new NotFoundError(`Can't find user ${ userId }`);
    }

    const seats = seatsOf(game);
    game.ruleSet = resolveRuleSet(game);
    game.players = seats
      .filter((pNum) => game[`p${pNum}`])
      .map((pNum) => ({ username: game[`p${pNum}`].username, pNum }));

    // Player already in game; re-subscribe and early return
    const existingPNum = seats.find((pNum) => game[`p${pNum}`]?.id === userId);

    // players carries the usernames, so reduce every seat to its username rather than send the
    // populated user records
    for (const pNum of seats) {
      game[`p${pNum}`] = game[`p${pNum}`]?.username ?? null;
    }
    if (existingPNum !== undefined) {
      // Join socket room for the correct player perspective for this game
      const roomName = `game_${gameId}_p${existingPNum}`;
      sails.sockets.join(req, roomName);

      await sails.helpers.unlockGame(game.lock);
      return res.ok({ game, username: user.username, pNum: existingPNum });
    }

    // Fast fail if game is full
    const gameIsFull = sails.helpers.isGameFull(game);
    if (gameIsFull) {
      throw new ForbiddenError('home.snackbar.cannotJoin');
    }

    // Players take the first empty seat
    const emptySeats = seats.filter((pNum) => !game[`p${pNum}`]);
    const [ pNum ] = emptySeats;
    if (pNum === undefined) {
      throw new ForbiddenError('home.snackbar.cannotJoin');
    }
    const gameUpdates = { [`p${pNum}`]: userId };
    if (emptySeats.length === 1) {
      sails.sockets.blast('gameFull', { id: game.id });
    }

    game.players.push({ username: user.username, pNum });
    game.players.sort((p1, p2) => p1.pNum - p2.pNum);

    // Join socket room for the correct player perspective for this game
    const roomName = `game_${gameId}_p${pNum}`;
    sails.sockets.join(req, roomName);

    await Game.updateOne({ id: gameId }).set(gameUpdates);
    await sails.helpers.unlockGame(game.lock);

    // Socket announcement that player joined game
    sails.sockets.blast(
      'join',
      {
        gameId,
        newPlayer: { username: user.username, pNum },
        newStatus: game.status,
      },
      req,
    );

    return res.ok({ game, username: user.username, pNum });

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

    const message = err?.raw?.message ?? err?.message ?? err;
    switch (err?.code) {
      case CustomErrorType.FORBIDDEN:
        return res.forbidden({ message });
      case CustomErrorType.NOT_FOUND:
        return res.status(404).json({ message });
      default:
        return res.serverError({ message });
    }
  }
};
