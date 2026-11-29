const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Resolve Five',

  description: 'Returns new GameState resulting from resolving a five',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player resolves the five',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to resolve five (req.body)
     * @param { String } [requestedMove.cardId] - Optional card to discard (if player has cards in hand)
     * @param { MoveType.RESOLVE_FIVE } requestedMove.moveType - Specifies that this is a Resolve Five move
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies the card to discard (optional if hand is empty).',
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player resolving the five.',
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

    const { cardId } = requestedMove;
    let result = _.cloneDeep(currentState);

    const player = result.players[playedBy];
    
    result.scrap.push(result.oneOff);
    result.discardedCards = [];
    
    if (cardId) {
      const cardIndex = player.hand.findIndex(({ id }) => id === cardId);
      const [ discardedCard ] = player.hand.splice(cardIndex, 1);
      result.scrap.push(discardedCard); 
      result.discardedCards.push(discardedCard);
    }

    const cardsToDraw = Math.min(3, result.deck.length);
    player.hand.push(...result.deck.splice(0, cardsToDraw));
    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard: null,
      targetCard: null,
      resolved: result.oneOff,
      oneOff: null,
    };

    return exits.success(result);
  },
};
