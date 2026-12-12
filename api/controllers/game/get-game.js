const NotFoundError = require('../../errors/notFoundError');
const CustomErrorType = require('../../errors/customErrorType.js');
const GameStatus = require('../../../utils/GameStatus.json');
const { MAX_PLAYER_COUNT, resolveRuleSet, seatOf } = require('../../../utils/variants');

// Whether the move that ended this game may have failed to finish recording it: the game is
// still in progress, or it is ranked but was never added to a match
function mayBeUnrecorded(game) {
  return game.status === GameStatus.STARTED || (game.isRanked && !game.match);
}

module.exports = async function(req, res) {
  const { gameId } = req.params;
  try {
    const game = await Game.findOne({ id: gameId })
      .populate('p0')
      .populate('p1')
      .populate('p2')
      .populate('gameStates', { sort: 'createdAt ASC' })
      .populate('spectatingUsers');

    if (!game) {
      throw new NotFoundError(`Can't find Game ${ gameId }`);
    }

    // Room membership follows identity even when a finished game reveals cards.
    const gameIsFinished = [ GameStatus.FINISHED, GameStatus.ARCHIVED ].includes(game.status);
    const pNum = seatOf(game, req.session.usr);
    const userRelationship = pNum === null ? 'spectator' : `p${pNum}`;

    if (pNum === null) {
      // The spectator room sees every hand and the deck, so a player of a live game must never fall
      // back into it. Their seat column can only fall outside the game's seats if playerCount and
      // the seats disagree, so refuse the load rather than show them everything
      const holdsAnySeat = seatOf({ ...game, playerCount: MAX_PLAYER_COUNT }, req.session.usr) !== null;
      if (game.status === GameStatus.STARTED && holdsAnySeat) {
        throw new Error(`User ${req.session.usr} holds a seat outside the seats of game ${game.id}`);
      }

      // Check if user is already spectating this game
      const existingSpectator = game.spectatingUsers?.find(usg => usg.spectator === req.session.usr);
      if (!existingSpectator) {
        // Make user a spectator by creating spectatingUsers row
        await UserSpectatingGame.create({ 
          gameSpectated: game.id, 
          spectator: req.session.usr 
        });
      }
    }

    // Join socket room for the correct player perspective for this game
    const roomName = `game_${gameId}_${userRelationship}`;
    sails.sockets.join(req, roomName);

    if (!game.gameStates.length) {
      // Reduce every seat column to a username, so no populated user record is sent
      const usernames = Object.fromEntries(
        Array.from({ length: MAX_PLAYER_COUNT }, (_, seat) => [ `p${seat}`, game[`p${seat}`]?.username ?? null ]),
      );
      return res.ok({ ...game, ...usernames, ruleSet: resolveRuleSet(game) });
    }

    const {
      unpackGamestate,
      createSocketEvents,
      countPasses,
      checkGameStateForWin,
      finishGame,
    } = sails.helpers.gameStates;

    let gameStateIndex = Number(req.query.gameStateIndex);
    const isValidGameStateIndex = Number.isInteger(gameStateIndex) && gameStateIndex >= -1;
    gameStateIndex = isValidGameStateIndex ? gameStateIndex : gameIsFinished ? 0 : -1;
    const packedGameState = game.gameStates.at(gameStateIndex);

    if (!packedGameState) {
      throw new NotFoundError(`Can't find gameState ${gameStateIndex} for game ${gameId}`);
    }

    const ruleSet = resolveRuleSet(game);
    const gameState = unpackGamestate(packedGameState, ruleSet);

    // The move that ends a game records it (finishGame), but can fail part-way, e.g. after
    // marking it finished but before adding it to its match. Moves are rejected once a game is
    // finished, so finish recording it here when its final state is loaded again
    let currentMatch;
    const isLatestGameState = packedGameState.id === game.gameStates.at(-1).id;
    if (isLatestGameState && mayBeUnrecorded(game)) {
      const victory = checkGameStateForWin(gameState, countPasses(game.gameStates, gameState), ruleSet);
      if (victory.gameOver) {
        let lockedGame;
        try {
          // Take the game lock, as moves do, and re-check the reloaded game, so that another load
          // or the winning move itself can't record the game at the same time
          lockedGame = await sails.helpers.lockGame(game.id);
          currentMatch = mayBeUnrecorded(lockedGame) ?
            await finishGame(lockedGame, victory) :
            await sails.helpers.getGameMatch(lockedGame);
        } catch (err) {
          // Still let the player load the game; the next load will try again
          sails.log.error(`Could not finish recording game ${game.id}`, err);
        } finally {
          if (lockedGame) {
            try {
              await sails.helpers.unlockGame(lockedGame.lock);
            } catch (err) {
              // Locks expire on their own, so loading the game can go on
              sails.log.error(`Could not unlock game ${game.id}`, err);
            }
          }
        }
      }
    }

    const socketEvents = await createSocketEvents(game, gameState, ruleSet, currentMatch);

    // Finished games reveal all cards, but players must stay in their player
    // rooms so a rematch sends them only their own perspective of the new game.
    const statePerspective = gameIsFinished ? 'spectator' : userRelationship;
    const response = socketEvents[`${statePerspective}State`];

    // Spectators of a finished game can jump between the games of its match; live
    // games skip this so the per-move path stays a single lookup
    if (gameIsFinished) {
      const matchGames = await sails.helpers.getMatchGames(game);
      response.game = { ...response.game, matchGames };
    }

    return res.ok(response);

  } catch (err) {
    const message = err?.raw?.message ?? err?.message ?? err;
    switch (err?.code) {
      case CustomErrorType.NOT_FOUND:
        return res.status(404).json({ message });
      default:
        return res.serverError(message);
    }
  }
};
