const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor, defaultOpponentPNum } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Seven Scuttle',

  description: 'Returns new GameState resulting from requested scuttle move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player scuttles',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to scuttle from the top of the deck
     * @param { String } requestedMove.cardId - Card Played 
     * @param { String } requestedMove.targetId - Card Targeted
     * @param { MoveType.SEVEN_SCUTTLE } requestedMove.moveType - Specifies that this a sevenScuttle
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
  sync: true,
  fn: ({ currentState, requestedMove, playedBy, ruleSet }, exits) => {
    ruleSetFor(currentState, ruleSet);

    const { cardId, targetId } = requestedMove;
    let result = _.cloneDeep(currentState);

    const player = result.players[playedBy];
    const opponent = result.players[defaultOpponentPNum(result, playedBy)];

    // Remove playedCard from the top of the deck
    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);
    const [ playedCard ] = result.deck.splice(cardIndex, 1);

    // Remove targetCard from opponent's points
    const targetIndex = opponent.points.findIndex(({ id }) => id === targetId);
    const [ targetCard ] = opponent.points.splice(targetIndex, 1);

    // Move both cards to scrap and cleanup seven
    const { oneOff } = result;
    result.scrap.push(oneOff, targetCard, ...targetCard.attachments, playedCard);
    targetCard.attachments = [];

    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      oneOff: null,
      playedBy,
      playedCard,
      targetCard,
      discardedCards: [],
      resolved: oneOff,
    };

    return exits.success(result);
  },
};
