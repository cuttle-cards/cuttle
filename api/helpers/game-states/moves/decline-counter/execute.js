const GamePhase = require('../../../../../utils/GamePhase.json');

module.exports = {
  friendlyName: 'Decline to Counter',

  description: 'Returns new GameState resulting from requested decline to counter move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player declines to counter the pending one-off',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * Specifies that the move is to decline to counter
     * @param { MoveType.DECLINE_COUNTER } requestedMove.moveType
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies the moveType',
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move.',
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
  sync: true, // synchronous helper
  fn: ({ currentState, requestedMove, playedBy }, exits) => {
    // The stack is unchanged; recording the decliner as playedBy passes priority to the next in line
    const result = {
      ..._.cloneDeep(currentState),
      ...requestedMove,
      phase: GamePhase.COUNTERING,
      playedBy,
      playedCard: null,
      targetCard: null,
      discardedCards: [],
      resolved: null,
    };

    return exits.success(result);
  },
};
