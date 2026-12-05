const BadRequestError = require('../../errors/badRequestError');
const { soleOpponentPNum } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Resolve target pNum',

  description:
    'Returns the pNum of the opponent a targeted move hits: the requested targetPNum, or the sole opponent when the request names none. Throws if the request names no opponent while there are several, names the player making the move, or names no seat in the game.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The current GameState',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested
     * @param { Number } [ requestedMove.targetPNum ] - OPTIONAL pNum of the opponent targeted. Defaults
     * to the sole opponent, and is required when there are several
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

      if (targetPNum === undefined || targetPNum === null) {
        const opponentPNum = soleOpponentPNum(currentState, playedBy);
        if (opponentPNum === null) {
          throw new BadRequestError('Choose which opponent to target');
        }
        return exits.success(opponentPNum);
      }

      if (!Number.isInteger(targetPNum) || !currentState.players[targetPNum]) {
        throw new BadRequestError(`There is no player ${targetPNum} to target`);
      }

      // Prevented by construction before targetPNum existed, so now forbidden explicitly. A future 2v2
      // variant that lets you steal from yourself would make this a rule set flag; keep it in this one place
      if (targetPNum === playedBy) {
        throw new BadRequestError('You can\'t target yourself');
      }

      return exits.success(targetPNum);
    } catch (err) {
      return exits.error(err);
    }
  },
};
