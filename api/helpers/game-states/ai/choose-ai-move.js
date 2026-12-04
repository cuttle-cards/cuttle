module.exports = {
  friendlyName: 'Choose an AI move',

  description: 'Returns new GameState with AI\'s chosen move. Returns undefined if no legal moves exist',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move',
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
  fn: ({ currentState, playedBy, priorStates, ruleSet }, exits) => {
    try {

      const legalMoves = sails.helpers.gameStates.ai.getLegalMoves(currentState, playedBy, priorStates, ruleSet);
      const { getMinimaxScore } = sails.helpers.gameStates.ai.minimax;
      const legalMovesWithScores = legalMoves
        .map((move) => {
          return {
            move,
            score: getMinimaxScore(move, playedBy, 2, [ ...priorStates, move ], ruleSet),
          };
        });

      let topScore = -Infinity;
      for (let futureState of legalMovesWithScores) {
        if (futureState.score > topScore) {
          topScore = futureState.score;
        }
      }

      const topScoringMoves = legalMovesWithScores.filter((futureState) => futureState.score === topScore);

      const res = _.sample(topScoringMoves, 1)?.move;

      return exits.success(res);
    } catch (err) {
      return exits.error(err);
    }
  },
};
