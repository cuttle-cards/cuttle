const GamePhase = require('../../../../../utils/GamePhase.json');
const { targetsPlayer } = require('../../../../../utils/variants');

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
     * and if applicable, what target and targetType
     * @param { MoveType.SEVEN_ONE_OFF } requestedMove.moveType
     * @param { String } requestedMove.cardId - Card Played for points
     * @param { String } [ requestedMove.targetId ] - OPTIONAL target of one-off
     * @param { 'point' | 'faceCard' | 'jack' } [ requestedMove.targetType ] - OPTIONAL where to locate target
     * @param { Number } [ requestedMove.targetPNum ] - OPTIONAL opponent targeted by 2's, 4's and 9's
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

    const opponentPNum = targetsPlayer(playedCard)
      ? sails.helpers.gameStates.resolveTargetPNum(result, requestedMove, playedBy)
      : null;

    const targetCard = opponentPNum !== null && requestedMove.targetId ? sails.helpers.gameStates.findTargetCard(
      requestedMove.targetId,
      requestedMove.targetType,
      result.players[opponentPNum],
    ) : null;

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
      oneOffTargetType: requestedMove.targetType ?? null,
      oneOffTargetPNum: opponentPNum,
    };

    return exits.success(result);
  },
};
