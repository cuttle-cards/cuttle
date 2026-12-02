/**
 * rulesVersion.js
 *
 * Canonical version of Cuttle's core rule set. Stamped onto each Game at creation time (see
 * api/models/Game.js `rulesVersion`) so any game can be disambiguated back to the rules it was
 * played under.
 *
 * Semver semantics for the rule set (independent of the app's package.json version):
 *  - major: a paradigm / rules-breaking change (e.g. the hand-limit rework that introduced this
 *    versioning at 1.0.2 — players now discard down to 8 at end of turn instead of being blocked
 *    from drawing past it).
 *  - minor: an additive, backwards-compatible rule option.
 *  - patch: a clarification or enforcement fix that doesn't change legal play.
 *
 * Orthogonal, opt-in rule mods that aren't expressible on a single linear version (e.g. whether
 * jokers are shuffled in and what they do) are intentionally NOT encoded here — they will be
 * tracked in a separate `ruleVariants` column on Game when the first such variant ships.
 * 
 * VERSION HISTORY
 * 0.0.0 => First ruleset online
 * 0.0.1 (#207) => Reduced goal for 3 and 4 kings
 * 0.1.1 (#855) => Five Rework: Discard, then draw 3 cards
 * 1.0.0 (#1197) => GameState API release
 * 1.0.1 (#1320) => Cannot Three for a Three
 * 1.0.2 (#1359) => Hand limit rework: discard down to 8 at end of your turn
 * 2.0.0 (#1379) => Nine rework: put target card on top of the deck instead of returning it frozen to hand
 * 3.0.0 (#1384) => Four rework: opponent discards two cards at random instead of choosing
 * 4.0.0 => Four rework: opponent reveals three cards, and the four's player chooses two of them to discard
 * 5.0.0 (#1472) => Revealed cards stay public: a card both players have seen in a hand or the
 *   deck (a four's reveals, a three's pick, a seven's top two, glasses, a card bounced back
 *   from the field, an empty deck) stays face up until it leaves
 * 6.0.0 (#1495) => Storage encoding: the owners of stacked cards and twos are stored explicitly
 *   instead of by two-player alternation. No change to legal play; major because rows written
 *   from here on can't be read by code from before #1494 (see 1a in docs/three-player-cuttle.md)
 */
module.exports = {
  CURRENT_RULES_VERSION: '6.0.0',
};
