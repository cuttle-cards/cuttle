const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { stackTopOwner } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to counter pending one-off',

  description: 'Verifies whether a request to counter is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to 
     * @param { MoveType.COUNTER } requestedMove.moveType - Specifies that this a counter move
     * @param { 1 | 0 } requestedMove.playedBy - Which player is resolving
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

      // Must be COUNTERING phase
      if (currentState.phase !== GamePhase.COUNTERING) {
        throw new BadRequestError(`Can only counter during the countering phase`);
      }

      if (!currentState.oneOff) {
        throw new BadRequestError('You cannot counter unless there is a one-off pending');
      }

      const player = currentState.players[playedBy];
      const playedCard = player.hand.find(({ id }) => requestedMove.cardId === id);
      if (!playedCard) {
        throw new BadRequestError('game.snackbar.global.playFromHand');
      }

      if (playedCard.rank !== 2) {
        throw new BadRequestError('game.snackbar.global.counterWithTwoOnly');
      }

      // Must be your chance to counter
      const yourTurnToCounter = sails.helpers.gameStates.yourTurnToCounter(currentState, playedBy);
      if (!yourTurnToCounter) {
        throw new BadRequestError('Waiting for opponent to counter');
      }

      // A Queen protects whoever played the top of the stack. Any Queen blocks: the card being
      // countered is never a Queen, so the graded rule's exemption for targeting her can't apply
      const stackTop = currentState.players[stackTopOwner(currentState)];
      const queenCount = stackTop.faceCards.filter(({ rank }) => rank === 12).length;
      if (queenCount) {
        throw new BadRequestError('game.snackbar.global.blockedByQueen');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
