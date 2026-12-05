const GamePhase = require('../../../../../utils/GamePhase.json');

module.exports = {
  friendlyName: 'Play a Jack',

  description: 'Returns new GameState resulting from requested move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest gameState before playing Jack',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * @param { String } requestedMove.cardId - Card Played (Jack)
     * @param { String } [ requestedMove.targetId ] - Card targeted by Jack
     * @param { Number } [ requestedMove.targetPNum ] - Opponent whose points hold the target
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
    const opponent = result.players[sails.helpers.gameStates.resolveTargetPNum(result, requestedMove, playedBy)];

    const cardIndex = player.hand.findIndex(({ id }) => id === cardId);
    const targetIndex = opponent.points.findIndex(({ id }) => id === targetId);

    // Remove card from player's hand
    const [ playedCard ] = player.hand.splice(cardIndex, 1);

    // Remove target card from opponent's points
    const [ targetCard ] = opponent.points.splice(targetIndex, 1);

    // Add jack (playedCard) to targetCard's attachment
    targetCard.attachments.push(playedCard);

    // Add targetCard to player's points
    player.points.push(targetCard);

    const playerMustDiscard = player.hand.length > ruleSet.handLimit;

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
