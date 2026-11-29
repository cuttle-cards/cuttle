const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Resolve three',

  description: 'Returns new GameState resulting from requested resolve three move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player resolves a three card',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to resolve a three
     * @param { String } requestedMove.cardId - Card to retrieve from the scrap pile
     * @param { MoveType.RESOLVE_THREE } requestedMove.moveType - Specifies that this a Resolve Three move
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies which player is asking to resolve a three',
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

    const { cardId } = requestedMove;
    let result = _.cloneDeep(currentState);

    const targetCardIndex = result.scrap.findIndex(card => card.id === cardId);
    
    const [ targetCard ] = result.scrap.splice(targetCardIndex, 1);
    
    const player = result.players[playedBy];
    player.hand.push(targetCard);
    result.scrap.push(result.oneOff);

    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard: null,
      targetCard,
      discardedCards: [],
      resolved: result.oneOff,
      oneOff: null,
    };

    return exits.success(result);
  },
};
