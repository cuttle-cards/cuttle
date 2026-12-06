const GamePhase = require('../../../../../utils/GamePhase.json');
const TargetType = require('../../../../../utils/TargetType.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to play Jack',

  description: 'Verifies whether a request to play a Jack is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current gameState',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play Jack
     * @param { String } requestedMove.cardId - Card Played (Jack)
     * @param { String } [ requestedMove.targetId ] - Card targeted by Jack, in any opponent's points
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
      const target = sails.helpers.gameStates.locateTarget(currentState, playedBy, requestedMove.targetId);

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

      // playedCard must be a jack
      if (playedCard.rank !== 11) {
        throw new BadRequestError('game.snackbar.jack.stealOnlyPointCards');
      }

      // target must be in an opponent's points
      if (target?.targetType !== TargetType.point) {
        throw new BadRequestError('game.snackbar.jack.stealOnlyPointCards');
      }
      const opponent = currentState.players[target.pNum];

      // playedCard must not be frozen
      if (playedCard.isFrozen) {
        throw new BadRequestError('game.snackbar.global.cardFrozen');
      }

      // Can't jack if opponent has queen
      const queenCount = opponent.faceCards.filter(({ rank }) => rank === 12).length;
      if (queenCount > 0) {
        throw new BadRequestError('game.snackbar.jack.noJackWithQueen');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
