const CustomErrorType = require('../../errors/customErrorType');
const ForbiddenError = require('../../errors/forbiddenError');
const ConflictError = require('../../errors/conflictError');
const BadRequestError = require('../../errors/badRequestError');
const GameStatus = require('../../../utils/GameStatus.json');
const { STANDARD, seatsOf } = require('../../../utils/variants');

module.exports = async function (req, res) {
  // Query for game
  const { gameId } = req.params;
  let game;
  try {
    
    game =  await sails.helpers.lockGame(gameId);
    const seats = seatsOf(game);
    game.players = seats.map((seat) => game[`p${seat}`]);

    if (game.status !== GameStatus.CREATED || seats.every((seat) => game[`p${seat}Ready`])) {
      throw new ConflictError('Game', Number(gameId));
    }

    // Determine who is ready
    const pNum = seats.find((seat) => game[`p${seat}`]?.id === req.session.usr);
    if (pNum === undefined) {
      throw new ForbiddenError('lobby.error.forbidden');
    }
    const gameUpdates = { [`p${pNum}Ready`]: !game[`p${pNum}Ready`] };
    const allReady = seats.every((seat) => (seat === pNum ? gameUpdates[`p${pNum}Ready`] : game[`p${seat}Ready`]));

    // Start game if every player is ready
    if (allReady) {
      // Only the standard rule set exists until 3a (#1504) defines cutthroat's and how it deals, so
      // a three-player game can fill and ready, but not start
      if (seats.length !== STANDARD.playerCount) {
        throw new BadRequestError(`${seats.length}-player games can't be started yet`);
      }
      // Inform all clients this game has started
      sails.sockets.blast('gameStarted', { gameId: game.id });
      gameUpdates.status = GameStatus.STARTED;
      // Deal cards (also emits socket event)
      await Game.updateOne({ id: game.id }).set(gameUpdates);

      await sails.helpers.gameStates.dealCards({ ...game, ...gameUpdates });

    // Otherwise send socket message that player is ready
    } else {
      const { id: gameId } = game;
      await Game.updateOne({ id: gameId }).set(gameUpdates);
      const payload = {
        change: 'ready',
        userId: req.session.usr,
        pNum,
        gameId,
      };
      sails.helpers.broadcastGameEvent(gameId, payload);
    }

    await sails.helpers.unlockGame(game.lock);

    return res.ok();
  } catch (err) {
    ///////////////////
    // Handle Errors //
    ///////////////////
    // Ensure the game is unlocked
    try {
      await sails.helpers.unlockGame(game?.lock);
    } catch (err) {
      // Swallow if unlockGame errors, then respond based on error type
    }

    const message = err?.raw?.message ?? err?.message ?? err;
    switch (err?.code) {
      // Special 409 conflict response if game has already started
      // lets client know to navigate to GameView
      case CustomErrorType.CONFLICT:
        return res.status(409).json({ code: err.code, message: err.message, gameId: err.gameId });
      case CustomErrorType.FORBIDDEN:
        return res.forbidden({ message });
      case CustomErrorType.BAD_REQUEST:
        return res.badRequest({ message });
      default:
        return res.serverError({ message });
    }
  }
};
