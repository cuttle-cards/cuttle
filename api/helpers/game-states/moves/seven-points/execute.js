const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Play Points from seven',

  description: 'Returns new GameState resulting from requested move to play one of the top two cards of the deck as points (from a seven one-off)',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player plays a card for points from a seven',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play points (req.body)
     * @param { MoveType.SEVEN_POINTS } requestedMove.moveType - Specifies that this a sevenPoints move
     * @param { String } requestedMove.cardId - Card Played for points
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies moveType and which card is being played for points',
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

    const player = result.players[playedBy];
    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);
    const [ playedCard ] = result.deck.splice(cardIndex, 1);
    // Cards played from the deck reach the field without passing through a hand, so record the owner here
    playedCard.owner = playedBy;
    const { oneOff } = result;
    player.points.push(playedCard);
    result.scrap.push(oneOff);
    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      oneOff: null,
      playedBy,
      playedCard,
      targetCard: null,
      discardedCards: [],
      resolved: oneOff,
    };

    return exits.success(result);
  },
};
