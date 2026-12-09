const GamePhase = require('../../../../../utils/GamePhase.json');

module.exports = {
  friendlyName: 'Play Seven One-Off',

  description:
    'Returns new GameState resulting from requested one-off move, played from the top of the deck via a seven',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player plays a one-off via a seven',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * Specifies that the move is a SevenOneOff, which card is being played,
     * and if applicable, what it targets
     * @param { MoveType.SEVEN_ONE_OFF } requestedMove.moveType
     * @param { String } requestedMove.cardId - Card Played for points
     * @param { String } [ requestedMove.targetId ] - Target card of 2's and 9's, on any opponent's board
     * @param { Number } [ requestedMove.targetPNum ] - Opponent whose hand a 4 discards from
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies which player is asking to play a one-off via a seven',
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
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true, // synchronous helper
  fn: ({ currentState, requestedMove, playedBy }, exits) => {
    const { cardId } = requestedMove;
    let result = _.cloneDeep(currentState);

    const cardIndex = result.deck.findIndex(({ id }) => id === cardId);
    const [ playedCard ] = result.deck.splice(cardIndex, 1);

    // Twos and nines target a card, on whichever opponent's board holds it; a four targets the player
    // it names
    const target = [ 2, 9 ].includes(playedCard.rank)
      ? sails.helpers.gameStates.locateTarget(result, playedBy, requestedMove.targetId)
      : null;
    const targetCard = target?.card ?? null;

    const { oneOff } = result;
    result.scrap.push(oneOff);

    result = {
      ...result,
      ...requestedMove,
      phase: GamePhase.COUNTERING,
      oneOff: playedCard,
      playedBy,
      playedCard,
      targetCard,
      discardedCards: [],
      resolved: null,
      oneOffTarget: targetCard,
      oneOffTargetType: target?.targetType ?? null,
      oneOffTargetPNum: playedCard.rank === 4 ? requestedMove.targetPNum : target?.pNum ?? null,
    };

    return exits.success(result);
  },
};
