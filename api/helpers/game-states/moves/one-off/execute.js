const GamePhase = require('../../../../../utils/GamePhase.json');
const { targetsPlayer } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Play One-Off',

  description: 'Returns new GameState resulting from requested one-off move',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the requesting player plays a one-off',
      required: true,
    },
    /**
     * @param { Object } requestedMove - The move being requested.
     * Specifies that the move is a one-off, which card is being played,
     * and if applicable, what target and targetType
     * @param { MoveType.ONE_OFF } requestedMove.moveType
     * @param { String } requestedMove.cardId - Card Played for points
     * @param { String } [ requestedMove.targetId ] - OPTIONAL target of one-off
     * @param { 'point' | 'faceCard' | 'jack' } [ requestedMove.targetType ] - OPTIONAL where to locate target
     * @param { Number } [ requestedMove.targetPNum ] - OPTIONAL opponent targeted by 2's, 4's and 9's
     */
    requestedMove: {
      type: 'ref',
      description: 'The move being requested. Specifies which player is asking to play a one-off ',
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

    const player = result.players[playedBy];

    const cardIndex = player.hand.findIndex(({ id }) => id === cardId);
    const [ playedCard ] = player.hand.splice(cardIndex, 1);

    const opponentPNum = targetsPlayer(playedCard)
      ? sails.helpers.gameStates.resolveTargetPNum(result, requestedMove, playedBy)
      : null;

    const targetCard = opponentPNum !== null && requestedMove.targetId ? sails.helpers.gameStates.findTargetCard(
      requestedMove.targetId,
      requestedMove.targetType,
      result.players[opponentPNum],
    ) : null;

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
