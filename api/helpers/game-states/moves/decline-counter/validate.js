const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { counterPriority } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to decline to counter',

  description: 'Verifies whether a request to decline to counter is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to decline
     * @param { MoveType.DECLINE_COUNTER } requestedMove.moveType - Specifies that this a decline move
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
  fn: ({ currentState, playedBy }, exits) => {
    try {

      // Must be COUNTERING phase
      if (currentState.phase !== GamePhase.COUNTERING) {
        throw new BadRequestError(`Can only decline to counter during the countering phase`);
      }

      if (!currentState.oneOff) {
        throw new BadRequestError('You cannot decline to counter unless there is a one-off pending');
      }

      // Must be your chance to counter
      const yourTurnToCounter = sails.helpers.gameStates.yourTurnToCounter(currentState, playedBy);
      if (!yourTurnToCounter) {
        throw new BadRequestError('Waiting for opponent to counter');
      }

      // The last in line's decline resolves the one-off, so it is a resolve rather than a decline
      if (counterPriority(currentState).isLast) {
        throw new BadRequestError('Nobody else may counter: resolve instead of declining');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
