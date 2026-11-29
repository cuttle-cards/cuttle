const GamePhase = require('../../../../../utils/GamePhase.json');
const { HAND_LIMIT } = require('../../../../../utils/GameConstants.json');
const { ruleSetFor } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Discard a Jack via a seven',

  description: 'Returns new GameState resulting in discarding the played card (due to being unable to play card to resolve a previous seven, when both of the top two cards were jacks which could not be played)',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest gameState before discarding Jack from the seven',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * @param { String } requestedMove.cardId - Card Played (Jack)
     * @param { MoveType.SEVEN_DISCARD } requestedMove.moveType - Specifies that this a sevenDiscard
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

    const { cardId } = requestedMove;
    const player = result.players[playedBy];
    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);

    // Remove discarded card from the deck
    const [ playedCard ] = result.deck.splice(cardIndex, 1);

    // Scrap oneOff and playedCard
    const { oneOff } = result;
    result.scrap.push(oneOff, playedCard);

    const playerMustDiscard = player.hand.length > HAND_LIMIT;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard,
      discardCards: [ playedCard ],
      resolved: oneOff,
      oneOff: null,
    };

    return exits.success(result);
  },
};
