const STANDARD = require('./standard');
const CUTTHROAT = require('./cutthroat');

/**
 * The most players any rule set seats. Pass-through socket events go to this many seat rooms, since
 * their callers don't always hold the game; a seat room nobody has joined receives nothing
 */
const MAX_PLAYER_COUNT = 3;

// The numbers of seats a game may be created with
const PLAYER_COUNTS = Array.from(
  { length: MAX_PLAYER_COUNT - STANDARD.playerCount + 1 },
  (_, i) => STANDARD.playerCount + i,
);

const isValidPlayerCount = (playerCount) => PLAYER_COUNTS.includes(playerCount);

/**
 * The pNums of a game's seats, from Game.playerCount. The lobby fills seats before any rule set is
 * resolved, so this reads the game rather than its rule set. Games without the column are two-player
 */
const seatsOf = (game) =>
  Array.from({ length: game?.playerCount ?? STANDARD.playerCount }, (_, pNum) => pNum);

/**
 * The pNum of userId's seat in game, or null if they have none. Every request that maps a session
 * user to a seat goes through here. Seats may hold a populated user or just its id. User ids are
 * positive integers, so a missing one is never seated, even in an empty seat
 */
const seatOf = (game, userId) => {
  if (!userId) {
    return null;
  }
  return seatsOf(game).find((pNum) => (game[`p${pNum}`]?.id ?? game[`p${pNum}`]) === userId) ?? null;
};

/**
 * Whether a game may be ranked. A Match pairs exactly two players for season scoring, so ranked play
 * is two-player only; cutthroat ships casual-only
 */
const canBeRanked = (game) => seatsOf(game).length === 2;

// Each rule set, by the number of players it seats
const RULE_SETS = Object.freeze({
  [STANDARD.playerCount]: STANDARD,
  [CUTTHROAT.playerCount]: CUTTHROAT,
});

// The ruleVariants flags a game may set, each naming the rule set field it controls
const VARIANT_FLAGS = Object.freeze([ 'jokers' ]);

/**
 * The rule set for playerCount seats and the given ruleVariants, or throws if they don't combine.
 * Each flag has the one value its player count's rule set already holds: the rules define jokers
 * for three players and more but not for 1v1, and cutthroat doesn't offer them as a toggle. The flag
 * is kept for a future variant, such as 2v2, that makes jokers a choice
 */
const ruleSetFor = (playerCount, ruleVariants) => {
  const ruleSet = RULE_SETS[playerCount];
  if (!ruleSet) {
    throw new Error(`No rule set seats ${playerCount} players`);
  }
  Object.entries(ruleVariants ?? {}).forEach(([ flag, value ]) => {
    if (!VARIANT_FLAGS.includes(flag)) {
      throw new Error(`Unknown rule variant ${flag}`);
    }
    if (value !== ruleSet[flag]) {
      throw new Error(`${playerCount}-player games can't be played with ${flag} ${value ? 'on' : 'off'}`);
    }
  });
  return ruleSet;
};

/**
 * Checks a game's playerCount and ruleVariants combine into a rule set, so an invalid combination is
 * refused when the game is created rather than at its first move
 */
const validateRuleVariants = (game) => {
  ruleSetFor(game?.playerCount ?? STANDARD.playerCount, game?.ruleVariants);
};

/**
 * Resolves the rule set a game is played under, once per request at the controller boundary. This is
 * the one place a rule set is chosen, so it is where a rule set gets checked against its game: the
 * helpers below it take the rule set as a required argument and read its values directly. Composes
 * the game's seats with its ruleVariants, which are frozen at creation
 */
const resolveRuleSet = (game) => ruleSetFor(seatsOf(game).length, game?.ruleVariants);

/**
 * Points a player with kingCount Kings needs to win. A player with more Kings than the win table
 * covers needs its last entry
 */
const pointsToWin = (ruleSet, kingCount) => {
  const { winThresholds } = ruleSet;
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
  CUTTHROAT,
  MAX_PLAYER_COUNT,
  PLAYER_COUNTS,
  isValidPlayerCount,
  seatsOf,
  seatOf,
  canBeRanked,
  validateRuleVariants,
  resolveRuleSet,
  pointsToWin,
  whoseTurn,
  opponentsOf,
  defaultOpponentPNum,
  targetsPlayer,
  stackTopOwner,
};
