const STANDARD = require('./standard');

/**
 * Resolves the rule set a game is played under. Every game is standard until Game.playerCount and
 * Game.ruleVariants exist (2a, #1500), and 3a (#1504) defines the cutthroat rule set
 */
const resolveRuleSet = (_game) => STANDARD;

/**
 * Returns the rule set to read a rule value from, defaulting to the standard rules. Throws when the
 * state has a different number of players than the rule set, so a forgotten argument can't silently
 * apply two-player rules to a three-player game. Every accessor that reads a rule value goes
 * through this
 */
const checkedRuleSet = (state, ruleSet = STANDARD) => {
  const playerCount = state.players?.length;
  if (playerCount !== ruleSet.playerCount) {
    throw new Error(`Rule set is for ${ruleSet.playerCount} players, but the game state has ${playerCount}`);
  }
  return ruleSet;
};

// Whether every hand is shown once the deck runs out
const revealsHandsOnEmptyDeck = (state, ruleSet) => checkedRuleSet(state, ruleSet).revealHandsOnEmptyDeck;

// The pNum of the player whose turn it is. Seat rotation means p0 always starts, so this needs no rule set
const whoseTurn = (state) => state.turn % state.players.length;

// The pNums of every player except pNum
const opponentsOf = (state, pNum) => state.players.map((_, i) => i).filter((i) => i !== pNum);

/**
 * Stand-in for "the opponent" until a move records who it targets: oneOffTargetPNum (1c, #1497) and
 * targetPNum (3b, #1505) replace each call. The sole opponent at two players; at three, the next player
 * clockwise. Use it only where the player is the target of a move; index a known pNum directly
 */
const defaultOpponentPNum = (state, pNum) => (pNum + 1) % state.players.length;

module.exports = {
  STANDARD,
  resolveRuleSet,
  revealsHandsOnEmptyDeck,
  whoseTurn,
  opponentsOf,
  defaultOpponentPNum,
};
