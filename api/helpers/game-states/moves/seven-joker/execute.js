const GamePhase = require('../../../../../utils/GamePhase.json');
const TargetType = require('../../../../../utils/TargetType.json');
const { findStack } = require('../../../../../utils/game-utils');

module.exports = {
  friendlyName: 'Play a Joker via a seven',

  description: 'Returns new GameState resulting from requested move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest gameState before playing Joker from the seven',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * @param { String } requestedMove.cardId - Card Played (Joker)
     * @param { String } requestedMove.targetId - Royal targeted by the Joker, on any opponent's field
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'The pNum of the player making the move',
      required: true,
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
  sync: true,

  fn: ({ currentState, requestedMove, playedBy, ruleSet }, exits) => {
    let result = _.cloneDeep(currentState);

    const { cardId, targetId } = requestedMove;

    const player = result.players[playedBy];
    // Located in result, so the opponent and card are the ones this move changes
    const target = sails.helpers.gameStates.locateTarget(result, playedBy, targetId);
    const { opponent, card: targetCard, targetType } = target;

    // A joker attaches to the base of what it steals: a face card is its own base, and a stealer's
    // base is the card it sits on, so stacks never nest
    const { column, index } = targetType === TargetType.faceCard
      ? { column: 'faceCards', index: opponent.faceCards.findIndex(({ id }) => id === targetId) }
      : findStack(opponent, targetId);

    // Remove card from the deck
    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);
    const [ playedCard ] = result.deck.splice(cardIndex, 1);
    // Cards played from the deck reach the field without passing through a hand, so record the owner here
    playedCard.owner = playedBy;

    // Move the stack from the opponent's field to the player's, with the joker on top
    const [ base ] = opponent[column].splice(index, 1);
    base.attachments.push(playedCard);
    player[column].push(base);

    // Scrap oneOff
    const { oneOff } = result;
    result.scrap.push(oneOff);

    const playerMustDiscard = player.hand.length > ruleSet.handLimit;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard,
      targetCard: { ...targetCard, attachments: [] },
      discardedCards: [],
      resolved: oneOff,
      oneOff: null,
    };

    return exits.success(result);
  },
};
