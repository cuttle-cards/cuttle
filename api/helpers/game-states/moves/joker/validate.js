const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to play Joker',

  description: 'Verifies whether a request to play a Joker is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current gameState',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play Joker
     * @param { String } requestedMove.cardId - Card Played (Joker)
     * @param { String } requestedMove.targetId - Royal targeted by the Joker, on any opponent's field
     */
    requestedMove: {
      type: 'ref',
      description: 'Object containing data needed for current move',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move',
      required: true,
    },
    priorStates: {
      type: 'ref',
      description: 'List of packed gameStateRows for this game\'s prior states',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,

  fn: ({ currentState, requestedMove, playedBy }, exits) => {
    try {
      const player = currentState.players[playedBy];

      const playedCard = player.hand.find(({ id }) => id === requestedMove.cardId);

      // GameState phase should be MAIN
      if (currentState.phase !== GamePhase.MAIN) {
        throw new BadRequestError('game.snackbar.global.notInMainPhase');
      }

      // Must be player's turn
      if (whoseTurn(currentState) !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      // playedCard must be in player's hand
      if (!playedCard) {
        throw new BadRequestError('game.snackbar.global.playFromHand');
      }

      // playedCard must be a joker
      if (playedCard.rank !== 14) {
        throw new BadRequestError('game.snackbar.joker.stealOnlyWithJoker');
      }

      // playedCard must not be frozen
      if (playedCard.isFrozen) {
        throw new BadRequestError('game.snackbar.global.cardFrozen');
      }

      sails.helpers.gameStates.validateJokerTarget(currentState, playedBy, requestedMove.targetId);

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
