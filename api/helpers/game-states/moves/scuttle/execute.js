const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor, defaultOpponentPNum } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Scuttle',

  description: 'Returns new GameState resulting from requested scuttle move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player scuttles',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play scuttle
     * @param { String } requestMove.cardId - Card Played 
     * @param { String } requestMove.targetId - Card Targeted
     * @param { MoveType.SCUTTLE } requestedMove.moveType - Specifies that this a scuttle
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies moveType, card played and targeted',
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

    const { cardId, targetId } = requestedMove;

    const player = result.players[playedBy];
    const opponent = result.players[defaultOpponentPNum(result, playedBy)];

    // remove playedCard from players hand
    const cardPlayedIndex = player.hand.findIndex(({ id }) => id === cardId);
    const [ playedCard  ] = player.hand.splice(cardPlayedIndex, 1);
    
    // remove target card from opponent points
    const targetPlayedIndex = opponent.points.findIndex(({ id }) => id === targetId);
    const [ targetCard ] = opponent.points.splice(targetPlayedIndex, 1);
    
    // move both cards into scrap
    result.scrap.push(playedCard, ...targetCard.attachments, targetCard);
    targetCard.attachments = [];

    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard,
      targetCard,
      discardedCards: [],
      resolved: null,
    };
    return exits.success(result);
  },
};
