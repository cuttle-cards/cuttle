const STANDARD = require('./standard');

/**
 * Resolves the rule set a game is played under. Every game is standard until Game.playerCount and
 * Game.ruleVariants exist (Phase 2)
 */
const resolveRuleSet = (_game) => STANDARD;

/**
 * Returns the rule set to apply to a state, defaulting to the standard rules. Throws when the state
 * has a different number of players than the rule set, so a forgotten argument can't silently
 * apply two-player rules to a three-player game
 */
const ruleSetFor = (state, ruleSet = STANDARD) => {
  const playerCount = state.players?.length;
  if (playerCount !== ruleSet.playerCount) {
    throw new Error(`Rule set is for ${ruleSet.playerCount} players, but the game state has ${playerCount}`);
  }
  return ruleSet;
};

// The pNum of the player whose turn it is
const whoseTurn = (state, ruleSet = STANDARD) => state.turn % ruleSetFor(state, ruleSet).playerCount;

// The pNums of every player except pNum
const opponentsOf = (state, pNum) => state.players.map((_, i) => i).filter((i) => i !== pNum);

/**
 * Stand-in for "the opponent" until a move records who it targets: oneOffTargetPNum (1c) and
 * targetPNum (3b) replace each call. The sole opponent at two players; at three, the next player
 * clockwise. Use it only where the player is the target of a move; index a known pNum directly
 */
const defaultOpponentPNum = (state, pNum) => (pNum + 1) % state.players.length;

module.exports = {
  STANDARD,
  resolveRuleSet,
  ruleSetFor,
  whoseTurn,
  opponentsOf,
  defaultOpponentPNum,
};
