const BadRequestError = require('../../errors/badRequestError');

module.exports = {
  friendlyName: 'Validate target pNum',

  description:
    'Throws unless the requested targetPNum names one of the moving player\'s opponents. Used by moves that target a player rather than a card: a four, whose victim discards from their hand.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The current GameState',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested
     * @param { Number } requestedMove.targetPNum - pNum of the opponent targeted
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move',
      required: true,
    },
  },
  sync: true,
  fn: ({ currentState, requestedMove, playedBy }, exits) => {
    try {
      const { targetPNum } = requestedMove;

      if (!Number.isInteger(targetPNum) || !currentState.players[targetPNum]) {
        throw new BadRequestError('Choose which opponent to target');
      }

      // A future 2v2 variant that lets you target yourself would make this a rule set flag; keep it
      // in this one place
      if (targetPNum === playedBy) {
        throw new BadRequestError('You can\'t target yourself');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
