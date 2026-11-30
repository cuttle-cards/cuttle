/**
 * The standard two-player rule set. Pure data: behaviour lives in free functions that take a rule
 * set (see ./index.js), so a rule set stays serializable, loggable and diffable.
 * See docs/three-player-cuttle.md, "Composing orthogonal variants".
 */
module.exports = Object.freeze({
  playerCount: 2,
  // Show every hand once the deck runs out. At two players that only reveals what could already be
  // deduced; cutthroat turns it off
  revealHandsOnEmptyDeck: true,
});
