const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor, defaultOpponentPNum } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Play a Jack via a seven',

  description: 'Returns new GameState resulting from requested move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest gameState before playing Jack from the seven',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * @param { String } requestedMove.cardId - Card Played (Jack)
     * @param { String } [ requestedMove.targetId ] - Opponent's point card targeted by the jack
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: '0 or 1 for whether p0 or p1 is making the move',
      required: true,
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

    let result = _.cloneDeep(currentState);

    const { cardId, targetId } = requestedMove;

    const player = result.players[playedBy];
    const opponent = result.players[defaultOpponentPNum(result, playedBy)];

    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);
    const targetIndex = opponent.points.findIndex(({ id }) => id === targetId);

    // Remove card from the deck
    const [ playedCard ] = result.deck.splice(cardIndex, 1);
    // Cards played from the deck reach the field without passing through a hand, so record the owner here
    playedCard.owner = playedBy;

    // Remove target card from opponent's points
    const [ targetCard ] = opponent.points.splice(targetIndex, 1);

    // Add jack (playedCard) to targetCard's attachment
    targetCard.attachments.push(playedCard);

    // Add targetCard to player's points
    player.points.push(targetCard);
    // Scrap oneOff
    const { oneOff } = result;
    result.scrap.push(oneOff);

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
      resolved: oneOff,
      oneOff: null,
    };

    return exits.success(result);
  },
};
