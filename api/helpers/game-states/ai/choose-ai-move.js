module.exports = {
  friendlyName: 'Choose an AI move',

  description: 'Returns new GameState with AI\'s chosen move. Returns undefined if no legal moves exist',

  extendedDescription:
    'Picks with a local LLM when CUTTLE_AI_LLM_URL is set, and with minimax otherwise. The LLM ' +
    'only ever chooses among the states getLegalMoves produced, so it cannot make an illegal ' +
    'move; anything that goes wrong with it falls back to minimax rather than failing the turn.',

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
  fn: async ({ currentState, playedBy, priorStates, ruleSet }, exits) => {
    try {

      const legalMoves = sails.helpers.gameStates.ai.getLegalMoves(currentState, playedBy, priorStates, ruleSet);

      const llmUrl = process.env.CUTTLE_AI_LLM_URL;
      const mode = llmUrl ? 'LLM' : 'MINIMAX (CUTTLE_AI_LLM_URL is not set)';
      sails.log.info(`[ai] p${playedBy} choosing from ${legalMoves.length} legal moves -- mode: ${mode}`);

      if (llmUrl && legalMoves.length) {
        try {
          const moveIndex = await sails.helpers.gameStates.ai
            .chooseMoveWithLlm(currentState, legalMoves, playedBy, ruleSet);
          sails.log.info(`[ai] LLM chose move ${moveIndex}: ${legalMoves[moveIndex]?.moveType}`);
          return exits.success(legalMoves[moveIndex]);
        } catch (err) {
          // The LLM is an experiment and the server it runs on may simply be off. Log loudly
          // enough to notice the fallback, then play the minimax move as usual
          sails.log.warn(`[ai] LLM move selection FAILED, falling back to minimax: ${err?.message ?? err}`);
        }
      }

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

      sails.log.info(`[ai] minimax chose ${res?.moveType} (score ${topScore}, ${topScoringMoves.length} tied)`);

      return exits.success(res);
    } catch (err) {
      return exits.error(err);
    }
  },
};
