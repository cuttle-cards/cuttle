const STANDARD = require('./standard');

/**
 * The most players any rule set seats. Pass-through socket events go to this many seat rooms, since
 * their callers don't always hold the game; a seat room nobody has joined receives nothing
 */
const MAX_PLAYER_COUNT = 3;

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

// The most cards a player may hold at the end of their turn
const handLimit = (state, ruleSet) => checkedRuleSet(state, ruleSet).handLimit;

/**
 * Points a player with kingCount Kings needs to win. A player with more Kings than the win table
 * covers needs its last entry
 */
const pointsToWin = (state, kingCount, ruleSet) => {
  const { winThresholds } = checkedRuleSet(state, ruleSet);
  return winThresholds[Math.min(kingCount, winThresholds.length - 1)];
};

// The pNum of the player whose turn it is. Seat rotation means p0 always starts, so this needs no rule set
const whoseTurn = (state) => state.turn % state.players.length;

// The pNums of every player except pNum
const opponentsOf = (state, pNum) => state.players.map((_, i) => i).filter((i) => i !== pNum);

/**
 * Stand-in for "the opponent" until a move request names who it targets: targetPNum (3b, #1505)
 * replaces each call. The sole opponent at two players; at three, the next player clockwise. Use it
 * only where the player is the target of a move; index a known pNum directly
 */
const defaultOpponentPNum = (state, pNum) => (pNum + 1) % state.players.length;

/**
 * Whether a one-off acts on one other player, whose pNum is stored in oneOffTargetPNum: the Two and
 * the Nine hit a card on that player's board, and the Four their hand. The other one-offs hit every
 * board (Ace, Six) or only the caster's (Three, Five, Seven), so they have no target player
 */
const targetsPlayer = (card) => [ 2, 4, 9 ].includes(card.rank);

/**
 * The pNum of whoever played the top of the stack: the owner of the last Two in the twos, or the
 * one-off's caster when nobody has countered. A one-off can only be cast on your turn, and turn
 * doesn't advance until it resolves, so the caster is whoever's turn it is
 */
const stackTopOwner = (state) => state.twos.at(-1)?.owner ?? whoseTurn(state);

module.exports = {
  STANDARD,
  MAX_PLAYER_COUNT,
  resolveRuleSet,
  revealsHandsOnEmptyDeck,
  handLimit,
  pointsToWin,
  whoseTurn,
  opponentsOf,
  defaultOpponentPNum,
  targetsPlayer,
  stackTopOwner,
};
