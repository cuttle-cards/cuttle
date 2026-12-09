/**
 * The three-player (cutthroat) rule set. Pure data, with the same fields as the standard rule set
 * (see ./standard.js). See docs/three-player-cuttle.md, "Settled rules decisions".
 *
 * - Every seat is dealt 5: acting later in a 1v1v1 carries its own advantage, so later seats get no
 *   extra card
 * - Jokers are on, for balance: the lower win thresholds put a player in check after a single King
 * - Concede and stalemate requests are not allowed
 * - revealHandsOnEmptyDeck is off. It isn't a choice but follows from the player count: with two
 *   opponents only the union of their hands can be deduced, not the split, so revealing would add
 *   information the game never earned
 *
 * The values live in ./cutthroat.json so the client can import them too. deckIds is added here: the
 * standard 52 from utils/DeckIds.json, plus the jokers
 */
const CUTTHROAT = require('./cutthroat.json');
const DeckIds = require('../DeckIds.json');
const JokerIds = require('../JokerIds.json');

module.exports = Object.freeze({
  ...CUTTHROAT,
  winThresholds: Object.freeze([ ...CUTTHROAT.winThresholds ]),
  deal: Object.freeze([ ...CUTTHROAT.deal ]),
  disallowedMoveTypes: Object.freeze([ ...CUTTHROAT.disallowedMoveTypes ]),
  deckIds: Object.freeze([ ...DeckIds, ...JokerIds ]),
});
