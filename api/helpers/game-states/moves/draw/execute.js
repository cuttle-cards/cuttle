const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Draw a card',

  description: 'Returns new GameState resulting from requested draw move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player draws a card',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to draw (req.body)
     * @param { MoveType.DRAW } requestedMove.moveType - Specifies that this a Draw move
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies moveType and which player is drawing',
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
      description: 'Rule set the game is played under; defaults to the standard two-player rules',
    },
  },
  sync: true, // synchronous helper
  fn: ({ currentState, requestedMove, playedBy, ruleSet }, exits) => {
    ruleSetFor(currentState, ruleSet);

    let result = _.cloneDeep(currentState);

    const player = result.players[playedBy];

    player.hand.push(result.deck.shift());
    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard: null,
      targetCard: null,
      discardedCards: [],
      resolved: null,
    };

    return exits.success(result);
  },
};
