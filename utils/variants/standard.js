/**
 * The standard two-player rule set. Pure data: behaviour lives in free functions that take a rule
 * set (see ./index.js), so a rule set stays serializable, loggable and diffable.
 * See docs/three-player-cuttle.md, "Composing orthogonal variants".
 *
 * The values live in ./standard.json so the client can import them too: Vite can't load CommonJS
 * from our own source. Its fields:
 * - playerCount: how many seats the game has
 * - handLimit: the most cards a player may hold at the end of their turn
 * - winThresholds: points needed to win, indexed by how many Kings the player has. A player with
 *   more Kings than the table covers needs the last entry
 * - deal: how many cards each seat is dealt, by pNum
 * - jokers: whether the deck has the two jokers
 * - disallowedMoveTypes: MoveType values this variant forbids
 * - revealHandsOnEmptyDeck: show every hand once the deck runs out. At two players that only reveals
 *   what could already be deduced; cutthroat turns it off
 *
 * deckIds, the ids of every card in the deck, is added here from utils/DeckIds.json rather than
 * repeated in the JSON
 */
const STANDARD = require('./standard.json');
const DeckIds = require('../DeckIds.json');

module.exports = Object.freeze({
  ...STANDARD,
  winThresholds: Object.freeze([ ...STANDARD.winThresholds ]),
  deal: Object.freeze([ ...STANDARD.deal ]),
  disallowedMoveTypes: Object.freeze([ ...STANDARD.disallowedMoveTypes ]),
  deckIds: Object.freeze([ ...DeckIds ]),
});
