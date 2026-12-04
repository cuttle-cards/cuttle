const MoveType = require('../../../../utils/MoveType.json');

module.exports = {
  friendlyName: 'Get legal moves',

  description: 'Returns list legally possible next GameStates',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player about to make move',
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
    // RESOLVE_FOUR is retained in the enum so stored games still render, but its move helper is
    // gone -- fours now complete through revealFour and discardFour -- so it must not be looked up here.
    const disallowedMoveTypes = [ 'DEAL', 'CONCEDE', 'STALEMATE_REQUEST', 'STALEMATE_ACCEPT', 'FIZZLE', 'LOADFIXTURE', 'RESOLVE_FOUR' ];
    const moveTypes = Object.values(_.omit(MoveType, disallowedMoveTypes))
      .filter((moveType) => !ruleSet.disallowedMoveTypes.includes(moveType));
    const res = [];
    for (let moveType of moveTypes) {
      const { execute, validate } = sails.helpers.gameStates.moves[moveType];
      const possibleCardsAndTargets = sails.helpers.gameStates.ai
        .getMoveBodiesForMoveType(currentState, playedBy, moveType, ruleSet);
      for (let possibleMove of possibleCardsAndTargets) {
        try {
          validate(currentState, possibleMove, playedBy, priorStates, ruleSet);
          const legalMove = execute(currentState, possibleMove, playedBy, priorStates, ruleSet);
          res.push(legalMove);
        } catch {
          continue;
        }
      }
    }

    return exits.success(res);

  },
};
