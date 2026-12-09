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

/**
 * The ruleVariants flags a game may set, each named for the rule set field it controls. Every flag is
 * a boolean. Per player count, each has the value a game gets when it doesn't choose (default), and
 * whether it may choose the other (toggleable). The rules define jokers for three players and more
 * but not for 1v1, and cutthroat doesn't offer them as a toggle; the flag is kept for a future
 * variant, such as 2v2, that makes them a choice
 */
const VARIANT_FLAGS = Object.freeze({
  jokers: Object.freeze({
    2: Object.freeze({ default: false, toggleable: false }),
    3: Object.freeze({ default: true, toggleable: false }),
  }),
});

// The base rule set for playerCount seats, or throws if none seats that many
const baseRuleSetFor = (playerCount) => {
  const ruleSet = RULE_SETS[playerCount];
  if (!ruleSet) {
    throw new Error(`No rule set seats ${playerCount} players`);
  }
  return ruleSet;
};

/**
 * Every flag's value for a game with playerCount seats: the value ruleVariants gives it, or its
 * default. Throws for an unknown flag, a value that isn't a boolean, or a value other than the
 * default for a flag that isn't toggleable at this player count.
 *
 * Games are created with every flag set (see Game's beforeCreate), so a missing flag means the game
 * was created before the flag existed. Reading it as its default is that legacy read rule, so a new
 * flag's default must be what those games were played with
 */
const resolveRuleVariants = (playerCount, ruleVariants) => {
  baseRuleSetFor(playerCount);
  const unknownFlag = Object.keys(ruleVariants ?? {}).find((flag) => !(flag in VARIANT_FLAGS));
  if (unknownFlag) {
    throw new Error(`Unknown rule variant ${unknownFlag}`);
  }
  return Object.fromEntries(
    Object.entries(VARIANT_FLAGS).map(([ flag, policies ]) => {
      const policy = policies[playerCount];
      const value = ruleVariants?.[flag] ?? policy.default;
      if (typeof value !== 'boolean') {
        throw new Error(`Rule variant ${flag} must be true or false`);
      }
      if (!policy.toggleable && value !== policy.default) {
        throw new Error(`${playerCount}-player games can't be played with ${flag} ${value ? 'on' : 'off'}`);
      }
      return [ flag, value ];
    }),
  );
};

/**
 * The rule set for playerCount seats and the given ruleVariants, or throws if they don't combine.
 * Each base rule set is built with its player count's flag defaults. No flag is toggleable yet, so
 * that is the rule set; a flag that becomes toggleable needs this to compose its effects (for jokers,
 * the deck) before it can take another value, and throws until then
 */
const ruleSetFor = (playerCount, ruleVariants) => {
  const ruleSet = baseRuleSetFor(playerCount);
  const flags = resolveRuleVariants(playerCount, ruleVariants);
  const uncomposed = Object.keys(flags).find((flag) => flags[flag] !== ruleSet[flag]);
  if (uncomposed) {
    throw new Error(`No rule set composes ${uncomposed} ${flags[uncomposed] ? 'on' : 'off'} for ${playerCount} players yet`);
  }
  return ruleSet;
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
 * The pNum of pNum's only opponent, or null when there are several. For the places that are
 * two-player only, such as the AI, or that may assume one opponent until told otherwise
 */
const soleOpponentPNum = (state, pNum) => {
  const opponents = opponentsOf(state, pNum);
  return opponents.length === 1 ? opponents[0] : null;
};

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

// The pNum of the next player clockwise (ascending pNum) after pNum
const nextClockwise = (state, pNum) => (pNum + 1) % state.players.length;

/**
 * Who may counter or decline next while a one-off is pending, read from the current row alone.
 * Candidates are asked clockwise from whoever played the top of the stack, and every move during
 * countering is made by the current holder: either the stack top owner just added to the stack, or
 * the holder just declined. So the next to act is the next player clockwise after the row's
 * playedBy, skipping the stack top owner, who never counters their own card. When the player after
 * them is the stack top owner, every other player has had their chance, so they are the last in line
 * and their decline resolves the one-off. At two players the opponent is always the only one in line
 */
const counterPriority = (state) => {
  const top = stackTopOwner(state);
  let pNum = nextClockwise(state, state.playedBy);
  if (pNum === top) {
    pNum = nextClockwise(state, pNum);
  }
  return { pNum, isLast: nextClockwise(state, pNum) === top };
};

module.exports = {
  STANDARD,
  CUTTHROAT,
  MAX_PLAYER_COUNT,
  PLAYER_COUNTS,
  isValidPlayerCount,
  seatsOf,
  seatOf,
  canBeRanked,
  VARIANT_FLAGS,
  resolveRuleVariants,
  resolveRuleSet,
  pointsToWin,
  whoseTurn,
  opponentsOf,
  soleOpponentPNum,
  targetsPlayer,
  stackTopOwner,
  counterPriority,
};
