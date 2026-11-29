const GamePhase = require('../../../../../utils/GamePhase.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Discard to hand limit',

  description: 'Returns new GameState resulting from a player discarding excess cards to reach the hand limit',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player discards excess cards',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to discard to hand limit
     * @param { string[] } requestedMove.discardedCards - IDs of cards to discard
     *   (exactly enough to reach the hand limit)
     * @param { MoveType.DISCARD_TO_HAND_LIMIT } requestedMove.moveType
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested.',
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
  sync: true,
  fn: ({ currentState, requestedMove, playedBy, ruleSet }, exits) => {
    ruleSetFor(currentState, ruleSet);

    const { discardedCards: discardIds } = requestedMove;
    let result = _.cloneDeep(currentState);

    const player = result.players[playedBy];
    const discardedCards = [];

    for (const cardId of discardIds) {
      const cardIndex = player.hand.findIndex(({ id }) => id === cardId);
      if (cardIndex === -1) { continue; } // validate() guarantees presence; guard prevents splice(-1) footgun
      const [ discarded ] = player.hand.splice(cardIndex, 1);
      discardedCards.push(discarded);
      result.scrap.push(discarded);
    }

    result.turn++;

    result = {
      ...result,
      ...requestedMove,
      phase: GamePhase.MAIN,
      playedBy,
      playedCard: null,
      targetCard: null,
      discardedCards,
      resolved: null,
      oneOff: null,
    };

    return exits.success(result);
  },
};
