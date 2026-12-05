// Request to make a move
const CustomErrorType = require('../../errors/customErrorType');
const NotFoundError = require('../../errors/notFoundError');
const ForbiddenError = require('../../errors/forbiddenError');
const BadRequestError = require('../../errors/badRequestError');
const ConflictError = require('../../errors/conflictError');
const GameStatus = require('../../../utils/GameStatus.json');
const { resolveRuleSet, seatOf } = require('../../../utils/variants');

module.exports = async function (req, res) {
  let game;
  try {
    ///////////////////////////
    // Fetch and format data //
    ///////////////////////////
    const {
      saveGamestate,
      publishGameState,
      unpackGamestate,
      updateRevealedCards,
      countPasses,
      checkGameStateForWin,
      finishGame,
    } = sails.helpers.gameStates;
    const { execute, validate } = sails.helpers.gameStates.moves[req.body.moveType];
    game = await sails.helpers.lockGame(req.params.gameId);


    
    //////////////////////
    // Validate Request //
    //////////////////////
    if (!game) {
      throw new NotFoundError(`Could not find game ${ req.params.gameId }`);
    }

    const ruleSet = resolveRuleSet(game);
    const gameState = unpackGamestate(game.gameStates.at(-1), ruleSet);
    // Game must be in progress
    if (!game?.gameStates?.length || !gameState) {
      throw new BadRequestError('Game has not yet started');
    }

    // Requesting user must be in this game
    const playedBy = seatOf(game, req.session.usr);
    if (playedBy === null) {
      throw new ForbiddenError('You are not a player in this game!');
    }

    if ([ GameStatus.FINISHED, GameStatus.ARCHIVED ].includes(game.status)) {
      throw new ConflictError('game', game.id, 'Can\'t make move: this game is over');
    }

    // The game's variant must allow this kind of move, e.g. cutthroat has no concede
    if (ruleSet.disallowedMoveTypes.includes(req.body.moveType)) {
      throw new BadRequestError(`${req.body.moveType} is not allowed in ${ruleSet.playerCount}-player games`);
    }

    // Move must be legal in current state
    validate(gameState, req.body, playedBy, game.gameStates, ruleSet);

    ///////////////////////////////
    // Execute & Publish Changes //
    ///////////////////////////////
    const updatedState = updateRevealedCards(
      gameState,
      execute(gameState, req.body, playedBy, game.gameStates, ruleSet),
      ruleSet,
    );
    const gameStateRow = await saveGamestate(updatedState, ruleSet);
    game.gameStates.push(gameStateRow);
    const newGameState = { ...updatedState, id: gameStateRow.id };

    // If this move ended the game, record it before publishing
    const victory = checkGameStateForWin(newGameState, countPasses(game.gameStates, newGameState), ruleSet);
    const currentMatch = victory.gameOver ? await finishGame(game, victory) : undefined;

    await publishGameState(game, newGameState, ruleSet, currentMatch);
    await sails.helpers.unlockGame(game.lock);

    return res.ok();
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

    const message = err?.message ?? err ?? 'Error making move';
    switch (err?.code) {
      case CustomErrorType.NOT_FOUND:
        return res.status(404).json({ message });
      case CustomErrorType.FORBIDDEN:
        return res.forbidden({ message });
      case CustomErrorType.BAD_REQUEST:
        return res.badRequest({ message });
      case CustomErrorType.CONFLICT:
        return res.status(409).json({ message });
      default:
        return res.serverError({ message });
    }
  }
};
