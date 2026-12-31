# Three-Player Cuttle (Cutthroat): Architecture & Phase 1 Spec

**Scope of this document:** the architecture decisions for supporting a 1v1v1 "Cutthroat"
variant, and a fully specified Phase 1. Phase 1 contains *no three-player behavior*. It is
groundwork that ships against two-player rules, gated by the existing test suite, and is
independently valuable because it fixes two latent correctness bugs.

Variant rules as written live in `src/translations/en.json` under `rules.3Players`.

- [Issue overview](#issue-overview)
- [Settled rules decisions](#settled-rules-decisions)
- [Stacks and jokers](#stacks-and-jokers)
- [Architecture decisions](#architecture-decisions)
- [Verification strategy](#verification-strategy)
- [Phase 1 — two-player-safe groundwork](#phase-1--two-player-safe-groundwork)
- [Phases 2–4 — outline](#phases-24--outline)
- [Pending items](#pending-items)

---

## Issue overview

Each line is a GitHub issue, labelled `three-player`, and links both to the issue and to its
detailed section below. Phase 1 changes
nothing for two-player games. The first user-facing release needs everything below except 4a-7
and 4h.

### Phase 1 issues

- [**1a-read** — read the new storage format](#1a-make-stack-ownership-authoritative-in-the-storage-format) ([#1494](https://github.com/cuttle-cards/cuttle/issues/1494)): parse the new stack grammar and fill in
  owners from position, while still writing the old format.
- [**1a-write** — write the new storage format](#1a-make-stack-ownership-authoritative-in-the-storage-format) ([#1495](https://github.com/cuttle-cards/cuttle/issues/1495)): switch the writer to the new format,
  with the archive sweep and the `rulesVersion` 6.0.0 bump.
- [**1b** — return stolen cards by owner](#1b-rewrite-six--nine--two-onto-controllerof) ([#1496](https://github.com/cuttle-cards/cuttle/issues/1496)): `six`, `nine` and `two` decide where a stolen
  card goes from stored ownership instead of parity.
- [**1c** — store the one-off's target player](#1c-store-the-one-offs-target-player-on-the-gamestate) ([#1497](https://github.com/cuttle-cards/cuttle/issues/1497)): record the target player at cast time,
  and check counters against the Queens of whoever played the top of the stack.
- [**1d** — variant-parameterized config](#1d-extract-variant-parameterized-config) ([#1498](https://github.com/cuttle-cards/cuttle/issues/1498)): read the win table, hand limit and empty-deck
  reveal from the rule set instead of hard-coded constants.
- [**1e** — `players[]` in `GameState`](#1e-move-gamestate-to-a-players-array) ([#1493](https://github.com/cuttle-cards/cuttle/issues/1493)): replace `p0`/`p1` with a players array, and
  pass the rule set to the move helpers.
- [**1f** — socket fan-out to N rooms](#1f-generalize-socket-fan-out-to-n-rooms) ([#1499](https://github.com/cuttle-cards/cuttle/issues/1499)): build one socket payload and room per player
  instead of a fixed two.

### Phase 2 issues

- [**2a** — schema and lobby for N seats](#2a-schema-and-lobby-for-n-seats) ([#1500](https://github.com/cuttle-cards/cuttle/issues/1500)): add the third-seat columns, let games be
  created, joined and readied with three players, and reject ranked mode for them.
- [**2b** — seat lookup and fail-open seat checks](#2b-seat-lookup-and-the-fail-open-seat-checks) ([#1501](https://github.com/cuttle-cards/cuttle/issues/1501)): map users to seats through one
  helper, closing two checks that would put a third player in the spectator room.
- [**2c** — the remaining seat lists](#2c-the-remaining-seat-lists) ([#1502](https://github.com/cuttle-cards/cuttle/issues/1502)): add the third seat everywhere else seats are
  listed.
- [**2d** — rematch under seat rotation](#2d-rematch-under-seat-rotation) ([#1503](https://github.com/cuttle-cards/cuttle/issues/1503)): rematch by rotating seats, with unanimous
  agreement, and a game-over dialog for every seat. Lands as two PRs: the server, then the client.
  Replaced 4b, so it ships in the first release.

### Phase 3 issues

- [**3a** — cutthroat rule set, dealing and win detection](#3a-cutthroat-rule-set-dealing-and-win-detection) ([#1504](https://github.com/cuttle-cards/cuttle/issues/1504)): define cutthroat's rule set,
  deal 5/5/5 from a 54-card deck, and record a third player's win.
- [**3b** — cross-board targeting](#3b-cross-board-targeting) ([#1505](https://github.com/cuttle-cards/cuttle/issues/1505)): let targeted moves name the opponent they target,
  and reject targeting yourself.
- [**3c** — counter priority](#3c-counter-priority) ([#1506](https://github.com/cuttle-cards/cuttle/issues/1506)): pass the chance to counter clockwise, resolving once every
  other player declines.
- [**3d** — jokers](#3d-jokers) ([#1507](https://github.com/cuttle-cards/cuttle/issues/1507)): add the joker moves, joker targeting, stacks on face cards and the
  54-card deck to the engine.

### Phase 4 issues

- [**4a** — seat-based board and target picker](#4a-seat-based-board-and-target-picker) ([#1508](https://github.com/cuttle-cards/cuttle/issues/1508)): a three-seat board, and a picker for
  choosing which opponent a targeted card hits. Tracks the seven items that deliver it:
  - [**4a-1** — store and payload for three seats](#4a-1-store-and-payload-for-three-seats) ([#1539](https://github.com/cuttle-cards/cuttle/issues/1539)): a second
    opponent in the client store; the rule set on every game sent to the client; and the Four's
    target and the third seat's readiness in the payload.
  - [**4a-2** — three-player e2e harness](#4a-2-three-player-e2e-harness) ([#1540](https://github.com/cuttle-cards/cuttle/issues/1540)): Cypress commands and assertions
    that set up, drive and check a three-player game.
  - [**4a-3** — seat-based board](#4a-3-seat-based-board) ([#1541](https://github.com/cuttle-cards/cuttle/issues/1541)): the board with two opponent seats, and card
    targeting on either one. Lands as four PRs: a scaffold, the game view shell, a shared
    move logic composable, then the board.
  - [**4a-4** — Four target picker and counter flow](#4a-4-four-target-picker-and-counter-flow) ([#1542](https://github.com/cuttle-cards/cuttle/issues/1542)): choose who a
    Four hits, and decline a counter when someone after you can still counter. Lands as two PRs:
    the counter flow, then the Four picker.
  - [**4a-5** — who knows each card](#4a-5-who-knows-each-card) ([#1543](https://github.com/cuttle-cards/cuttle/issues/1543)): mark cards in your hand that only some
    players know, through Glasses, and name whose Glasses see your hand.
  - [**4a-6** — seat-aware animations](#4a-6-seat-aware-animations) ([#1561](https://github.com/cuttle-cards/cuttle/issues/1561)): cards on the
    three-player board animate from the seat they leave to the seat they reach.
  - [**4a-7** — jack ownership](#4a-7-jack-ownership) ([#1562](https://github.com/cuttle-cards/cuttle/issues/1562)): show who owns each
    card in a stack, and who gets the stack back when its stealers are removed.
- [**4b** — simplified game-over dialog](#4b-simplified-game-over-dialog) ([#1509](https://github.com/cuttle-cards/cuttle/issues/1509)): dropped; 2d
  generalizes the game-over dialog and rematch instead.
- [**4c** — Go Home in the game menu](#4c-go-home-in-the-game-menu) ([#1510](https://github.com/cuttle-cards/cuttle/issues/1510)): replace concede and stalemate with Go Home.
- [**4d** — three-player games in the current-games list](#4d-three-player-games-in-the-current-games-list) ([#1511](https://github.com/cuttle-cards/cuttle/issues/1511)): show three-player games on
  the home page, so players can get back to them.
- [**4e** — jokers on the board](#4e-jokers-on-the-board) ([#1512](https://github.com/cuttle-cards/cuttle/issues/1512)): joker card art, stacks drawn on face cards,
  and playing a joker from your hand.
- [**4f** — rules page lines](#4f-rules-page-lines) ([#1513](https://github.com/cuttle-cards/cuttle/issues/1513)): explain glasses, the empty deck and jokers for cutthroat,
  in all five locales.
- [**4g** — three-player lobby and game creation](#4g-three-player-lobby-and-game-creation) ([#1544](https://github.com/cuttle-cards/cuttle/issues/1544)): create and join a
  three-player game from the home page, show each game's rules, and show three seats in the lobby.
- [**4h** — spectate from any seat](#4h-spectate-from-any-seat) ([#1545](https://github.com/cuttle-cards/cuttle/issues/1545)): let spectators watch a three-player game
  from any of the three seats. Lands after the first release.

### Standalone issues

- [**Counter validator accepts any card**](#found-along-the-way) ([#1514](https://github.com/cuttle-cards/cuttle/issues/1514)): reject a counter that
  isn't a Two. An existing bug, independent of this plan.

---

## Settled rules decisions

Decided in design discussion; not all are derivable from `en.json`.

| Topic | Decision |
|---|---|
| Glasses eight | **Private to the controller.** Glasses show their controller every other player's hand, including cards drawn while the glasses are in play; nobody else sees those cards through them. A seen card stays seen until it leaves the hand, even after the glasses are scrapped or stolen, as under 5.0.0. Identical to today at two players, where the controller is the only other player. See [Private glasses](#private-glasses). |
| Four's reveal | **Public** -- every player sees the cards a four's victim reveals. |
| Empty-deck reveal | **Not revealed** in cutthroat. At two players the reveal is a convenience for information you could already deduce -- every card not on the field, in the scrap or in your hand must be in your opponent's. At three players only the *union* of the two opponents' hands is deducible, not the split, so revealing would add information the game never earned. Two-player behaviour is unchanged. |
| Hidden information | The four's and the seven's reveals are public. Glasses are the **only** source of private knowledge: what everyone has seen stays in the global `revealedCards` set, and what only one player has seen lives in that player's `seenCards`. The guiding distinction: reveals that are deliberate card effects carry over to three players; reveals that are conveniences for deducible information carry over only if the deduction does. |
| Counter priority | Clockwise (ascending pNum) from whoever last added to the stack. p0 casts → p1 may counter → if p1 declines, p2 may counter → if p2 counters, p0 may counter that, then p1, etc. Declines are cleared each time the stack grows. |
| Stalemate | All three players passing consecutively (one full round). |
| Concede | **Not allowed** in cutthroat. |
| Stalemate request | **Not allowed** in cutthroat. |
| Win thresholds | 14 points / 9 with one King / 5 with two Kings / 0 with three Kings. |
| Hand limit | 7 (vs 8 in two-player). |
| Deal | 5 cards each; dealer rotates per game; play starts left of the dealer. **Confirmed intentional** -- unlike two-player's 5/6, later players get no extra card, since acting later in a 1v1v1 carries its own advantage. |
| Jokers | **In scope at launch**, for balance: the lower win thresholds put a player in check after a single King, and jokers add answers to Royals. Two jokers, ids `XR`/`XB`, rank 14. Cutthroat's rule set turns them on; the `ruleVariants` flag is kept for a future 2v2 variant but not exposed as a toggle. See [Stacks and jokers](#stacks-and-jokers). |
| Buried stealers | Only the **top** stealer of a stack (jack or joker) may be targeted, by anything. This keeps the existing top-jack-only rule and extends it to jokers. After 1a it is no longer required by the representation, so it stands as a deliberate rule. |
| Targeting scope | A target must belong to an **opponent, never yourself**. The Nine may hit any opponent's card. Applies equally to the Two, the Jack, the Joker and scuttles, whose target card says which opponent they hit, and to the Four, whose request names its victim (see 3b). |
| Seven reveals | The top two cards are revealed to **every** player, not just the caster. |
| Rematch agreement | **Unanimous** -- all N players must accept. Generalizes `p0Rematch && p1Rematch`. |
| Rematch series name | Players in **first-game seating order**, then each player's wins in that same order, then stalemates: `A VS B VS C 0-2-1-1` means A has 0 wins, B 2, C 1, with 1 stalemate. This is the current two-player name generalized, so two-player names are unchanged. |
| Leaving a game | A **Go Home** menu item replaces Concede/Stalemate in variants that disallow them. Plain navigation: the game persists and the player may return. |
| Queen protection | A Queen protects her owner's board against **every** opponent's targeting effects -- Twos (both effects), Nines, Jacks, and Jokers. Not caster-scoped. |
| Rematch / dealer rotation | **Seat rotation**, generalizing the existing two-player swap: `newSeats = [...seats.slice(1), seats[0]]`. Since p0 always starts, rotating by one advances the starter clockwise each game. No `firstPlayerPNum` column. |

## Stacks and jokers

Settled. Jokers are "Royals with the effect *steal target Royal*", and the attachment model is
chosen so that **stacks never nest**: jacks and jokers are both *stealers* attached to the card
being controlled.

- **A stack is a base card plus an ordered list of stealers**, bottom to top.
- **Bases** are point cards (in `points`) and Royals in `faceCards`: Kings, Queens and Glasses
  eights.
- **Stealers are never bases.** A jack always sits on a point card; a joker always sits on whatever
  it stole. A joker played on a jack or on another joker attaches to *that stealer's base*. So if
  p1 jacks p0's Ten of Hearts and p0 jokers that jack, p0 has stolen the Ten back:
  `TH-p0(JH)` in `p1Points` becomes `TH-p0(JH-p1,XR)` in `p0Points`. (The top stealer carries no
  suffix: its owner is the controller, which the column already says. See 1a.)
- **Control** is the owner of the top stealer, or the base's own owner when there is none. The base
  sits in its controller's array.
- **A jack** steals a point card, including one whose stack already ends in a joker.
- **A joker** must target a Royal: a Royal base, or the top stealer of any stack. An *unstolen*
  point card cannot be jokered, since it is not a Royal and carries nothing Royal. An eight played
  as points can be jacked but not jokered; an eight played as glasses is a Royal base.
- **Ids `XR` and `XB`, rank 14.** Two characters, so they pass the existing length check; `X` is
  not a rank letter and `R`/`B` are not suit letters. Rank 14 is deliberate: the points, scuttle,
  face-card, one-off and jack validators all reject it (`rank > 10`, `rank >= 11`, the `[8, 12, 13]`
  whitelist, the one-off `switch` default, `rank !== 11`), so a joker cannot be played as anything
  else. A rank of 0 would pass the point checks. The exception is the counter validator, which
  checks no rank at all — see [Found along the way](#found-along-the-way).

Interactions (all confirmed):

1. **Two on a stack.** Targeting the top stealer scraps it, and control drops to the next stealer
   down, or to the base's owner. Targeting a Royal base (a stolen King) scraps the King and its
   whole stack. Both are legal and have different outcomes.
2. **Nine on a stack.** The top stealer goes on top of the deck and control drops a level. A Royal
   base goes on top of the deck and its stealers are scrapped, as `nine.js` already does for point
   and face-card targets.
3. **Top-only targeting.** Only the top stealer can be targeted, by anything. For a joker this costs
   nothing, since targeting any stealer in a stack would attach it to the same base.
4. **Six.** It scraps every Royal, including jacks and jokers. Every face-card stack goes to the
   scrap whole; every point stack loses its stealers and returns to `players[card.owner]`.
5. **Ace.** It scraps all point cards along with their stealers, jokers included. Face-card stacks
   are unaffected.
6. **Queens.** The graded rule applies to jokers as to jacks: with one Queen, only she can be
   targeted; with two, nothing on that board can. A lone Queen can be jokered, and once stolen she
   protects the thief.
7. **Kings.** A stolen King counts toward the thief's threshold and comes off the victim's. The win
   check runs after the move, so jokering a King can win on the spot.
8. **Glasses.** Revealing follows the array a card sits in, so jokering glasses hands the view to
   the thief at once: they see both other hands, including the former holder's. The former holder
   keeps seeing what they had already seen, until those cards leave the hand. See
   [Private glasses](#private-glasses).
9. **No counter window.** Playing a joker is a Royal play like a jack, not a one-off, so Twos cannot
   counter it.
10. **Sevens.** A revealed joker needs a new `sevenJoker` move, and `seven-discard`'s "both jacks are
    unplayable" condition becomes "neither revealed card can legally be played".

---

## Architecture decisions

### Share the tables

`Game`, `GameStateRow`, and `Match` are all shared; none are forked.

- **`Game`** — extend with `playerCount` (default 2) and `ruleVariants`, plus `p2`/`p2Ready`/`p2Rematch`.
  `utils/rulesVersion.js` already anticipates a `ruleVariants` column, naming jokers as the
  motivating example. Forking `Game` would mean forking everything hanging off it:
  `UserSpectatingGame.gameSpectated`, the lobby list, `get-history`, `archive`, rematch chains,
  and `lockGame`.
- **`GameStateRow`** — add nullable `p2Hand`/`p2Points`/`p2FaceCards`; relax `playedBy` from
  `isIn: [0, 1]` to `[0, 1, 2]`. Purely additive, so historical rows replay with no backfill.
- **`Match`** — untouched. It is ranked-only infrastructure (`player1`/`player2`, created only
  when `game.isRanked` per `api/helpers/add-game-to-match.js:20`) and feeds season scoring.
  **Cutthroat ships casual-only.** Ranked 1v1v1 is a ratings-design problem, not a schema one.

### Share the effect helpers; fork the game-loop policy

Of the 24 directories under `api/helpers/game-states/moves/`:

- **4 are simply disabled** in cutthroat (`concede`, `stalemate-request`/`-accept`/`-reject`) —
  a variant disallow-list (`disallowedMoveTypes`), not a fork.
- **~2 genuinely differ**, and only in *priority*: `counter` and `resolve`.
- **~18 are identical**, either outright or once the target player is made explicit.

A fork would duplicate ~3,600 lines to vary maybe three of them. The real variance is not in
"what a card does" — it is in turn order, priority, victory, dealing, and stalemate. Those
belong in a **variant policy object**, e.g. `utils/variants/cutthroat.js`:

```js
// resolved rule set -- PURE DATA, no functions (see below)
{
  playerCount: 3,
  handLimit: 7,
  winThresholds: { 0: 14, 1: 9, 2: 5, 3: 0 },
  deal: [ 5, 5, 5 ],
  jokers: true,
  deckIds: [ /* 54: the standard 52 plus XR and XB */ ],
  disallowedMoveTypes: [ 'concede', 'stalemateRequest', 'stalemateAccept', 'stalemateReject' ],
  revealHandsOnEmptyDeck: false, // derived: playerCount === 2 -- see settled decisions
}
```

Turn order needs no field here: seat rotation means p0 always starts, so the active player is
`turn % playerCount`, and the state already says how many players there are (see the
settled-decisions table). `whoseTurn(state)` therefore takes no rule set.

### Composing orthogonal variants

Named presets do not compose: the moment an option is orthogonal (jokers on/off) you need
cutthroat, cutthroat+jokers, standard, standard+jokers. Model it as **flags -> resolver ->
effective rule set**. `Game.playerCount` and `Game.ruleVariants` (e.g. `{ jokers: true }`) resolve
**once per request** at the controller boundary into the plain object above. The resolver is the
single place composition and interaction rules live -- jokers change deck size, which in turn
affects stalemate dynamics.

**Flags have a policy per player count.** Each `ruleVariants` flag is a boolean with, per player
count, a `default` and whether it is `toggleable` (`VARIANT_FLAGS` in `utils/variants`). A flag that
isn't toggleable at a player count only ever takes its default, so it is fixed there; jokers are
fixed off at two players and on at three. Creation fills in every flag, so a stored game says what it
was played with and never depends on a later default. A game created before a flag existed lacks it,
and reads its default: that is each flag's legacy read rule, so a new flag's default must be what
those games were played with. Each base rule set is built with its player count's defaults; a flag
that becomes toggleable needs the resolver to compose its effects (for jokers, the deck) first.

**Not every rule value is a flag.** Some are derived by the resolver rather than chosen.
`revealHandsOnEmptyDeck` is `playerCount === 2`: the reveal is a convenience for information a
player could already deduce, and the deduction only holds when exactly one opponent's hand is
hidden (see the settled-decisions table). No player count makes both settings sensible, so it is
not a `ruleVariants` option. It stays a named value on the resolved rule set, though, rather than
being computed from the state the way `whoseTurn` reads the player count from the state: turn
order is a fact of seating, while the reveal is a rule decision, and naming it keeps it visible in
a logged rule set and leaves one place to change if a future variant decides otherwise.

**The rule set is pure data.** Keep behaviour in free functions that *take* the rule set --
`pointsToWin(ruleSet, kingCount)` rather than `ruleSet.pointsToWin(kingCount)` -- so it stays
serializable, loggable and diffable, which matters for the analysis use case behind the 6.0.0
bump.

**Delivery: taken from the game, and passed alongside the state rather than on it.** The game is
the source of truth: `Game.playerCount` and `Game.ruleVariants`, frozen at creation. Every caller
that unpacks a state holds the game — `move.js`, `ai/ai-move.js`, `get-game.js`,
`spectate/join.js` and `load-fixture-gamestate.js` — and so do the helpers that already take a
`game` input, `createSocketEvents`, `publishGameState`, `checkGameStateForWin` and `dealCards`,
which resolve it there.

The move helpers are the one layer without the game: `validate` and `execute` receive only
`currentState`, `requestedMove`, `playedBy` and `priorStates`. The rule set crosses that boundary
the way `priorStates` already does — `move.js:52` and `:57` pass `game.gameStates` to every
`validate` and `execute` — as one more argument resolved from the game. `updateRevealedCards` and
`checkGameStateForWin` take it as an argument too, and every other caller of the move helpers,
including the AI's search for legal moves, must pass it.

Saving and unpacking are the same kind of layer: `saveGamestate` and `unpackGamestate` receive a
state or a row, not the game, yet both run `validateGamestate`, whose `validateAllCards` checks the
state against the rule set's `deckIds`. So all four take the rule set as a required argument (3a),
and their callers resolve it from the game.

It is **not** attached to the state. The state passes through two fixed field lists, in
`validateGamestate` and in pack, and config riding on it can be silently dropped by either: review
caught exactly that, since unpack's last step is `validateGamestate`, which rebuilds the state from
a fixed list. Keeping config off the state also keeps the standing rule for new state fields (see
[Pending items](#standing-rule-every-new-gamestate-field-goes-through-unpack-validation-and-pack))
about state only.

**The argument is required.** Every helper that takes the rule set declares it `required: true`,
so Sails rejects a call that forgets it, at whichever layer drops it, before the helper runs. There
is no default: a default would silently apply two-player rules to a three-player game. The rule set
is chosen in one place, `resolveRuleSet(game)` at the controller boundary, and that is where it is
checked against its game (3a's resolver rejects invalid combinations). Below that boundary helpers
trust it and read its values directly, e.g. `ruleSet.handLimit`. Only lookups with logic of their
own are functions in `utils/variants`, such as `pointsToWin(ruleSet, kingCount)`.
`createSocketEvents` and `publishGameState`, which hold the game, resolve the rule set from it when
it is omitted.

1e first shipped the argument as optional, defaulting to the standard rules, with every rule value
read through an accessor that threw when the state's player count disagreed with the rule set's.
1d replaced that with the required argument: the guard existed only to catch the default, and a
required input catches a forgotten argument sooner, at the call rather than at the first read.

**The parser stays variant-blind.** Jokers require extending the id alphabet -- `convertIdToCard`
demands exactly 2 characters today -- but the parser never needs to know whether jokers are
*enabled*: it accepts `XR`/`XB` unconditionally, and a game without them simply never contains
those ids. Same self-describing principle as the encoding discriminator and the context-free
`convertCardToStr`. Deck *composition* is a different layer, and is variant-aware:

| Layer | Variant-aware? |
|---|---|
| `convertStrToCard` / `convertCardToStr` | **No** -- accepts the full possible alphabet |
| `deal-cards.js`, `validate-all-cards.js` | **Yes** -- which cards exist, from the rule set's `deckIds` (3a). Save and unpack take the rule set so `validate-all-cards.js` can check against it |
| Rules helpers | **Yes** -- how cards behave |

**Two properties to enforce.** `ruleVariants` is frozen at creation, like `rulesVersion` --
toggling jokers mid-game would make already-stored rows uninterpretable. And the resolver must
**reject invalid combinations** at creation rather than producing nonsense at move time: the rules
text defines jokers for 3- and 4-player, not for 1v1. Both are enforced on the `Game` model, so they
hold on every path that creates or updates a game: `beforeCreate` resolves the flags, refusing an
invalid combination and storing every flag's value, and `beforeUpdate` refuses any change to
`playerCount` or `ruleVariants` (3a).

Rationale for sharing over forking:

1. **A fork would preserve the bugs in 1b/1c.** Those helpers encode a two-player *coincidence*
   rather than the actual rule. Forking lets the wrong version keep shipping to the flagship mode.
2. **The ruleset versions actively.** Six bumps to date: the Four reworked twice, the Nine once,
   the Five once, the hand limit once. Each would have been a two-site change under a fork, in a
   codebase that keeps `RESOLVING_FOUR` alive purely so stored games replay.
3. **The cost is asymmetric.** Share → fork is cheap and local. Fork → merge never happens.

**Where forking *is* right:** the client view (a seat-based board component rather than branching
inside the 1634-line `GameView.vue`, preserving the `data-opponent-*` / `data-player-*` selector
contract that 38 e2e specs depend on) and the AI (max^n is not a port of minimax — out of scope).

### Private glasses

Glasses are private to their controller (see the settled-decisions table). This is the only
private knowledge in cutthroat, and it is built so that two-player games store and send exactly
what they do today.

**State.** Each entry of `players[]` carries `seenCards: Card[]` — cards in other players' hands,
or in the deck, that this player has seen and the others have not. `revealedCards` keeps its
meaning: the cards everyone has seen. `seenCards` holds references to cards already in a hand or
the deck, so `validate-all-cards.js` does not count it, any more than it counts `revealedCards`.

**Rebuilding.** `update-revealed-cards.js` rebuilds both from the previous state and where the
cards now sit, never from the move's output, so a client cannot mark a card as seen:

1. Start from the previous `revealedCards` and each player's previous `seenCards`.
2. Apply the public reveals as today: cards bounced from the field or scrap into a hand or the
   deck, a seven's top two, a four's reveals, and every hand on an empty deck when the rule set's
   `revealHandsOnEmptyDeck` is set.
3. **Glasses:** each player with an eight in `faceCards` adds every other player's hand to their
   own `seenCards`.
4. **Promote:** a card seen by every player except the one holding it moves into `revealedCards`
   and out of every `seenCards`. A card in the deck is promoted only once every player has seen it.
5. **Prune:** drop cards that have left the hands and the deck, from every set.

**Promotion keeps two-player games unchanged.** At two players the glasses holder is the only
other player, so every glasses reveal is promoted on the spot: `seenCards` is always empty and
`revealedCards` is exactly what 5.0.0 computes.

**Storage.** One `jsonb` column per seat, `p0SeenCards` / `p1SeenCards` / `p2SeenCards`, following
the `pXHand` pattern: `[]` by default for p0 and p1, and null in two-player rows for p2, like every
other `p2*` column, so unpack maps each straight onto `players[i].seenCards`. The
legacy read rule is *empty*, which is exact, since promotion keeps the sets empty at two players.
The columns land in **2a** with the other `p2*` columns, because nothing can fill them before a
third seat exists, and adding a column needs a manual `ALTER TABLE` at deploy (production runs
`migrate: 'safe'`; see #1472 for the `revealedCards` precedent). Until then **pack throws on a
non-empty `seenCards`**, so a set can never be dropped silently — the same reasoning as pack
refusing to write legacy strings (1a).

**Socket payloads.** `create-socket-events.js` builds each payload player by spreading the
gamestate player into it, so it must **strip `seenCards`** — otherwise every player's payload
would carry the ids of the cards each other player has seen. The strip ships with the field (1e).
Showing the sets ships with 1f:

- each perspective marks cards itself rather than in the shared pre-pass: a card in player h's hand
  is face up for viewer v if h is v, if it is in `revealedCards`, or if it is in v's `seenCards`;
- cards in your own hand that other players have seen carry `knownBy: [pNum…]`, so the UI can
  show who knows them; spectators get `knownBy` too;
- `hideOpponentHand`'s glasses branch stays, as the live half of the rule.

**Client and rules text.** 4a-5 distinguishes "everyone knows this" (the existing eye icon) from
"known to pX"; 4f words the glasses line accordingly.

---

## Verification strategy

**1a, 1b and 1c fix defects that cannot be observed at two players.** The two-player alternation
they remove is *accidentally correct* wherever only two players exist, which is exactly why the
bugs have survived. This has a direct consequence for how the issues are written and reviewed:

> The existing suite is a **no-regression gate, not a correctness proof.** A green run says the
> refactor changed nothing at two players — which is necessary, and says nothing about whether the
> defect is fixed.

Correctness is proved instead by **object-level unit tests over synthetic multi-player
GameStates**. The move and resolve helpers are synchronous pure functions of `currentState`, so a
hand-built three-player state exercises them with no schema support, no `p2` columns and no
database round-trip — Phase 2 is not a prerequisite. They are still Sails helpers, so these belong
in `tests/unit/specs/sails/` alongside the existing engine specs, which already boot Sails via
`tests/unit/setup-sails.vitest.js`.

This is the reason **1e ships early**: `players[]` is what gives the synthetic third player a
natural shape. Without it, every such test needs an ad-hoc `p2` key and template-literal indexing.

Worked example of why two players is not enough, for 1b: take TH owned by p0, jacked by p1, then
p0, then p1. Explicit ownership returns it to p0. Parity sees `jackCount = 3`, odd, and returns it
to "the other player" — also p0. The two agree, and they agree in *every* two-player
configuration. Only a third distinct owner separates them.

### Suggested order

| Order | Item | Why |
|---|---|---|
| 1 | **1a-read**, **1e** (parallel) | Both independent. Together they unblock everything else. |
| 2 | **1b**, **1c** | Need 1a-read; need 1e to be provable. |
| 3 | **1d**, **1f** | Independent throughout; cleaner after 1e. |
| 4 | **1a-write** | Any time after 1a-read; must land before Phase 2 opens a third seat. Carries the archive sweep and the 6.0.0 bump. |

---

## Phase 1 — two-player-safe groundwork

Every item ships against two-player rules with the existing suite as the regression gate.
Items **1a–1c** are specified in full. **1d–1f** are specified to issue granularity.

### 1a. Make stack ownership authoritative in the storage format

**Problem.** Ownership is *positional*, not authoritative. Suffixes are generated by alternating
between exactly two values at pack time (`convert-card-to-str.js:18-22`), and `is-top-jack.js`
documents the consequence: "Each jack's owner is derived from its position in the stack, so
removing a buried jack silently reassigns every jack above it."

The recorded data is complete for two players (see [Reading legacy rows](#reading-legacy-rows) —
the suffix list is the real ownership sequence, shifted one position). What fails at three players
is the *scheme*, not the coverage: alternation can only ever express a flip between two
participants, so a stack where two different opponents each jacked the same point card is
structurally inexpressible. A point card's original owner likewise stops being recoverable by
parity once a third player can take it.

This blocks 1b entirely. Jokers widen it: face cards can now carry stacks too (see
[Stacks and jokers](#stacks-and-jokers)), and those stacks mix jacks and jokers.

1a ships as **two changes, 1a-read and 1a-write**, so that it can be rolled back at every step —
see [Delivery](#delivery-1a-read-then-1a-write).

**Also note:** `pack-gamestate.js:61-65` passes `attribute.player` — the *column* — into
`convertCardToStr` under a comment reading "the cards owner is needed". The column is the
**controller**, not the owner. The existing code already conflates the two.

#### Target format

```
cardStr    := cardId [ "-" pNum ] [ "(" attachment { "," attachment } ")" ]
attachment := cardId [ "-" pNum ]        ; the writer omits the suffix on the last attachment only
cardId     := rank suit                  ; exactly 2 characters, including XR and XB
pNum       := "p" digit
```

**"Column" means a per-player column** — `pXHand`, `pXPoints`, `pXFaceCards` — whose name says
which player holds or controls the cards in it. The shared columns (`deck`, `scrap`, `twos`, and
the snapshot slots such as `targetCard` and `oneOffTarget`) say nothing about a player.

- The host card's `-pNum` is the base's **original owner** — the player who played it to the field.
  Bases live in `pXPoints` or `pXFaceCards`.
- Each attachment's `-pNum` is **that stealer's owner** — the player who played that jack or joker —
  **except the top attachment's**, which the writer omits. The top stealer's owner is the
  controller, and a stack sits in its controller's column, so the suffix would only repeat it.
- In general a suffix is written **whenever the owner is not recoverable from the column**:
  - unstacked card in a per-player column -> owner == column -> **omit**, which keeps the
    overwhelming majority of card strings byte-identical to today;
  - stacked card -> **write** the base's suffix and every stealer's except the top one's;
  - card in `twos` -> no per-player column at all -> **always write** (e.g. `2H-p2`);
  - unstacked card in the deck, the scrap or another shared slot -> **nothing written**; no owner
    is needed there.

That is the minimum: n suffixes for n stealers, the base's plus all but the top stealer's. It is
also exactly the count the legacy format writes — legacy is this scheme with every suffix sitting
one card too high (see [Reading legacy rows](#reading-legacy-rows)).

Examples: `TH-p0(JH-p2,JC)` in `p1Points` — p0 played the Ten of Hearts, p2 jacked it, then p1
jacked it; controller p1 (the column), original owner p0. `KH-p0(XR)` in `p1FaceCards` — p0's King,
held by p1's joker.

**A stacked card in a snapshot slot** such as `targetCard` is written the same way. Its top
stealer's owner cannot be recovered there, since the slot names no player — but nothing reads
attachments or owners from snapshot slots, so it is simply left null.

**Legacy strings are mostly valid in this grammar, but never read by it.** No legacy row contains a
face-card stack or a joker — `validate-all-cards.js` rejects attachments on any non-point card — and
nearly every legacy string also parses under this grammar. It is not a strict subset, though, on two
counts:

- **Syntactically:** pack's column-less path has written suffixes like `JH-undefined` into
  `targetCard` and `oneOffTarget` (see [Found along the way](#found-along-the-way)), which don't
  match `pNum`.
- **Semantically:** a legacy string that does parse still *means* something else, because legacy
  suffixes sit one card too high.

So **the reader classifies a string as legacy first — a stacked card with no host suffix — and then
ignores its attachment suffixes without validating them**, exactly as today's reader does. That
handles `-undefined` with no special case, and is why no data migration is needed: the legacy reader
is permanent for replay anyway, and 1a-write stops the column-less path producing new ones.
Accepting the whole grammar in 1a-read still means the storage format changes exactly once.

#### Reading legacy rows

The format is **self-discriminating per card string** — no version field is consulted anywhere.
The signal differs by column, because the suffix rule does:

| Column | Legacy signal | Why unambiguous |
|---|---|---|
| `pXPoints`, card has attachments | no host suffix | the new format always writes one on a stacked card, and pack throws rather than omitting it. A bare last attachment is a second signal: legacy suffixes every attachment |
| `pXHand` / `pXPoints` / `pXFaceCards`, card unstacked | n/a | neither format writes a suffix, and owner == column either way, so misclassification is harmless |
| `pXFaceCards`, card has attachments | n/a | only the new format can produce a face-card stack |
| snapshot slots (`targetCard`, `oneOffTarget`) | n/a — never reconstructed | informational only: nothing reads attachments or owners from them, so a legacy snapshot simply unpacks with null owners. The pack guard does not apply to them |
| `twos` | no suffix on any entry | the new format always writes one here; legacy owners reconstruct by alternation from the caster, `twos[i].owner = (caster + i + 1) % 2` |

This is per-row rather than per-game, which matters given the deploy sweep cannot be atomic (see
the deploy note): a game can legitimately hold rows written on either side of the release.

> **Decoding is structural; `rulesVersion` records the change for analysis.** Two separate jobs:
>
> - **Parsing** never consults a version. `unpackGamestate` receives a `GameStateRow`, not a
>   `Game`, so version-gated decoding would mean threading game metadata into the parser, against
>   the context-free direction settled above. Structural detection is also self-checking: a bad
>   migration cannot corrupt decoding.
> - **Analysis** uses `rulesVersion`, bumped to **6.0.0** when 1a-write ships, with a
>   `VERSION HISTORY` entry in `utils/rulesVersion.js` recording that it is a storage-encoding
>   change with no change to legal play. Recovering the encoding from a jsonb regex over `pXPoints` is a
>   poor query experience, and a distinction never recorded cannot be retrofitted; collapsing two
>   versions later is trivial by comparison.
>
> **Major: 6.0.0** (decided in review). No legal play changes, but the change is not
> backwards-compatible: rows written after 1a-write cannot be read by code from before 1a-read.
> A major bump marks that boundary for anyone analyzing or replaying games. The only code that
> compares `rulesVersion`, `parseInt(game.rulesVersion, 10) === 3` at `get-log.js:124`, is
> unaffected. Deploy safety is a separate concern, handled by splitting 1a into a read change and a
> write change so that each step can be reverted.
>
> **A few straddling games are expected and acceptable.** Merges deploy automatically and
> immediately, so there is no window to coordinate: the procedure is simply *sweep, then merge*
> (see 1a-write's merge checklist). Games created between the sweep and the deploy finishing will hold
> rows in both encodings under one creation-time stamp. That costs **analysis precision on a
> handful of games, not correctness** — decoding is structural and per-row, so they render
> correctly, and structural detection still yields their true per-row encoding if analysis ever
> needs it. Not worth building a maintenance mode to prevent.
>
> If a third encoding is ever needed, revisit: an explicit `encoding` column on `GameStateRow`
> has the right granularity and would not spend `rulesVersion`'s semantics a second time.

#### Object layer

Add a single field to the Card object:

```
owner: pNum | null   // the player this card belongs to; null in the deck and the scrap
```

For a card in a hand, that is its holder. For a card on the field, it is the player who played it
there: a base's original owner, or a stealer's controller. Control stops being stored and becomes a
derivation:

```js
const controllerOf = (base) => base.attachments.at(-1)?.owner ?? base.owner;
```

**Do not add a separate `controller` field.** A stealer *is* a card, so `Card` would then carry two
fields each meaningful in only one nesting position — reintroducing exactly the position-dependent
meaning that caused this bug.

**The `twos` stack carries `owner` too.** `twos` is a bare `Array<Card>` serialized through the
generic path in `pack-gamestate.js`, so nothing records who played each counter. At two players the
owners are derivable by alternation from the caster; at three they are not -- the same failure as
jack ownership, in a different column. A counter Two arrives from its player's hand already
carrying its owner (see below), and pack writes it per the rule above. Audited against the other
card-bearing fields: `deck` and
`scrap` need no owner, `oneOff`'s caster is derivable from `turn` (1c), and
`oneOffTarget`/`fourRevealedCards` are covered by `oneOffTargetPNum` (1c). `twos` is the only
remaining gap.

**Hand cards carry `owner` too, filled in from their column by unpack.** Every move that puts a
card on the field from a hand — points, Royals, jacks, jokers, counters — takes it from the
player's *own* hand, so the card brings its owner with it and the move need not set it. An earlier
draft left hand cards ownerless on the grounds that the value only repeats the column; but the play
moves are its consumer, and leaving it null made every freshly played card ownerless until the
next unpack, which review caught as a validation failure. The deck and the scrap stay ownerless:
nothing reads an owner there.

#### Lifecycle

**Owners come from position, not from moves.** Unpack fills them in for every card in a hand or
on the field — from the column, or from suffixes where the column cannot tell — and so does
`saveGamestate`, before it validates, through the same shared helper. Pack writes
them only where the column cannot recover them. So moves never clear `owner`. A card that leaves a
hand for the deck or the scrap mid-move may carry a stale owner in memory for the rest of that
move, but nothing reads an owner there and pack writes none, so it is gone after the next unpack.
Re-entry needs nothing special: a card a Three takes from the scrap is filled in as its new
holder's at the next unpack.

Moves set `owner` in one case only: **the Seven moves that play from the deck** — `seven-points`,
`seven-face-card`, `seven-jack` and, with jokers, `sevenJoker`. Those cards reach the field without
passing through a hand, so there is no owner to inherit. Everything else is hydrated by unpack and
carried through `_.cloneDeep` by `execute`.

The invariant covers cards on the field only. `validate-gamestate.js` checks it on the in-memory
state, which `save-gamestate.js:18-20` validates *before* packing:

- every base has an `owner`;
- an unstacked base's owner equals its column;
- every stealer has an `owner`, and the top stealer's equals its base's column.

Review caught that an earlier blanket check would have rejected every ordinary points move,
because freshly played cards then had a null owner. Filling in hand owners removes that null, so
the strict check holds.

#### Pack decides which suffixes to write, and refuses to write legacy

**The serializer cannot decide on its own whether a suffix is needed.** An unstacked Two in
`p0Points` and a counter Two in `twos` are identical in memory — `owner: 0`, no attachments — yet
only the second must carry a suffix. Review caught this; an earlier draft of this spec made
`convertCardToStr` responsible for the choice and said to delete pack's points branch. Instead:

- `convertCardToStr` writes a base suffix **whenever the base's `owner` is set**, and a suffix on
  every attachment **except the last**. Omitting the top stealer's suffix is structural — it needs
  no column — so the serializer stays context-free.
- `packGamestate`, the only layer that knows the column, makes the column-dependent choice: it
  removes `owner` from every unstacked card outside `twos` — in hands, points, face cards, the
  deck, the scrap and the other card slots — since there it is either derivable or unused. Stacked
  cards and every card in `twos` pass through as they are.

This is consistent with the organizing principle — context lives at the pack/unpack boundary — and
it corrects where the line was drawn, not the principle.

Once pack reads `card.owner`, a stacked card whose base has a null owner would serialize as
`TH(JH-p2,JC)` — no host suffix — which the reader then classifies as *legacy* and reconstructs by
parity. At two players parity yields the right answer, so it passes silently; at three it is
silently wrong.

**`packGamestate` must throw** when a stacked card in a per-player column, or a card in `twos`,
lacks a required owner: the base's, or any stealer's but the top one's. Legacy is a read-only
format; nothing may ever write it. The check lives in pack rather than the serializer because it
depends on the slot. **Snapshot slots are exempt**: they are informational, and a legacy snapshot
unpacks with null owners. Without the exemption, a game paused mid-countering on a Nine aimed at a
stacked point card would hold a legacy `oneOffTarget` such as `TH(JH-p0)`, and the next counter move
would throw when it re-packed it.

**Hand-built states are filled in before the check.** Two paths save raw states that no unpack has
touched: `load-fixture-gamestate.js:83-84`, behind the `loadGameFixture` command used by 28 e2e
specs, and `game-state.spec.js`, which saves states built from `Card.*` constants (lines 19, 54,
88). Their cards carry no `owner`, so the field check would reject even a plain point card. Review
caught this. Both go through `saveGamestate`, so it fills owners from position before validating,
with the same helper unpack uses: from the column for unstacked cards, and by parity
reconstruction for a two-player stack without owners. Existing fixtures, including jacked point
cards, keep working unchanged. A three-player fixture must supply its stealers' owners explicitly,
since parity cannot recover them, and the check throws if they are missing. For states produced by
moves, which arrive with owners already filled in, it is a no-op.

#### Changes

Each change is tagged with the half it ships in.

- **(write)** `api/helpers/game-states/convert-card-to-str.js` — write a base suffix whenever the
  base's `owner` is set, and a suffix on every attachment but the last; drop the `playedBy`
  parameter (the serializer becomes context-free); `validateCardId` must accept the suffix and the
  joker ids.
- **(read)** `api/helpers/game-states/convert-str-to-card.js` — **both edits are driven by the new format;
  the legacy path through this file is behaviourally unchanged.** `mainCardId` at line 113 strips
  parens and will now retain `-pN`, which `convertIdToCard` rejects (it requires exactly 2
  characters) — split the suffix off. Retain `content[1]` on attachments at line 128 instead of
  discarding it. Legacy strings yield a bare `TH` at line 113 and carry misaligned attachment
  suffixes that must continue to be ignored, so neither edit touches them. The parser stays
  **context-free**, mirroring `convertCardToStr` — it never receives a column. Extend the rank and
  suit maps so `XR`/`XB` parse (rank 14; suits outside 0–3), even though no game contains them yet.
  An attachment suffix is optional: accept one on the top attachment too, and leave the owner null
  when it is absent. Classify the string before reading any attachment suffix: for a legacy string
  (stacked, no host suffix), skip them entirely, without validating them.
- **(read)** `api/helpers/game-states/unpack-gamestate.js` — owns all column-dependent hydration,
  using the pNum already in scope from the name list at lines 30-35. Per card in `pXHand`,
  `pXPoints` and `pXFaceCards`: if `owner` is set (new format) leave it; if absent and the card has
  attachments, apply the legacy parity reconstruction; if absent and unstacked, set `owner = X`.
  For a new-format stack, set the top stealer's owner to `X`, and if a suffix was present, check it
  equals `X`. For `twos` without suffixes, reconstruct owners by alternation from the caster.
  Snapshot slots are left as parsed. Put this owner-filling in one shared helper.
- **(read)** `api/helpers/game-states/save-gamestate.js` — call the same helper before
  `validateGamestate`, so hand-built states from the fixture loader and the unit specs are filled
  in before the check. Reconstruct ownerless stacks by parity only for two-player states.
- **(write)** `api/helpers/game-states/pack-gamestate.js` — the points-specific branch at lines 61-69
  **stays**, but its job changes: instead of passing the column into the serializer to compute
  parity, it removes `owner` from every unstacked card outside `twos` and passes stacked cards and
  `twos` through. It also throws per above, for per-player columns and `twos` only.
- **(read)** `seven-points`, `seven-face-card` and `seven-jack` execute helpers (and `sevenJoker`
  when jokers land) — set `owner` on the card played from the deck. Harmless under the legacy
  writer, which ignores it.
- **(read)** `api/helpers/game-states/validate-gamestate.js` — assert the invariant from
  [Lifecycle](#lifecycle) for every card on the field.
- **(write)** `utils/rulesVersion.js` — bump `CURRENT_RULES_VERSION` to `6.0.0` and add a `VERSION HISTORY`
  entry recording a storage-encoding change with no change to legal play. Major, per the rationale
  in [Reading legacy rows](#reading-legacy-rows).
- **(read)** `api/helpers/game-states/moves/one-off/validate.js:88-90` and `is-top-jack.js`'s
  `extendedDescription` — both justify the top-jack restriction *by the parity representation*,
  which this item removes. Reword to state it as a rule, or a later contributor will read the
  check as dead code and delete it. The restriction itself is kept -- see the
  settled-decisions table.
- **(read)** `api/models/GameStateRow.js:14-16`, `docs/game-state-api.md:145` — correct the format
  documentation (currently inverted) and state the grammar formally in one place.
- **(read)** `docs/game-state-api.md:117` — the `p0Hand: ['8D(JS-p0,...)']` example shows a stacked card in
  a *hand*, which cannot occur. Remove.

#### Delivery: 1a-read, then 1a-write

**The rollback hazard.** The current reader strips the parentheses, so `TH-p0(...)` becomes
`TH-p0`, which fails the two-character check at `convert-str-to-card.js:42` and throws; a suffixed
Two in `twos` fails the same way. Because merges deploy immediately, reverting a combined 1a after
any new-format row was written would break every game holding a stack or a pending counter.
Review raised this. Splitting the change makes every step reversible:

- **1a-read** teaches the reader the whole new grammar — suffixed bases, face-card stacks, joker
  ids, suffixed Twos, top stealers with or without a suffix — fills in `owner` for hands and the
  field, sets it in the Seven moves, and adds the invariant. The writer is untouched and keeps emitting legacy strings. Reverting it is safe: no
  new-format row exists yet.
- **1a-write** switches the writer: the serializer reads `owner`, pack chooses suffixes by column,
  the guard throws, and `rulesVersion` goes to 6.0.0. Reverting it is safe: 1a-read stays deployed
  and still parses whatever 1a-write wrote.

1a-write can land any time after 1a-read, and must land before Phase 2 opens a third seat — until
then the legacy writer's parity output is exact. The archive sweep and the merge checklist belong
to 1a-write, since that is when the encoding changes.

#### Acceptance criteria

- Full existing unit + e2e suite passes unchanged, after each half.
- **(read)** Existing hand-built states save unchanged — the e2e fixture loader's and
  `game-state.spec.js`'s, including jacked point cards — while a three-player fixture with an
  ownerless stealer is rejected.
- **(read)** 1a-read parses every new-format shape — a stacked point card, a stacked face card,
  joker ids, suffixed Twos, a top stealer with or without a suffix — though nothing writes them yet.
  This is what makes reverting 1a-write safe.
- **(read)** A hand card unpacks with `owner` equal to its column, and a card played from the hand
  reaches the field with that owner, so an ordinary points move passes the invariant.
- **(read)** A stored legacy row hydrates to the same object a newly written row would, for all of
  n = 1, 2, 3 attachments, both columns.
- **(read)** Replay of a pre-change game renders identically.
- **(read)** Replaying a legacy row whose `targetCard` is `TH(JH-undefined,JC-p0)` succeeds: legacy
  attachment suffixes are ignored, never validated.
- **(write)** Round-trip: unstacked point card → `"TH"` → unpacks with `owner` = column.
- **(write)** Round-trip: `TH-p0(JH-p2,JC)` in `p1Points` and `KH-p0(XR)` in `p1FaceCards` →
  identical objects both directions.
- **(write)** An unstacked Two in `p0Points` serializes as `2H`; a Two in `twos` as `2H-p0`. Cards in
  hands, the deck and the scrap serialize with no suffix, even when they carry an owner in memory.
- **(write)** Pack throws on a stacked card in a per-player column whose base, or a stealer below the
  top, lacks an owner — and does not throw when re-packing a legacy snapshot in `oneOffTarget`.
- **(write)** **Migration continuity:** a game whose latest stored row is legacy format and contains a jacked
  point card accepts a further move — unpack(legacy) → execute → pack succeeds and writes the new
  format. See the deploy note below: a sweep is planned to make this path rare in production, but
  it cannot make it impossible, so the path is still covered by test.


#### Deploy note: archiving in-progress games

The plan is to archive in-progress games at deploy so that no single game holds rows in both
formats. This is worth doing — it means `unpack(legacy) → execute → pack` effectively never runs
in production, downgrading a hydration gap from "breaks live games" to "mis-renders an old
replay". It does **not** change the code, for two reasons:

- **Replay is forever.** Archived and finished games are still unpacked to be re-rendered, so the
  legacy branch is permanent regardless. The codebase already carries version-aware read paths for
  exactly this: `RESOLVING_FOUR` is retained for stored games, and `get-log.js:124` branches on
  `parseInt(game.rulesVersion, 10) === 3` to render old logs correctly.
- **The sweep races the deploy.** It cannot be atomic with the release; a game created and played
  in the gap lands legacy rows in a `STARTED` game. Unless the site is taken down for the window,
  the sweep is best-effort, so hydration must work anyway.

**Decided:** the sweep covers **all** in-progress games including ranked ones, and runs at a time
of minimal-to-zero usage.

**Timing: this is a step on 1a-write's merge, not separate infrastructure.** Merges deploy
automatically and immediately, so there is no window to orchestrate. The procedure is:

1. Run the sweep at a time of minimal-to-zero usage.
2. Merge 1a-write promptly afterwards.

Games created between the two will straddle encodings under one creation-time `rulesVersion`.
Accept them: decoding is structural and per-row, so they render correctly; only their analysis
bucket is imprecise, and structural detection recovers the true encoding if ever needed.

Notes on performing it:

1. It cannot use `DELETE /api/game/:gameId`. `archive.js:26-34` requires the caller to be a player
   in the game and to pass `canArchiveGame`, which demands dormancy past `RECENT_ACTIVITY_MINUTES`.
   The sweep is a migration script setting `status: ARCHIVED` directly, bypassing those guards.
2. Including ranked games overrides a deliberate guard — `can-archive-game.js` declines ranked
   games in the running season week because "those still have a bearing on this week's match". The
   actual consequence is narrow: an archived game has `winner: null`, so it contributes to neither
   player's tally and the match is simply left open at its current score. No standings corruption.
   The only cost is that a match underway at sweep time is not banked that week.
3. **No `Match` cleanup is required.** `findOrCreateCurrentMatch` resolves matches by player pair
   and week alone, ignoring `winner`/`endTime`, and `add-game-to-match.js:45-49` only forces a game
   unranked when its match already has `endTime || winner`. So a left-open match is resumed if the
   same pair plays ranked again that week, and a fresh one is created at week rollover. The sweep
   archives games and stops.

#### Merge checklist (1a-write)

Deploys are automatic and immediate on merge, so these are steps on 1a-write's PR rather than a
separate task. 1a-read needs none of them.

1. Run the archive sweep (see the deploy note) at minimal-to-zero usage.
2. Merge promptly afterwards.
3. Choose the package version label on its own merits. It is unrelated to the
   `CURRENT_RULES_VERSION` bump to 6.0.0 in this PR, which is the *rule-set* version. Two different
   version concepts; do not let one be inferred from the other in review.

**Depends on:** 1a-read on nothing — ship it first. 1a-write on 1a-read.

---

### 1b. Rewrite `six` / `nine` / `two` onto `controllerOf`

**Problem.** Two helpers encode two-player parity as if it were the rule.

`resolve/six.js:29-30`:

```js
if (jackCount % 2 === 1) {
  opponent.points.push(point);  // Move point card to opponent if odd number of jacks
```

"Return the stolen card to its original owner" is the rule; `jackCount % 2 === 1` is a two-player
*encoding* of it. Note also that `six.js:37-38` applies the transform pairwise
(`scrapRoyalsAndSwapStolenPoints(p0, p1)` then `(p1, p0)`), which does not generalize.

`resolve/nine.js:56-58`, the jack-target branch:

```js
const jack = targetCard.attachments.pop();
// Card the jack was stealing goes back to other player
player.points.push(
```

Hands the card to the nine's **caster**. Correct at two players by parity. At three: p0 owns TH,
p2 jacks it, p1 jacks it, p0 nines the top jack — the card should revert to **p2**, not p0.
`resolve/two.js:29-65`, the Two's jack-target branch, has the same shape: it removes the jack and
pushes the point card to the caster.

**Change.**

- **Six: drop `scrapRoyalsAndSwapStolenPoints` entirely.** With `owner` stored, the Six is: scrap
  every stealer and every face card, then put each remaining point card in
  `players[card.owner].points`. No swap, no pairing, nothing to name. Review pointed out that an
  unstolen card should end up with its owner without any extra work, and with `owner` it does.
  This also covers joker-stolen Royals: they are Royals, so they are scrapped.
- **Nine and Two:** after removing the top stealer, the base moves to `controllerOf(base)` — the
  next stealer down, or its owner — instead of to the caster.

**Acceptance criteria:** existing suite passes (no-regression gate); object-level unit tests over
a **synthetic three-player** state prove the six returns a stolen card to its original owner, and
that the nine and the two revert control to the next stealer down.

> The three-player state is required, not a nicety. At two players parity and explicit ownership
> agree in *every* configuration — TH owned by p0 and jacked p1 -> p0 -> p1 gives `jackCount = 3`,
> odd, so parity returns it to "the other player" = p0, which is also what `owner` says. A
> two-player test therefore **cannot distinguish the fix from the bug**. Three distinct owners are
> the minimum that separates them. See [Verification strategy](#verification-strategy).

**Depends on:** 1a-read, and **1e** — `players[]` is what gives a synthetic third player a natural
shape. Without it the tests need an ad-hoc `p2` key and template-literal indexing.

---

### 1c. Store the one-off's target player on the gamestate

**Problem.** Today the player who resolves a one-off is *necessarily* the caster's opponent, and
the effect helpers exploit that inversion to find their victim. `resolve/four.js:27-29` states it
outright:

```js
// The player resolving the one-off is the opposite of the one who played it, so `playedBy`
// identifies the player whose hand is discarded -- not the four's caster.
const victim = playedBy ? result.p1 : result.p0;
```

Same inversion in `resolve/nine.js:24-25` and `resolve/two.js:25-26`;
`create-socket-events.js:63` flips `playedBy = (playedBy + 1) % 2` on RESOLVE for the log.

Under clockwise counter priority this is wrong: p0 casts a Four, p1 declines, p2 declines and
thereby resolves → `playedBy` is 2, but the victim is whoever p0 targeted. **The resolver's
identity no longer determines the effect's victim.** Invisible to the two-player suite, because
the inversion stays accidentally correct there.

**The caster needs no column.** A one-off can only be cast on your turn
(`one-off/validate.js:46`, `seven-one-off/validate.js:44`), and `turn` does not advance during the
countering phase — neither `one-off/execute.js` nor `counter/execute.js` touches it, and only
`resolve/execute.js` increments it once the one-off fully resolves. Counters live in `twos`, not
`oneOff`, so the pending one-off is always the one the active player cast. Therefore:

```
casterPNum === whoseTurn(state)
```

at any player count, in O(1), with no column and no walk back through prior states. Use
`whoseTurn` (1e) rather than storing a denormalized copy that could drift from `turn`.

> Caveat for a future 2v2 variant: its rule 5 allows playing a Nine **out of turn** in response to
> a Royal. That would break this invariant. It does not apply to cutthroat, where no move is legal
> out of turn except countering, which does not set `oneOff`.

**Change.** Carry a single new nullable column, `oneOffTargetPNum`, set when the one-off is cast in
`one-off/execute.js` and `seven-one-off/execute.js` — with one opponent that is
`defaultOpponentPNum(state, playedBy)` (1e) until 3b lets the caster choose.
It must be cleared wherever `resolve/execute.js` already clears `oneOffTarget`/`oneOffTargetType`,
and when `discard-four` completes a Four.
Every resolve helper then reads it, and derives the caster from `turn`, instead of inverting
`playedBy` — replacing 1e's `defaultOpponentPNum` calls in `resolve/{two,four,nine}.js` and
`discard-four`; likewise the log flip at `create-socket-events.js:63`, which takes the caster from
the turn of the row before the resolve, since the resolve has usually advanced the turn already.
`reveal-four/validate.js` checks the revealer against it too: it only rejected the caster, so at
three players any other player could have revealed.

**Only the Two, Four and Nine set it.** They act on one other player: the Two and Nine on a card on
that player's board, the Four on their hand. The other one-offs hit every board (Ace, Six) or only
the caster's (Three, Five, Seven), so they have no target player, and storing the default opponent
for them would record a target that means nothing. `oneOffTargetPNum` is therefore null for them,
and `validateGamestate` checks that it is set exactly while a Two, Four or Nine is pending, and
never names the caster.

**Why the target does need storing, unlike the caster.** A Four's target is a *player*, not a
card: `oneOffTarget` is null for it, so nothing else records the victim. For the Two and Nine the
card is in `oneOffTarget` and its owner is findable by searching every board, but
`find-target-card.js` takes a specific player, and `oneOffTarget`/`oneOffTargetType` are already
denormalized onto each countering row for the same reason. This completes that set rather than
introducing a new pattern.

**Legacy rows need a read rule.** 1c deploys separately from 1a-write's sweep, so a game paused
mid-countering, or awaiting a Four's reveal or discard (`oneOff` stays set through both phases),
will hold a row with `oneOff` set and `oneOffTargetPNum` null. When that one-off is a Two, Four or
Nine, unpack fills it with the two-player answer, the non-caster `(whoseTurn(state) + 1) % 2` — exact, because every legacy row is
two-player. Review caught this. See also the standing rule in
[Pending items](#standing-rule-every-new-gamestate-column-declares-a-legacy-read-rule).

No request-body change is needed — this item is fully implementable at two players with no API
surface. Letting the caster *choose* among several opponents is deliberately **not** part of this
item; see Phase 3.

**Also in scope: the counter-phase Queen check.** `counter/validate.js:61-65` resolves the
protecting player as `playedBy ? p0 : p1`. Queens block counters, and the relevant Queen belongs to
whoever played **the top of the stack** -- which at two players is always "the opponent" only
because counters strictly alternate. Under clockwise priority it is not: p0 casts, p1 declines, p2
counters, and when p0 counters back the check consults p1 rather than p2. Resolve it with one
function, `stackTopOwner(state)`: *the owner of the last Two in `twos`, or the caster
(`whoseTurn(state)`) when `twos` is empty*. It replaces 1e's `defaultOpponentPNum` call there.
Phase 3's counter priority uses the same function.
The first half depends on 1a-read attributing owners to the `twos` stack.

Note this check is blanket (any queen blocks) rather than graded like `one-off/validate.js`,
because the thing being countered is never itself a Queen, so the "may only target the queen
herself" exemption cannot apply. Keep it blanket.

**Acceptance criteria:** existing suite passes; no resolve helper references `playedBy` to
identify a victim or a caster; `oneOffTargetPNum` is populated on every state where the pending
one-off is a Two, Four or Nine, and null otherwise; the counter Queen check resolves its player from
`stackTopOwner` rather than from `playedBy`; a test resumes a paused legacy one-off — in the
countering phase and in the Four's reveal phase — after 1c deploys, and resolves it against the
right victim.

**Depends on:** **1a-read**, for the `twos` ownership the counter-Queen check needs. The
`oneOffTargetPNum` half is independent and could land first if the two are split further.
Benefits from 1e for clean player indexing, three-player tests and `whoseTurn(state)` for the
caster.

**Explicitly out of scope:** `targetPNum` on move request bodies. At two players it is a parameter
with no observable effect, so it reduces no Phase 3 risk. Keeping it out also keeps this schema
migration out of the same PR as an API-contract change, so either can be reverted alone. Its
contract is now settled (targets are chosen at cast time, and must be an opponent -- see the
settled-decisions table); only the plumbing is deferred.

---

### 1d. Extract variant-parameterized config

Move the following out of hard-coded constants into the variant object:

- **Win thresholds.** Currently duplicated in three places:
  `check-game-state-for-win.js:27-44`, `GameView.vue:880-893`, `ScoreGoalToolTip.vue:72`.
- **Hand limit.** `utils/GameConstants.json` is a single global.
- **Empty-deck reveal.** The `revealHandsOnEmptyDeck` flag, true at two players and false for
  cutthroat. It is implemented in **two independent places**, and both must read it. 1e added the
  flag to the standard rule set and gated the first, `update-revealed-cards.js`, which adds every
  hand to `revealedCards`. 1f gated the second, in `create-socket-events.js`, where
  `hideOpponentHand` unhid every hand whenever `deckIsEmpty` — a live path that ignores
  `revealedCards` entirely; 1f was already rewriting that function. Leaving it ungated would still leak every hand at three players. The client has no implementation of
  its own; it only renders the server's `isHidden` placeholders.

**The stalemate threshold is deliberately not extracted.** It is three passes in both variants
(review pointed out that nothing changes). The values coincide for different reasons — two-player's
rule is three consecutive passes, cutthroat's is one full round of three — so leave
`numPasses >= 3` at `check-game-state-for-win.js:56` and the three-row window at
`count-passes.js:24-34` as they are. Add a comment saying why 3 holds for both, and warning
against rewriting it as `numPasses >= playerCount`, which would drop two-player stalemates to two
passes. Extract it only when a variant actually differs, such as a future 2v2.

**Makes the rule-set argument required.** Every helper's `ruleSet` input becomes `required: true`,
and helpers read rule values straight off the rule set rather than through checking accessors. See
[Composing orthogonal variants](#composing-orthogonal-variants) for why. Every caller, including the
specs, passes the rule set explicitly.

**Acceptance criteria:** no literal win thresholds (`21`/`14`/`10`/`5`) remain in server or client
code; `HAND_LIMIT` is read from the resolved rule set rather than imported from
`GameConstants.json`; both empty-deck reveal sites read `revealHandsOnEmptyDeck`; `GameView.vue`
and `ScoreGoalToolTip.vue` derive their table from the same
source as `check-game-state-for-win.js`; every helper that takes the rule set requires it; existing
specs pass, changed only to pass the rule set.

**Depends on:** 1e for the server side, since the move helpers read these values from the rule set
1e threads through to them; the client-side win table is independent. Note this spans server *and*
client, since the win table is duplicated in both — worth calling out in the issue so it is not
scoped as backend-only.

---

### 1e. Move `GameState` to a `players[]` array

`p0`/`p1` appears 375 times across `api/`, almost all in-memory rather than at the DB layer —
overwhelmingly the pattern `const opponent = playedBy ? currentState.p0 : currentState.p1`.
Replace with `players[]` plus an `opponentsOf(state, pNum)` helper. Replace the ~22 `turn % 2`
sites with `whoseTurn(state)` from `utils/variants`, which `get-active-player-p-num.js`
(the existing seam) also uses. Its RESOLVING_FOUR and CONSIDERING_STALEMATE branches keep
two-player alternation: the four's victim comes from `oneOffTargetPNum` in 1c, and stalemate
requests are disallowed in cutthroat.

Column names stay `p0*`/`p1*`/`p2*`; only the in-memory shape changes. The client store already
holds `players: Player[]` (`src/stores/game.js:100`), though `opponent` is
`players[(myPNum + 1) % 2]` and is consumed widely.

**Includes `update-revealed-cards.js`**, which the original sweep pattern missed (see the
appendix). It destructures `{ p0, p1 }` and cross-references by name: p0's glasses reveal p1's hand
and vice versa, `publicIds` reads `[ previousState.p0, previousState.p1 ]`, and the empty-deck branch
reveals both hands. Rewrite it to iterate players, and implement glasses as private, following the
five rebuild steps in [Private glasses](#private-glasses): `seenCards` on each player, promotion
into `revealedCards`, pruning. `validatePlayerData` defaults `seenCards` to `[]`, pack throws on a
non-empty one until 2a adds the columns, and `create-socket-events.js` strips it from payloads.
The empty-deck branch is different: it must be **gated** on `revealHandsOnEmptyDeck`, not merely
iterated, since cutthroat does not reveal on an empty deck. 1e introduces that flag on the standard
rule set for this one site; 1f gates the second site in `create-socket-events.js`.

**Threads the rule set to the move helpers.** Turn order reads the player count from the state, so
`whoseTurn` needs no rule set. But the move helpers will read rule values — the hand limit and win
table from 1d onward — so every validate and execute gains the rule-set argument described in
[Composing orthogonal variants](#composing-orthogonal-variants), and `move.js` and the AI pass it.
Doing it here costs almost nothing, since 1e already edits every one of those helpers. 1e threads
the argument only: no move helper reads a rule value yet, and they keep reading `HAND_LIMIT` from
`GameConstants.json` until 1d moves it onto the rule set.

**A named stand-in for "the opponent".** Most helpers need *the* opponent, which at three players
means the player the move targets — information that does not exist until 1c
(`oneOffTargetPNum`) and 3b (`targetPNum`). Until then those sites call one function:

```js
// The sole opponent at two players; at three, the next player clockwise
const defaultOpponentPNum = (state, pNum) => (pNum + 1) % state.players.length;
```

It is used **only** at the sweep's C1, C2 and C3 sites; a lookup of a *known* pNum becomes
`players[pNum]`. Being predictable, it lets 1b's and 1c's tests drive real move helpers through
three-player sequences: p2 jacking hits p0, and p1 jacking hits p2. 1c replaces the calls at the
resolve and counter sites and uses it once more at cast time; 3b replaces the rest, and deletes it.
Grepping `defaultOpponentPNum` is the to-do list for both items.

**Converts `validateGamestate` to `players[]`.** It rebuilds the state from a fixed field list that
names `p0` and `p1` explicitly (`validatePlayerData(gameState.p0)`, `...p1`), so as written it would
drop `players[]` and, later, a third seat on every load and save.

**Acceptance criteria:** `GameState` exposes `players[]`; the ~25 `playedBy ? p1 : p0` lookup sites
(sweep category "benign") become `players[playedBy]`; no helper derives a player *identity* from
alternation except those explicitly deferred to Phase 3; stored column names are unchanged;
existing suite passes; **a synthetic three-entry `players` array can be passed to any move helper
without error** — this is what unblocks the 1b and 1c correctness tests; `update-revealed-cards.js`
iterates players; `validateGamestate` keeps every player; every move helper takes the rule set as
an optional argument, defaulting to two-player rules, with rule values read only through accessors
in `utils/variants` that throw on a player-count mismatch (1d later made the argument required and
removed the accessors); `whoseTurn` reads the player count
from the state; `move.js` and the AI's callers pass the rule set, resolved from the game; every
opponent derived by alternation goes through `defaultOpponentPNum`. Glasses, tested over synthetic
three-player states: the holder sees both other hands and the third player sees neither; cards
drawn under glasses become seen; a former holder keeps what they had seen; seen cards are pruned
once they leave the hand; at two players `seenCards` stays empty and `revealedCards` is unchanged;
no payload carries `seenCards`.

**Depends on:** nothing. **Ship early** — alongside 1a rather than after it. It is a pure
two-player-safe refactor, and it is the enabler for proving 1b and 1c at all.

---

### 1f. Generalize socket fan-out to N rooms

`publish-game-state.js` hard-codes three rooms and `create-socket-events.js` returns exactly
`{ p0State, p1State, spectatorState }`. Generalize to N+1. `join.js:51-62` hard-codes the p0→p1
seat ladder.

`broadcast-game-event.js:27-29` hard-codes the same three rooms for its pass-through events, so a
p2 room would silently miss them; it is in scope here too. Its callers hold a `gameId` and at most
the Game record (`ready.js` runs before any gamestate exists, and `spectate/leave.js` never loads
the game), so it sends to every seat room up to `MAX_PLAYER_COUNT` from `utils/variants`. A seat
room nobody has joined receives nothing.

**Showing private glasses.** Persistent reveals are computed in `update-revealed-cards.js` (1e);
this item shows them, per [Private glasses](#private-glasses). Marking revealed cards moves out of
the shared pre-pass (lines 25-36) into each player's view, so a card is face up for a viewer if it
is in `revealedCards` or in that viewer's `seenCards`, and cards in your own hand that others have
seen carry `knownBy`. `hideOpponentHand` (`create-socket-events.js:96-107`) unhides hands for a
glasses holder in their own payload; that is the live half of the private rule and stays.
Its `deckIsEmpty`
branch (lines 98-102) is **not** redundant and must not be left: it is a second, independent
implementation of the empty-deck reveal and must read `revealHandsOnEmptyDeck`, or it unhides
every hand at three players even after `update-revealed-cards.js` is gated. 1f gates it, rather
than 1d, since it rewrites that function anyway.

**Acceptance criteria:** `createSocketEvents` returns one state per player plus a spectator state,
derived from player count rather than a fixed `{ p0State, p1State, spectatorState }`;
`publishGameState` and `broadcastGameEvent` broadcast to N+1 rooms; each perspective shows the
cards in its own `seenCards` and no other player's; `join.js` assigns seats by
iteration rather than the
p0 -> p1 ladder; `tests/unit/specs/sails/game-perspectives.spec.js`, which asserts room membership
and per-perspective visibility, passes unchanged. That spec is the natural regression gate here.

**Depends on:** nothing hard; cleaner after 1e.

---

## Phases 2–4 — outline

### Phase 2 — schema and lobby

#### 2a. Schema and lobby for N seats

`Game.playerCount` / `ruleVariants` / `p2` / `p2Ready` /
`p2Rematch`; `GameStateRow.p2*` nullable, `playedBy` and `oneOffTargetPNum` relaxed to
`[0, 1, 2]`. Both migrations additive.

**Lobby.** Create accepts `playerCount` (2 or 3). The seats come from `Game.playerCount` through
one `seatsOf(game)` helper in `utils/variants`, which 2b's `seatOf` builds on. Join, `isGameFull`
(currently `game.p0 && game.p1`), ready-up, leaving the lobby and `lock-game.js:46-47` (populate)
all go through it; `lock-game` is here rather than in 2c because join reads the populated p2.
A three-player game fills and readies, but **does not start**: dealing is 3a's, so ready refuses to
start it with a 4xx, and `resolveRuleSet` throws for a player count no rule set seats yet. That
lets create accept a three-player game before Phase 4 without anything playing it under standard
rules. Both stops lasted until 3a, which defined cutthroat's rule set and dealing and removed them.

**Ranked is rejected here, not in 2c.** This item makes a ranked three-player game expressible, so
it forbids it in the same change (see [the recurring pattern](#a-recurring-pattern-worth-carrying-into-the-issues)).
`add-game-to-match.js` builds a Match from p0 and p1 and counts any other winner as player2, so a
ranked three-player game would corrupt season scoring. Create and `set-is-ranked` reject
`isRanked` on a game with more than two seats, enforced server-side rather than by hiding the
toggle. Rematch copies `isRanked` from a game that already passed the check, so needs nothing.

**Storage.** Two-player rows store **every** `p2*` column as null, not `[]`, and unpack reads the
seat count from whether `p2Hand` is null. `[]` would mean a third seat with an empty hand, which a
three-player game can have, and a `DEFAULT '[]'` would make every existing row look like one. Also
adds the `p0SeenCards` / `p1SeenCards` / `p2SeenCards` columns for
[private glasses](#private-glasses) (`jsonb`; p0's and p1's default `[]`, p2's has no default),
threads them through unpack and pack, and removes pack's guard against a non-empty `seenCards`. Deploy runs
the `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` for each before merge.

**Acceptance:** a save-and-reload of a three-player state keeps every player's `seenCards`; a legacy
two-player row reads as two players with empty `seenCards`; three users join a three-player game in
seat order and a fourth is refused; all three ready and the start is refused; p2 can leave the
lobby; creating a ranked three-player game, and setting ranked on one, are rejected, while
two-player ranked is unchanged.

#### 2b. Seat lookup, and the fail-open seat checks

**Security-relevant.** Many controllers and helpers list the seats as `p0, p1`
(sweep category C8). Most fail **closed** when a third seat appears: `move.js:36-44` throws
"You are not a player in this game!" for an unlisted p2. Two fail **open**, into the most
privileged view in the system:

- `get-game.js:22-26` defaults `userRelationship` to `'spectator'` and only matches p0 and p1. A
  seated p2 loading or refreshing their own live game would join `game_<id>_spectator`, and the
  spectator payload is full visibility (`create-socket-events.js:190`) — every hand **and the deck
  order**. That is the ordinary page-load path, not a crafted request.
- `spectate/join.js:26` forbids spectating your own live game by checking `[ p0?.id, p1?.id ]`, so
  p2 could explicitly spectate their own game with the same result.

Resolve both with one `seatOf(game, userId) -> pNum | null` helper iterating the game's seats, used
everywhere a session user is mapped to a seat, and by treating a seated player landing in the
spectator room of a STARTED game as an error rather than a fallback. **Acceptance:** in a
three-player live game, each seated player's game load joins their own perspective room, and
`spectate/join` rejects all three.

#### 2c. The remaining seat lists

`archive.js:26-28` checks membership against `[p0, p1]` only — p2 must be added, or the third
player cannot dismiss their own abandoned game.

The fail-closed sites still need p2: `find-open-games.js:19-35` (lobby list), `get-history.js:15-47`
(p2's games would be absent from their own history), `StatsController.js:13-14` (unique-player
counts), `set-is-ranked.js:8` (membership; rejecting ranked on three-player games shipped in 2a),
and `load-fixture-gamestate.js`, which must accept p2 fields before any three-player e2e test can be
staged. `ready.js`, `leave-lobby.js` and `lock-game.js` moved to 2a with the rest of the lobby.

#### 2d. Rematch under seat rotation

**In the first release (decided).** 2d was first planned for after it, with 4b hiding rematch from
three-player games in the meantime. 4b is dropped and 2d ships instead: a three-player game needs a
working game-over dialog either way, and the two-player one it falls back to is broken at three
seats. `rematch.js` refused p2 with a 403, and once p0 and p1 accepted it created a two-player game
without p2, since it never copied `playerCount`. 2d takes over 4b's client scope, generalizing the
game-over dialog rather than stripping it down.

**Delivered as two PRs:** the server, then the client. Every existing two-player rematch test passes
unchanged in both.

##### Server

`rematch.js` generalizes rather than forks, but has three
reconciliation sites plus one hazard:

1. **Agreement gate** (line 36) — `p0Rematch && p1Rematch` becomes **unanimous** across all N
   players (decided). Players are found through 2b's `seatOf`, so p2 records their own answer.
2. **Series score** (lines 58-67) — currently normalizes back to the first game's seating to keep
   the tally stable across the swap. Tally by **user id** rather than by seat and the
   reconciliation disappears; order the display by first-game seating.
3. **Series name** (line 67) — decided: the players in first-game seating order, then each
   player's wins in that same order, then stalemates, e.g. `A VS B VS C 0-2-1-1`. Today's
   `${p0.username} VS ${p1.username} ${w}-${l}-${s}` is already first-game seating (lines 58-60)
   with stalemates last, so this generalizes it: names joined with the existing `' VS '`, wins
   joined with `-`, stalemates appended. Two-player names come out byte-identical. Build the order
   from the first game's seats, not the current game's: seat rotation reorders `players` every
   rematch, so `players.map(...)` on the current game would reshuffle names from game to game.
4. **Hazard: room remap** (lines 96-97) — `addRoomMembersToRooms` must rotate in the *same*
   direction as the seat assignment. At two players it is a swap and self-evidently correct; a
   3-cycle has a plausible wrong direction, and reversing it places players in another player's
   perspective room. That is an information leak, not a glitch. Cover it with an explicit test:
   after a rematch, every user's socket room matches their new seat.

**Built.** The new game copies `playerCount` and `ruleVariants` and readies every seat. One
`newSeatOf(oldSeat)` drives both the room remap and which seat's perspective each old room is sent,
so the two can't disagree. `get-rematch-games.js` and `get-match-games.js` carry p2 in their game
summaries, and the socket payload carries `p2Rematch`. Covered by
`tests/unit/specs/sails/rematch.spec.js`, which fails if the rotation is reversed.

##### Client

Takes over 4b's scope. The two-player dialog and its `data-cy` contract stay as they are.

- **Store.** `p2Rematch` joins `p0Rematch`/`p1Rematch`, and setting, updating and clearing them loop
  over the seats. `rematchOf(pNum)` reads one seat; `iWantRematch` reads `myPNum`'s;
  `someoneDeclinedRematch` is any seat declining and `everyoneWantsRematch` every seat accepting.
  `opponentWantsRematch`/`opponentDeclinedRematch` leave the store: the dialog reads each seat
  through `rematchOf`, and `otherPlayerDeclinedRematch` (any seat but yours declining) replaces the
  latter. `inGameEvents.js` sets and clears every seat's flag on `newGameForRematch` through
  `setEveryRematch`, and a spectator's Continue waits on `everyoneWantsRematch`.
- **The dialog's players.** `playerData.js`'s `WhichPlayer` enum gives way to
  `useGameOverPlayers()`: `seriesPlayers` in the first game's seating, and `dialogPlayers` left to
  right (you, then your opponents clockwise; a spectator sees the series order). At two players
  this is the same left and right as before.
- **Rematch indicators.** One `PlayerReadyIndicator` per player. Two-player keeps
  `my-`/`opponent-rematch-indicator`; three-player ones are `p<pNum>-rematch-indicator`.
- **Score counter (decided).** W–L–D can't say which opponent won at three players, so a
  three-player series shows each player's wins, in first-game seating order, then draws, the same
  order as the series name: "You" and each opponent's username for a player, P1–P3 for a spectator
  (`match-score-counter-player-<index>`). Two-player keeps W–L–D (P1–P2–D when spectating).
- **Headings and banner.** The spectator heading picks `p<n>Wins` from the winner's first-game
  seat, so it gains one key, `p3Wins`, in all five locales; two-player headings are unchanged. At
  three seats a player's banner reuses the spectator's existing "Player left" and "Waiting for
  Players" text instead of "Opponent left" and "Waiting for Opponent".
- **Match-over is two-player only.** Three-player games can't be ranked (2a), so match-over,
  `MatchWonOrLostIndicator` and `wonMatch` never show at three seats and stay as they are.
- **`MatchGameSelector.resolvePNum`** finds the viewed player in p2's seat too, and since 4h widened
  the `pNum` checks the spectator's board shows them there (see [4h](#4h-spectate-from-any-seat)).

**Acceptance criteria:** three players accept and all move to a game with the seats rotated by one,
each seeing only their own hand; two accepting does not start it; any player declining shows the
others that a player left; a spectator follows the rematch; the three-player score counter shows
each player's wins in first-game order, then draws; two-player rematch is unchanged.

**Built.** Covered by `tests/e2e/specs/in-game/three-player/rematch.spec.js` and the rematch cases
in `tests/unit/specs/game-store-seats.spec.js`.

### Phase 3 — three-player rules

Turn order (`turn % playerCount`; dealer rotation is handled by
seat rotation on rematch); counter priority; cross-board targeting; board wipes
across three fields; win table; hand limit 7; jokers; concede and stalemate-request disabled via
the rule set's `disallowedMoveTypes`. The stalemate threshold needs no change (see 1d).

#### 3a. Cutthroat rule set, dealing and win detection

Define cutthroat's rule set and its resolver, as described in
[Composing orthogonal variants](#composing-orthogonal-variants): three players, a hand limit of 7,
the 14/9/5/0 win table, a 5/5/5 deal from the 54-card deck, concede and stalemate requests
disallowed, no empty-deck reveal (derived from `playerCount`, not a flag), and jokers on. The
resolver rejects invalid combinations when a
game is created, and `ruleVariants` is frozen from then on. `deal-cards.js` deals by the rule set,
and `move.js` enforces `disallowedMoveTypes`. The winner write in `finish-game.js:28-32` maps the winning pNum to `game.p0.id`/`game.p1.id`, so a p2
win needs a seat lookup (sweep C8).

Dealing the jokers means the deck check moves here from 3d: `validate-all-cards.js` runs inside
`validateGamestate` on every save and unpack, so `saveGamestate`, `unpackGamestate`,
`validateGamestate` and `validateAllCards` all take the rule set as a required argument, and the
expected set is the rule set's `deckIds`. Until 3d the jokers are dealt but cannot be played.

#### 3b. Cross-board targeting

Cross-board targeting lets `jack`, `scuttle`, `one-off` and the `seven-*` equivalents hit any
opponent. It replaces the remaining `defaultOpponentPNum` calls (1e) and deletes the function.
Deferred from 1c deliberately: it has no observable effect at two players. It writes into the
`oneOffTargetPNum` slot that 1c already established, so 1c is its only prerequisite.

**A card target needs no target player.** Card ids are unique, so the target card alone says which
board it is on, and where. Moves that target a card — the Jack, scuttles, the Two and the Nine —
name only `targetId`; a single helper, `locateTarget`, finds it on whichever opponent's board holds
it, returning the card, that opponent and their pNum, and its position (point, face card or jack).
The card and the opponent are live references into the state searched, so an execute helper changes
them in place and must search its own clone, never `currentState`. The request
drops `targetType` too, for the same reason. A redundant field could only contradict the card, and
every contradiction would need its own check. The **Four** is the exception: it targets a hand, not a
card, so its request names its victim with a required `targetPNum`. Requiring it, rather than
defaulting to the sole opponent, keeps the move helpers from guessing: `validate` checks it once and
`execute` reads it as is.

`oneOffTargetPNum` and `oneOffTargetType` stay on the state. Unlike request fields, which are
untrusted input, the server writes them, from one lookup at cast time, so they cannot disagree; they
spare the resolve helpers a second search and record the target in the row.

**Self-targeting stays impossible by construction for card targets.** `locateTarget` searches only
the moving player's opponents, so a card on your own board is simply not found, as before 3b, when
every lookup was scoped to the single opponent. The Four's `targetPNum` can name yourself, so a
shared check, `validateTargetPNum`, rejects it.

> A future 2v2 variant would invert this for card targets: its rule 4 explicitly permits stealing a
> point card from yourself to hand to your partner. That widens `locateTarget`'s search, behind a
> `ruleSet` flag — but do not add the flag until that variant is real. The Four's check stays as it
> is: nobody fours themselves, in any variant.

#### 3c. Counter priority

**Priority is read from the current row; no new column.** The next player to act is the next one
clockwise after whoever made the last move (the row's `playedBy`), skipping `stackTopOwner` (1c).
If that next player *is* `stackTopOwner`, every other player has had their chance, so the current
holder is the last in line and their decline resolves the one-off.

This holds because candidates are asked in clockwise order, and every move during countering is
made by the current holder: either `stackTopOwner` just added to the stack, or the holder just
declined. Either way, the next in line is the next player clockwise after the last actor.
`stackTopOwner` is never asked, so nobody counters their own card.

| Last move | `playedBy` | `stackTopOwner` | Next to act |
|---|---|---|---|
| p0 casts | 0 | p0 | p1 |
| p1 declines | 1 | p0 | p2, the last in line |
| *or* p2 counters | 2 | p2 | p0 |
| p0 declines | 0 | p2 | p1, the last in line, so p1's decline resolves |

At two players the opponent is always the only one in line, so this reproduces today's behavior
exactly. Reimplement `your-turn-to-counter.js` and the countering case of
`get-active-player-p-num.js` on it; both receive only the state, which is all the rule needs. The
client should stop recomputing priority from `twos` parity (`src/stores/game.js:220,225`) and use
the `activePlayerPNum` the server already sends.

An earlier draft stored declines in a `passedPriority` column, and review caught that its wording
wrapped back to the caster. Reading priority from the current row needs no column, no legacy read
rule, and no walk through prior states. It does rely on 1a's owners on `twos`: after a decline,
`stackTopOwner` is not the row's `playedBy`, so it comes from the top Two's owner, or from the
caster when no Two has been played.

COUNTERING then has three outcomes where it had two. Add an explicit `DECLINE_COUNTER` MoveType
rather than overloading `resolve` with server-side inference — the log is player-facing and replay
re-renders it. Fizzle parity (`twos.length % 2 === 1`) is unaffected at any player count.

Acceptance includes the **end-of-round** case (p0 casts; p1 and p2 decline; it resolves) and the
**re-open** case (p2 counters; p0 then p1 are asked, in that order). A two-player game paused
mid-countering when this deploys reads correctly, since the rule gives the same answer as today's
`twos` parity check.

As built, the rule is `counterPriority(state)` in `utils/variants`, returning the next to act and
whether they are the last in line. Only the last in line may `resolve`, and only someone before them
may `declineCounter`; each validator rejects the other, so no request is reinterpreted. The client
reads priority from `activePlayerPNum`, which now also rides on the payload's `game`, and still sends
`resolve`, which is always right at two players; choosing between the two at three players is
4a-4's.
The fixture loader stages a pending one-off with its caster as `playedBy`, since the rule reads it.

#### 3d. Jokers

Settled in [Stacks and jokers](#stacks-and-jokers); the engine work:

- New `joker` and `sevenJoker` MoveTypes. Validation: the target is a Royal base or the top stealer
  of a stack, on an opponent's board, subject to the graded Queen rule. Execution: attach the joker
  to the target's base and move the base to the joker player's array.
- `seven-discard`: "both jacks are unplayable" becomes "neither revealed card can legally be
  played", which also supersedes the sweep's C4 note.
- `validate-all-cards.js`: attachments allowed on face-card bases (it currently throws on any
  non-point card with attachments). Its expected set already comes from the rule set's `deckIds`
  (3a).
- `find-target-card.js` and `is-top-jack.js` search face-card stacks too; today both look only at
  `player.points`.
- `oneOffTargetType` (`GameStateRow.js:156`, `isIn: ['point', 'jack', 'faceCard']`) gains
  `'joker'`, so Twos and Nines can target one. Additive: legacy rows keep `'jack'`.
- Jokering glasses hands the view to the thief; test that the thief sees both other hands at once
  and the former holder keeps what they had seen.
- Two, Nine, Six and Ace semantics per the interactions list. The win check needs no change: it
  counts Kings in the controller's `faceCards`, where a stolen King already sits.

As built, the targeting rules are pure functions in `utils/game-utils.js`: `findStack` finds the base
a stealer sits on, in either column; `targetBlockedReason` holds the top-only rule and the graded
Queen rule, shared by the Two, the Nine and the Joker (it replaces `is-top-jack.js`); and
`stealTargetsOf` lists what a jack or joker could steal, for `seven-discard` and the AI. The Jack
keeps its own Queen check, which agrees with the graded rule since a jack never targets a Queen.
Taken literally, the graded rule means a joker on a stolen lone Queen cannot itself be targeted:
only the Queen can, which takes her whole stack. `validate-all-cards.js` also rejects stacks the
representation can express but the rules can't reach: a stealer that isn't a jack or joker, a
stealer with stealers of its own, a jack on a face card, and a joker directly on an unstolen point
card. `hasValidMoveBody` checks ids against every id in any variant, `DeckIds` plus `JokerIds`,
since it runs before the game is loaded; it rejected jokers anywhere before 3d, including discards
to the hand limit. The joker log lines read the victim off the row's own stack: the owner of the
stealer beneath the joker, or of the base when there is none, which pack always records (1a).
`get-log.js` still derives `opponent` by alternation for every other line (#1536).

### Phase 4 — client

The first user-facing release is deliberately scoped down (decided). 4a and 4c–4g, with 2d's client
half, make up its client work; 4h follows it.

#### 4a. Seat-based board and target picker

Seat-based board component; `opponents[]` in the store; seat-scoped
`data-cy` contract leaving the existing two-player selectors untouched; a player picker for the
Four, the only move whose target is a player rather than a card (picking a card on a seat's board
already picks that seat; see 3b). `owner` reaches the client for free via
`create-socket-events`, and is needed to attribute jacks per player — `TwoPlayerGameView.vue:213`
currently hardcodes `controlled-by="opponent"`, which is meaningless with two opponents. Private glasses
need a second indicator: "everyone knows this" (the existing eye icon) versus "known to pX", from
the `knownBy` the server sends (1f).

**Delivered as seven items.** A survey of the client found that almost all of it assumes exactly one
opponent: the store, the board, the move-choice and waiting overlays, the counter and Four
dialogs, and the whole Cypress harness. As one change that would be a PR of over 2,000 lines
across the store, a new board, the dialogs and the tests. It splits along those seams instead, and
every PR passes the existing suite unchanged. Nothing reaches players until 4a-3 makes the board
reachable.

| Order | Item | Why |
|---|---|---|
| 1 | **4a-1**, **4a-2** (parallel) | Independent: one is application code, the other test-only. Together they unblock the board. |
| 2 | **4a-3** | The board itself; needs the store and the harness. Four PRs: a scaffold, the game view shell, the move logic composable, then the board (see 4a-3). |
| 3 | **4a-4**, **4a-5**, **4a-6** (parallel) | Each builds on the board, and none needs another. |
| — | **4a-7** | Deferred (decided): jack ownership is not designed yet, and the first release ships without it. |

**New text ships in every locale (decided).** Each PR that adds user-facing text adds it to all
five locale files (`src/translations/*.json`), following `docs/translation-guidelines.md`. Nothing
is left in English for a later translation pass.

**The seat-based board is for three-player games only (decided).** The two-player board,
`two-player/TwoPlayerGameView.vue`, and its selector contract stay as they are; `GameView.vue`
chooses the new board when the rule set's `playerCount` (`gameStore.seatCount`) is 3. Moving
two-player games onto it is a separate decision, for later.

##### 4a-1. Store and payload for three seats

**Payload.** Three values the client needs are not on the socket payload's `game` today:

- **The rule set.** `src/stores/game.js:145` returns `STANDARD_RULES` whatever the game, so a
  cutthroat game shows 21-point goals and an 8-card hand limit. Send the resolved rule set, which
  is pure data (see [Composing orthogonal variants](#composing-orthogonal-variants)), and have
  `ruleSet` read it. `pointsToWin`, `handLimit` and `ScoreGoalToolTip` already read the rule set,
  so they follow. The rule set is sent whole, `deckIds` included (well under a kilobyte), rather
  than derived on the client from the player count: no flag is toggleable yet, so today the player
  count would be enough, but a client lookup would silently go wrong once one is, and the server
  has already resolved it.
- **`oneOffTargetPNum`.** Unpack computes it but `create-socket-events.js` does not copy it onto
  `game`. The counter and Four dialogs (4a-4) need it to name the victim.
- **`p2Ready`.** The payload carries `p0Ready`/`p1Ready` only. Rematch flags stay two-seat
  until 2d.

**The rule set goes wherever a game does.** Not just the in-game payload: every response and
event that hands the client a game carries its resolved rule set, so the client never has to work
one out. Today those are the socket payload (`create-socket-events.js`), `get-game.js`'s lobby
response before the game starts (lines 55-61, the raw game), `join.js`'s response (the lobby
subscribes through it and loads its `game`), the open-games list (`find-open-games.js`) and the
`gameCreated` broadcast (`create.js:18-24`). The lobby and the
home-page list (4g) read seats and rules from it.

**Store (decided): one store, for any number of players.** The state is the same in both
variants, and almost every getter is the same logic with one opponent or two, so the store is
generalized rather than split per player count, just as the server shares its engine and forks only
the view. Splitting it would make every one of its 29 consumers, from the socket handlers to
Cypress's `window.cuttle.gameStore`, choose a store before the player count is known.

- Add `opponents[]`: every other player, in clockwise order from you, so `opponents[0]` is the next
  to act after you.
- Anything about one player is a lookup by seat, such as `pointTotalOf(pNum)`,
  `queenCountOf(pNum)` and `pointsToWinFor(pNum)`, which the three-player board's seats call with
  their own pNum.
- Seats are read from each player's `pNum`, never their index in `players`. A lobby with an empty
  seat lists only the seated players, so `myPNum` (today `findIndex`) and `opponents` would put
  p2 in the wrong seat once p1 leaves.
- `isPlayersTurn` (`game.js:205`, `turn % 2`) becomes `whoseTurn` (`turn % players.length`), as
  the server already does. Every phase getter for the Three, Four, Five, Seven and hand limit is
  built on it.
- `processScuttle` (`game.js:442`) finds its victim with `(playedBy + 1) % 2`; take it from the
  board the target card was on. `showOpponentDiscards` (`game.js:608-627`) animates the Four's
  victim's hand rather than `opponent`'s.
- `opponentJoined`/`opponentLeft` (`game.js:360-421`) become per-seat `playerJoined`/`playerLeft`,
  and `opponentIsReady` and `findFieldZone` generalize from p0/p1 to every seat. Leaving needs the
  seat from the server: `leave-lobby.js:35` sends `leftGame` with only the game id, and
  `opponentLeft` assumes the opponent left and keeps only you in `players`, which at three seats
  would also drop the opponent who stayed. `leftGame` carries the leaver's `pNum`, as `join` already
  does (`join.js:78`), and `handleLeftGame` (`gameListEvents.js:37-45`) passes it to
  `playerLeft(pNum)`, which removes that seat's player and clears its readiness.

**The single-opponent conveniences leave the store (decided).** `opponent`, `opponentPNum`,
`opponentUsername`, `opponentPointTotal`, `opponentQueenCount` and `opponentIsReady` are a
two-player view's way of reading the store, so the two-player board (`TwoPlayerGameView.vue`)
defines them as computeds over `opponents[0]`, the sole opponent at two players, for its own board.

**Shared components read the players a move involves, not an opponent (decided).** Both boards
render `GameOverlays`, `MoveChoiceOverlay`, `GameDialogs` and the Four dialogs. At two players
everything they say about "the opponent" means the one other player, but at three it means
different players, often at once: while p2 decides whether to counter p0's Four on p1, the waiting
scrim names p2 and the counter dialogs check p0's Queens. No single opponent a board could pass
them is right, so the store names each role, and these components read it directly:

| Getter | Who | Read by |
|---|---|---|
| `activePlayer` | Who moves next (`activePlayerPNum`) | Every waiting scrim's name; the counter holder's Twos; the discarder's hand |
| `turnPlayer` | Whose turn it is: a pending one-off's caster | `FourRevealDialog` |
| `oneOffTargetPlayer` | Who a pending Two, Four or Nine acts on | `FourDiscardDialog` |
| `stackTopPNum` | Who played the top of the stack: the last Two's `owner`, or the caster | The counter dialogs' Queens, and the counter scrim's |
| `hasJackTargets(pNum)` | Whether any other board has a point card and no Queen | The Seven double-jack dialog and its scrim |

`MoveChoiceOverlay` offers a move when it has a target on any of `opponents`, each with its own
Queens. Cards keep their `owner` on the client. Only the board itself, and so `TwoPlayerGameView`'s
targeting, still reads one opponent. This also fixes the double-jack scrim, which checked the
Seven player's own points and Queens rather than their opponent's. Outside the game view:

- The two-player lobby (`LobbyView.vue:12-30`) reads its one other seat locally until 4g gives it
  every seat.
- The game-over dialog (`gameOver/composables/playerData.js`, `GameOverDialog.vue`,
  `MatchStatusBanner.vue`) is two-player only until 2d, and reads its opponent locally too.
- The rematch getters (`iWantRematch`, `opponentWantsRematch`, `opponentDeclinedRematch`) stay as
  they are, two-player only, until 2d.

Four e2e files read these getters off `window.cuttle.gameStore` and change to read the player by
seat: `support/helpers.js:728`, `one-offs/0_countering.spec.js` (five reads of `opponentUsername`),
`game-over/rematch.spec.js:283,301` and `out-of-game/lobby.spec.js` (three reads of
`opponentIsReady`). So does one unit spec, `opponent-hand-keys.spec.js`, which reads
`store.opponent`.

**Acceptance criteria:** the existing unit and e2e suites pass, changed only where they read the
removed getters off the store; the store exposes no single-opponent getter; client unit tests over
a three-player payload show `opponents[]` in clockwise order, `isPlayersTurn` true for exactly one
seat per turn, the cutthroat rule set's goals and hand limit, a scuttle animating out of the
right opponent's points, and each role getter naming the right player mid-counter; a `leftGame` from one of two opponents removes only that seat and its
readiness; a two-player payload gives `opponents.length === 1`; the socket payload,
the lobby's `get-game` and `join` responses, the open-games list and the `gameCreated` broadcast
each carry the game's resolved rule set.

**Depends on:** nothing open.

##### 4a-2. Three-player e2e harness

No Cypress command can drive a third seat today:

- There is no `setupGameAsP2`; only `setupGameAsP0`/`P1` and the spectator setup.
- The opponent commands share one `io.socket`, logged in as one opponent; nothing says which seat a
  command should act as.
- The `loadGameFixture` command reads only `p0Hand`/`p1Hand` (`commands.js:802`), though the
  server's fixture loader already accepts p2.
- `assertGameState` maps p0/p1 to `player`/`opponent`, throws for any other pNum, loops the store
  `for (i = 0; i <= 1; i++)` and uses its own two-player win table (`helpers.js:173-188`).
- `withFourTarget` assumes you are the only opponent, and there is no command to decline a
  counter.

**Acting as either opponent (decided): one socket, logged in as whoever acts.** The `*Opponent`
move commands stay one set and gain no parameter. Before an opponent moves, the spec logs the
test's socket in as them with `recoverSessionOpponent`, just as the spectating specs switch between
the two players they drive:

```js
const seats = threePlayerSeats(0); // the user fixture in each seat
cy.setupThreePlayerGame(0);
cy.recoverSessionOpponent(seats[2]);
cy.playPointsOpponent(Card.TEN_OF_HEARTS);
```

`setupThreePlayerGame(pNum)` seats the page in seat `pNum`, and `playerOne` then `playerTwo` in the
other seats, lowest first. `threePlayerSeats(pNum)` returns that seating, so a spec names who acts
by seat without restating the convention.

A block helper, `asOpponent(pNum, fn)`, was considered and set aside. It would have logged in
through the same `reLogin` route, and added only a skipped login when the seat was already logged
in and a guard that threw on a move command outside a block. The server already rejects a move from
the wrong player, and `makeSocketRequest` fails the test on any rejection, so the guard repeated
that check at the cost of state shared by all 35 commands and a block of queued Cypress commands to
set and clear it around.

**One socket per opponent was tried and rejected.** A proof of concept found that a socket's
session comes from whatever cookie the browser holds when it connects. Sockets opened during a test
connect after the page has signed in, so they share the page's session: in the proof, a second
socket and then the page itself acted as the last opponent to sign up. Sockets opened when the spec
file loads, before the page sets a cookie, do get sessions of their own, and that worked too. It is
left aside because it holds only if every handshake beats the page's first cookie, and a reconnect
would quietly rejoin the page's session. Logging the one socket in as each player is what the
spectating specs already do (`live-spectating.spec.js`), and the proof drove a three-player game
that way: p0 and p1 each drew on their own turn while the page held p2.

Add `setupThreePlayerGame(pNum)` and `threePlayerSeats(pNum)`; teach `loadGameFixture` the p2
fields; loop `assertStoreMatchesFixture` over every seat by `pNum`, and export it; add
`declineCounterOpponent`; and let `withFourTarget` take the victim, as an optional `targetPNum` on
`playOneOffOpponent` and `playOneOffFromSevenOpponent`. The DOM half of `assertGameState` needs the
board's seat-scoped selectors, a role per seat and the rule set's win table, so it landed with the
board in 4a-3. Until then it threw for a fixture with p2 fields rather than check only two seats.

**Acceptance criteria:** the existing suite passes unchanged; a spec sets up a three-player game as
each seat, loads a fixture with three hands, has each opponent move in turn after
`recoverSessionOpponent`, and passes `assertStoreMatchesFixture` for all three players; a spec has
one opponent decline to counter before the last in line resolves.

**Depends on:** nothing open. Test-only.

##### 4a-3. Seat-based board

The board component, chosen for three-player games.

**Layout (decided): stacked strips.** The design was in
[`docs/designs/cutthroat-board-layouts/project/`](https://github.com/cuttle-cards/cuttle/tree/058cf39e0afc9e271b59964759061083a24f879c/docs/designs/cutthroat-board-layouts/project),
which the board PR deleted; the link is to the last commit that has it. Its
Final page has two boards: `StackedDesktopOrange.dc.html` (desktop, 1440×900) and
`PhoneStackedOrange.dc.html` (phone, 390×844). `canvas.json` holds the design notes behind each
choice, including notes on the explorations that led to it (split top, flanking, angled seats,
seat tabs and others), whose boards were not kept. The files are the design tool's source. They need its
runtime (`support.js`) and its hosted card art to render, so read them as reference for structure,
sizes and colours. This section stays as the record of the design.

Each opponent is one full-width strip, and both are always visible, so one design carries from
desktop to phone. Phone needs no separate arrangement: two readable opponent fields side by side
don't fit at 390px, but two stacked strips do.

- **Desktop.** A board column and a 260px History rail, under a top bar with the spectator count
  and settings. Opponent strips come first, `opponents[0]` (next clockwise) on top. Each strip has
  a translucent black panel with a 5px left border in the seat's colour, and reads left to right:
  - a 170px identity column: a seat-colour dot, the username, a `next`/`prev` chip, and the score
    as `points / goal points` with the goal info button;
  - `HAND · n`: every hand card at 60px, backs face down and revealed cards face up;
  - `POINTS` at 90px, with each point card's Jacks half-size (45px) on its top-right corner,
    stacking downward;
  - `ROYALS` at 90px.

  Deck (130px tall, with its count) and scrap (90px, with its count and View) sit centred on one
  row below the strips. Your panel fills the bottom: identity (your dot, `You`, the turn chip,
  score and goal; the design's line naming whose Glasses see your hand lands with 4a-5),
  `POINTS` at 70px and `ROYALS`, then your hand centred below at 84px. Next to a 5-card
  hand an opponent strip has room for about five 90px field cards; a bigger field needs smaller
  cards or a second row.
- **Wide windows (decided).** From 600px up, a window wider than it is tall puts the deck and scrap in
  a column right of your panel, the deck above the scrap, rather than on a row of their own. Card
  sizes there are limited by height, and that row cost as much of it as a strip. An opponent's hand
  and field cards are also one size: hands reach seven cards while points and Royals rarely pass
  two each, so the 60px hand cards of the design gave the most-used area the smallest cards. At
  1440×900 an opponent's hand cards went from 57px wide to 92px (78px with a full hand and three
  field cards). Cards in the strip shrink once it holds more than about eight, and it keeps its
  height as they do. A taller-than-wide window, such as a tablet held upright, is short of width
  instead, so it keeps the piles' row and the design's sizes.
- **Phone.** One column. The top bar adds a History button, which opens History as a drawer, in
  place of the rail. Each opponent strip has a header row (name, seat, `points/goal`), a hand row
  of 46px cards with `n in hand`, and a field row of 60px point cards (30px Jacks), a divider,
  then 60px Royals. Deck (100px) and scrap (68px) share a row. Your panel docks to the bottom edge
  at full width with rounded top corners: your points (50px) and a Royals slot, your identity
  line, then your hand at 50px. **Built (decided):** your identity line comes first and carries
  your hand size (the `n/limit` badge) beside your score, then your points and Royals, then your
  hand, so it reads like the opponents' header rows. The strips fill 844px with little to spare, so a long field
  scrolls sideways within its strip.
- **Empty areas (decided).** Every seat's hand, points and Royals each show one dashed, card-sized slot
  while empty (`CardArea`), fainter on the opponents' strips. The slot keeps the row's height, so a
  strip or your panel doesn't move when an area's first card arrives or its last one leaves, and an
  empty hand can't be mistaken for an empty field on phone. It costs no card size, since the card
  sizes already leave room for every row. The slot names its area where the area has no label: every
  slot on phone, and your hand at every size. It replaced a "None yet" slot on your Royals alone,
  which didn't say what was missing and would have been wrong for a hand you had played out. When an
  opponent's field runs short of width, its empty slots narrow before any card shrinks or it scrolls.
- **Opponents' hand sizes (decided).** Each opponent strip shows its hand size with the same
  `n/limit` badge as your panel, not `HAND · n` or `n in hand`, in a light variant (base-light
  background, base-dark text) that stands out on the strip's darker panel, and a little slimmer
  (20px tall). On desktop and tablet it sits beside the hand section's `HAND` label, so the cards
  get the strip's whole height. It was below the hand cards while those were smaller than the field
  cards. Below the score in the identity column was tried first, but with the `Their turn` chip
  that column grew a fourth row and the board overflowed at 1280×720 and 1024×768. On phone it
  sits beside the score in the header row, as yours does.
- **Your field's alignment (decided).** On desktop and tablet your points and Royals are centred on
  your panel, over your centred hand, as on phone; an empty track on the right as wide as your
  identity and its divider balances them. Packed against your identity, the field shared neither an
  edge nor a centre with the hand. Starting the field where the hand starts was tried too, but the
  hand's left edge moves with its size, so the field slid sideways with every draw and play.
- **Tablet (decided)** matches the desktop layout, with card sizes stepped down to fit. The board
  uses the phone layout below 600px (Vuetify's `xs`) and the desktop layout from 600px up. The
  History rail needs 1280px (`lg`) and up; below that the top bar's History button opens History
  as a drawer, as on phone. So between 600 and 1279px the board is the desktop layout with tablet
  card sizes and a History drawer.
- **Card sizes (decided): shrink to fit.** A full hand (7) and an eight-card field don't fit one
  strip at fixed sizes, so each card size is a CSS variable on the board's root,
  `min(design size, (100dvh - chrome) × k)`: the design's size where the screen is tall enough
  (844px on phone), smaller on shorter screens, with `chrome` the height the fixed parts take, so
  the board fits phones down to 360×640. On desktop and tablet, cards in a crowded strip or hand
  also shrink sideways to a floor, past which the strip scrolls sideways; on phone a long field
  keeps its size and scrolls sideways. A screen too short even for that (a tablet under about
  640px tall) scrolls the board column rather than the page. The deck and scrap piles read their sizes from the same variables
  (`--deck-height`, `--scrap-height` and the rest), falling back to the two-player board's sizes,
  and the scrap drops its View button when the pile is too short to hold it, since the whole pile
  opens the scrap.
- **Spectators (decided).** Your panel shows the seat a spectator watches from: its username in
  place of `You`, and `Their turn` in place of `Your turn` while it is that seat's turn.
- **No title (decided).** The phone design's `Cutthroat` title in the top bar is left out, leaving
  the History button, spectator count and settings.
- **Your turn.** Your panel takes today's 1v1 turn treatment (the `.my-turn` orange gradient and
  green border and glow) while it is your turn, with a dark green `Your turn` chip. The design
  shows your turn; at other times the panel is plain like the opponents'.
- **An opponent's turn (decided).** While it is an opponent's turn (`whoseTurn`), their strip's
  identity shows a `Their turn` chip filled with their seat colour, next to the `next`/`prev`
  chip: beside the username on desktop, in the header row on phone. The strip itself stays
  plain. Who must act during a counter or a Four's discard is
  already named by the waiting scrims (4a-1).

**Seat colours (decided).** Each player's panel is marked with their seat colour: you `#E1306C`
(pink), the next seat `#4DD0E1` (cyan) and the previous seat `#C5A3FF` (violet). Violet replaced an
earlier orange, which disappeared against the wood. Valid targets use the existing green ring
(`#43B16C` with glow), which none of the seat colours conflict with. The same colours mark who
knows a card (4a-5).

The colours are relative to the seat you view from, not fixed to p0, p1 and p2: you are always
pink, whoever acts after you cyan and whoever acts before you violet, matching the `next`/`prev`
chips. So the same player can be cyan on one screen and violet on another. Spectators get the
colours of the seat they watch from, and switching seats (4h) recolours the board.

**Card visibility (decided, for 4a-5).** The eye stays at the top right inside the card, as in
1v1. A card everyone knows shows today's dark eye on a cream disc. A card only one other player
knows shows the same eye on a disc in that player's seat colour, with their initial, and a tooltip
naming them. In three-player only one other player can know a private card: once both people who
don't hold it know it, everyone does. So one colour and one initial always suffices.

**Jacks.** As in 1v1, a stolen point card shows only its Jack, half-size on its top-right corner,
with no "from" label: which strip the card sits in says who controls it, and the steal animation
(4a-6) shows where it came from. 4a-7 marks who owns each card in a stack.

**Delivered as four PRs: a scaffold, the game view shell, the move logic composable, then the
board.** The first three need no layout, so they land first and leave the board PR as board work
only. Each passes the existing suite unchanged:

- **Scaffold.** `src/routes/game/GameView.vue` stays the route component for `/game`, `/ai` and
  `/spectate`, and becomes a thin parent that renders `three-player/ThreePlayerGameView.vue` when
  `gameStore.seatCount` is 3 and `two-player/TwoPlayerGameView.vue` (the old `GameView.vue`,
  moved) otherwise. `ThreePlayerGameView` is a placeholder, `[data-cy=three-player-game-view]`.
  The parent holds what any board needs from the route: the `beforeRouteUpdate` guard (as
  `onBeforeRouteUpdate`, since in-component route guards only run on the route component) and the
  reauthentication check. The e2e specs
  under `in-game/` move to `in-game/two-player/`, and `in-game/cutthroat/` becomes
  `in-game/three-player/`. Since 4a-2's harness drove the page through the two-player board's DOM,
  `setupThreePlayerGame` and a three-player `loadGameFixture` wait on the store instead, and the
  harness spec makes the page's own moves through `window.cuttle.gameStore`, until the board gives
  them selectors. Merged in #1560.
- **Game view shell.** `GameView` shows `GameUnavailableView` whenever there is no game, before
  choosing a board, so an empty store (a 401, or the moment after `requestSpectateLeave` resets
  it) never mounts the two-player board for a three-player game: with no rule set, the store's
  seat count reads as two. `GameUnavailableView` brings the board background with it. The
  `--browserHeight` resize handler, which every board's sizing reads, moves up too. Moving the
  view does not change what a two-player spectator sees on leaving: `GameMenu` resets the store
  before it navigates home, so the unavailable overlay can still show for a moment, as it does
  today. The menu, overlays and dialogs stay in each board: `GameOverlays` and `GameDialogs`
  report the card selection back to the board that holds it, so they can move up only with the
  selection, which the next PR keeps per board. Merged in #1563.
- **Move logic composable.** The card selection, targeting and move requests move out of
  `TwoPlayerGameView`'s Options API into one composable, `src/routes/game/composables/useMoveLogic.js`, which both
  boards use (see Targeting below). `TwoPlayerGameView` calls it from `setup()` and binds its
  board to it, with no change in behaviour or selectors, so the two-player suite is the
  regression test; `tests/unit/specs/use-move-logic.spec.js` covers the valid targets and
  the requests over two- and three-player store states.
- **Board.** Replaces the placeholder with the seat-based board below, on the composable. It uses
  simple default transitions: the direction-aware ones are 4a-6. Its pieces are
  `three-player/components/` `OpponentStrip`, `PlayerPanel` and `SeatIdentity` (dot, username,
  chips and score, shared by both), with the seat roles and colours in
  `three-player/seats.js`. The deck moves out of `TwoPlayerGameView` into a shared `DeckPile`,
  which both boards use, as they do `HistoryLog` and `HistoryDrawer` (shared in #1569). With the board's selectors in place, `setupThreePlayerGame` and
  `loadGameFixture` wait on the page's hand cards again, the harness spec makes the page's moves
  by clicking the board, and the DOM half of `assertGameState` checks all three seats.

**Components are shared by default (decided).** The two boards reuse most of their components,
and at minimum `GameCard`, `GameDialogs` and `GameOverlays` (with the `MoveChoiceOverlay` and
`TargetSelectionOverlay` they show). Following the convention for components a route's child views
share, those live in `src/routes/game/components/`, the sibling of `two-player/` and
`three-player/`, which is where every game component already is:

```
src/routes/game/
  GameView.vue                         picks a board by seat count
  components/                          shared by both boards
  two-player/TwoPlayerGameView.vue
  two-player/components/               only if a component is two-player only
  three-player/ThreePlayerGameView.vue
  three-player/components/             seat-based pieces only the three-player board uses
```

A component used by one board goes in that board's `components/` directory, and moves up to
`src/routes/game/components/` when the other board starts using it. Where the three-player board
needs a variant of a shared component, such as `GameCard` attributing a jack to its owner rather
than to `'player' | 'opponent'`, the shared component gains the option rather than being forked.

**Selector contract.** Each opponent seat is wrapped in `[data-opponent-seat="<pNum>"]` and keeps
the existing `data-opponent-hand-card`, `data-opponent-point-card` and `data-opponent-face-card`
attributes inside it, so a spec scopes to a seat and then uses the selectors it already knows.
Seat scores and usernames are scoped the same way. The two-player board's selectors are untouched.

**Targeting.** The two-player board's single-opponent lookups (`validMoves`, `validScuttleIds`,
`validFaceCardTargetIds`, `targetOpponentPointCard`/`FaceCard`, `scuttle`, `playJack` and
`playTargetedOneOff`) moved into `useMoveLogic` in the move logic composable PR, which holds:

- the selected hand card (`selectCard`, `selectedCard`), and the Seven's choice of the deck's top
  or second card (`selectTopCard`, `selectSecondCard`, `cardSelectedFromDeck`);
- `beginTargeting` and `clearSelection`, and the move name and display name being targeted;
- valid targets per seat, `validTargetIdsOn(pNum)`, each with that seat's own Queens, as
  `MoveChoiceOverlay` already does (4a-1): scuttle, Jack (only on a board with no Queens), and
  Two or Nine on face cards, the top jack of each stack and, for a Nine, points on a board with no
  Queens. `validTargetIds` is every seat's at once;
- `targetPointCard(id)` and `targetFaceCard(id)`, which take the clicked card's id instead of an
  index into the one opponent's lists, and pick the move from the selected card as before.
  Clicking any jack in a stack hits its top jack. The request already names only `targetId` (3b);
- the move requests (`drawCard`, `playPoints`, `playFaceCard`, `playOneOff`), with their Seven
  variants, and `handleError`.

The Jack's Queen check is new: the two-player board offered every opponent point card, since its
move choice already disables the Jack when the one opponent has a Queen. At three players one seat
can be protected while the other is not, so the check moves into each seat's targets.

**The board supplies a Four's victim (decided).** `playOneOff(targetPNum)` takes it as an
argument and sends it only when the card is a Four, since the server rejects a target player on
any other one-off. It is an argument rather than a callback the composable asks, because at three
players the victim is chosen in a picker before the request is sent (4a-4), so the board already
knows it when it calls `playOneOff`. `TwoPlayerGameView` binds `@one-off="playOneOff(opponentPNum)"`,
its sole opponent, as before. The three-player board calls `playOneOff()`.
**Until 4a-4, the three-player board disables the Four (decided).** Its move choice is shown
disabled, with an explanation, rather than sending a target the player didn't choose; 4a-4
replaced that with the picker, and removed `disableFour` and its explanation.

**Attribution.** Cards carry `owner` (1a). Each seat shows its own score against its own goal,
from the rule set. `GameCard`'s `controlledBy` (`'player' | 'opponent'`) sets which way a
scuttled card's scuttler slides in, so it gives way to the owner with the animations (4a-6);
marking whose each jack is waits for 4a-7.

**Text.** The board's new strings (the `next`/`prev` and `Their turn` chips, `HAND`,
the History button and the disabled Four's explanation) ship in all five locales.

**Acceptance criteria:** the existing suite passes unchanged; three-player e2e specs jack, scuttle,
Two and Nine a card on each opponent's board, including one protected by a Queen; a Four is
disabled in the three-player move choice; each seat shows its score and goal in its seat colour,
and the strip of the opponent whose turn it is shows a `Their turn` chip in that colour; the board
follows the stacked-strips design at desktop (1440×900) and phone (390×844) widths, with your
hand and both opponents' strips on screen without scrolling the page;
`docs/designs/cutthroat-board-layouts/` is deleted, and the spec's link to it points at a commit
that still has it.

**Depends on:** 4a-1, 4a-2, the scaffold, game view shell and move logic composable PRs. The layout
is decided (above).

##### 4a-4. Four target picker and counter flow

**Delivered as two PRs (decided): the counter flow, then the Four picker.** Declining applies to
every one-off, not only the Four, and the two halves touch different code, so they land
separately. The counter flow goes first: until it lands, the first player asked at three players
cannot pass on any one-off, since the dialogs send `resolve` and the server rejects it from anyone
but the last in line (3c).

**Four picker (decided): pick the opponent's strip, as you pick a card.** The two-player board
passes its sole opponent to `playOneOff` (4a-3), and the server requires `targetPNum` on every
Four (3b). At three players a Four, cast directly or from a Seven, enters the same targeting mode
as a Jack, a Nine or a scuttle rather than opening a separate picker: each opponent's strip is a
valid target, with the green ring, and clicking one calls `playOneOff(pNum)`. Any other one-off
goes straight to `playOneOff()`. Cancelling works as for any other target, from the targeting
prompt in your panel, which clears the selection and sends nothing.

**Decline or resolve.** Only the last player in line may `resolve`, and anyone before them must
`declineCounter` (3c). The store has no request for it and `transformGameUrl` no slug. The client
decides from the state it holds: the holder is `activePlayerPNum`, and they are last when the next
seat clockwise is the owner of the top Two, or the caster when no Two has been played. At two
players that is always `resolve`.

**Dialogs.** `ChooseWhetherToCounterDialog` and `CannotCounterDialog` said "your opponent played"
and treated `twos[last - 1]` as yours, which holds only while Twos alternate between two players.
They name the caster (`turnPlayer`) and the victim (`oneOffTargetPlayer`), and read each Two's
player from its `owner`. They already check the Queens of whoever played the top of the stack, and
`FourRevealDialog` and `FourDiscardDialog` already name the caster and the victim (4a-1).
**The named wording is used at every player count.** It shipped for three players only, with
two-player games keeping "your opponent", until
[#1571](https://github.com/cuttle-cards/cuttle/issues/1571) moved both counts to one set of strings.

As built (counter flow), the store's `lastInLineToCounter` mirrors `counterPriority`, and
`GameDialogs.resolve` sends `requestDeclineCounter` before the last in line and `requestResolve` at
it, so the dialogs keep their buttons and selectors; the button reads Decline when it declines.
One component, `CounterStackSummary`, writes the line in both dialogs: who played the top
of the stack, and whose card or hand it acts on, "your" when it is yours. The cannot-counter reason
names whose Queen blocks the counter, and no longer appends a hard-coded English "and".

As built (Four picker), `useMoveLogic` gains a player-target mode alongside its card targets:
`beginTargetingPlayer` starts it, `validTargetPNums` lists every opponent (a Four discards from a
hand, which no Queen protects, and an empty hand just discards nothing), and `targetPlayer(pNum)`
calls `playOneOff(pNum)`. While it is on, card clicks inside a strip are ignored, so a click
anywhere on a strip picks that player and a Four never scuttles by accident. The board's `one-off`
handler starts it for a Four and plays any other one-off straight away. `OpponentStrip` takes
`validPlayerTarget`: the whole strip takes the valid-target green, as a ring and tint drawn inside
it (outside, the board column's overflow clipped it), is keyboard-focusable, and is named for
screen readers ("Play your Four on Ben") in all five locales. Its selector is
`[data-opponent-seat="<pNum>"][data-valid-player-target]`. The targeting prompt names the move
"One-Off", as for the Two and the Nine.

**Acceptance criteria:** a three-player e2e spec Fours each opponent; the end-of-round case (p0
casts, p1 and p2 decline, it resolves) and the re-open case (p2 counters, then p0 and p1 are asked
in order) pass; the counter dialogs name the right players; two-player counter specs pass
unchanged.

**Depends on:** 4a-3.

##### 4a-5. Who knows each card

Cards in your own hand carry `knownBy: [pNum…]` (1f), and nothing reads it yet. Keep the eye icon
for cards everyone knows (`isRevealed`), and mark a card that only some players know with those
players, in their seat colour. Spectators get `knownBy` on every hand and see the same marks.

**Whose Glasses see your hand.** Your panel's identity column adds the design's line naming who
holds Glasses that see your hand: on desktop a disc in their seat colour with their initial and
"Ben's Glasses see your hand", on phone the disc and "sees your hand". It comes from the
opponents' face cards (an Eight played as Glasses, not being topdecked), not from `knownBy`, and
is absent when no opponent holds Glasses. Its text ships in all five locales.

**Built (decided):**

- **The mark** is `GameCard`'s `knownBy` option: a disc the eye's size, in the eye's place, with the
  player's initial and a tooltip naming them. The eye wins when a card has both, though at three
  players a card can't. The store keeps `knownBy` on each card, and `useKnownByMark` turns it into a
  disc coloured from the seat the board is viewed from (`knownByMark` in `three-player/seats.js`).
- **Spectators see marks on every hand**, opponents' strips included, since their payload has
  `knownBy` on every hand and they see every hand face up. A card the watched seat itself knows
  gets that seat's pink. The Glasses line names the watched seat: "Ben's Glasses see Ana's hand",
  and "sees this hand" on phone.
- **The dialogs that show your hand** (the Five's and the hand limit's discard) carry the same marks,
  so what you know about your hand doesn't change when a dialog opens. The Four's discard dialog
  shows every card with the eye, since the Four reveals the hand to everyone.
- **Two holders get one line each.** On desktop each Glasses holder has their own line; on phone
  their discs sit side by side before one "see your hand". At that point every card in your hand
  shows the eye, since both other players know it.
- **The line's place.** On desktop and tablet it sits below your score in your identity column,
  wrapping within it. On phone it ends your identity row, after your score, and gives way first
  when the row is crowded: on your turn at 390px the turn chip and hand size leave room for
  "sees you…", truncated, with the full line as its title. The disc always shows.
- **A card seen through Glasses since scrapped keeps its mark**, with no line: the mark says who
  knows the card, and the line says whose Glasses see the hand now.

**Acceptance criteria:** with an opponent holding Glasses, every card in your hand shows that
opponent's mark and no eye, and your panel names them; a card revealed to everyone shows the eye
only; two-player games show no new marks, since the server never sets `knownBy` there.

**Depends on:** 4a-3.

##### 4a-6. Seat-aware animations

The board PR (4a-3) ships with simple default transitions. The two-player board's are
direction-aware: each list picks its enter and leave direction from the last event, assuming one
opponent above and the player below (`TwoPlayerGameView.vue`'s transition computeds, and
`toDeckTransition` for a Nine's topdeck). At three players a card can move between any two of
four places, both opponents' strips, your panel and the deck or scrap, so the direction comes
from the seats involved rather than from "player" or "opponent":

- **Points, Royals and jacks** on each seat enter from and leave toward the seat or pile the card
  comes from or goes to: a Jack or a Two or Six moving control between strips, a Nine's topdeck
  toward the deck, a scuttle or a one-off toward the scrap, a Seven's play from the deck.
- **The scuttler.** `GameCard`'s `controlledBy` (`'player' | 'opponent'`) gives way to the
  card's owner, so a scuttled card's scuttler slides in from the seat that played it.
- **The Three and Four.** `ScrapPile`'s threes transition and the store's discard animation
  (`showOpponentDiscards`) go toward or come from the seat that chose or discarded.

Two-player animations stay as they are.

**Built (decided):** each card gets its own direction, not each list: a Six can send point cards both
ways between the two opponents in one render, which no single direction per list can show.
`three-player/seatMoves.js` diffs where every visible card sits before and after each change, and
`useSeatTransitions` sets the card's `--seat-dx`/`--seat-dy` as it enters or leaves the `seat-move`
transition. The offsets follow the board's top-to-bottom order (next seat, previous seat, deck and
scrap, you), which phone and desktop share. A card whose move stays with one seat, or can't be seen
(a hidden hand card), keeps its list's default direction.

- **Draws (decided)** come up from the deck below into an opponent's hand, and down from above into
  yours, straight on, whether or not the drawn card was revealed on the deck. The deck sits left of
  the scrap, but the piles are centred, so it is below and to the right of an opponent's hand on
  desktop: a slide in from the left would point the wrong way. Hands ignore moves from the deck.
  On a wide window, where the piles sit right of your panel, your draws come straight in from the
  right, and every other move to or from a pile heads right too.
- **The scuttler (decided)** slides a short 12px from the scuttling seat's side, rather than the full
  32px, which would clip it at the edge of the sideways-scrolling field.
- **Discards.** The Four's and Five's discards leave the hand toward the scrap. At three players the
  Four's reveal plays only on the caster's screen (as at two), so it shows once 4a-4 lets the board
  cast a Four.
- **The Three (decided)** keeps `ScrapPile`'s two-player transitions: the chosen card heads down
  toward you, or up toward an opponent. Both opponents' strips sit above the scrap, so the direction
  is the same for either, and a longer slide toward the top strip was dropped: the card fades as it
  goes, so the extra distance didn't read.

**Acceptance criteria:** stealing from one opponent animates the card from that opponent's strip
to the thief's, whichever seats they are; a scuttle's scuttler slides in from the scuttling seat;
a Nine's topdeck leaves toward the deck from every seat; two-player animations are unchanged.

**Depends on:** 4a-3.

##### 4a-7. Jack ownership

The board (4a-3) shows a jack by the strip it sits in, which says who controls the stack. At three
players a stack's cards can belong to different players (each steal adds the thief's jack or joker),
so where the stack sits doesn't say who gets it back when its top stealer is removed, or when every
stealer is scrapped.

**Built.** Two parts, both in `CardStack.vue`, which your panel and the opponents' strips share:

- **Owner tabs.** Every card in a stack but the top one has a tab in its owner's seat colour with
  their initial; the top one's owner is whoever's field the stack is in. The tab is squared off, since
  a round disc already means a player can see a card (4a-5). It sits on a stealer's top-right corner
  and low on the base's left edge, and stays visible over the green of a valid target.
- **The stack menu.** Clicking a stack lists its cards from the top down, with who owns each and when
  they'd get the stack. It opens only while no card is selected, since a click then picks a target. A
  Six returns a stolen point card to its owner but scraps a stolen Royal, so only a point card's row
  says its owner gets it once every stealer is scrapped.

Two-player games have neither: ownership there just alternates down the stack. Covered by
`tests/e2e/specs/in-game/three-player/stackOwners.spec.js`.

**Depends on:** 4a-3.

#### 4b. Simplified game-over dialog

**Dropped (decided):** [2d](#2d-rematch-under-seat-rotation) ships rematch in the first release
and takes over this item's client scope, generalizing the dialog instead of stripping it down. The
original plan follows for the record.

No rematch, Go Home only. This deliberately sidesteps the
most two-player-coupled client code: `GameOverDialog.vue:195-219` reconciles against
`currentMatch?.games[0].p0` to pick `p1-wins-heading`/`p2-wins-heading`,
`gameOver/composables/playerData.js:17-21` keys off `ORIGINAL_P0`/`ORIGINAL_P1`, line 297 gates
on `p0Rematch && p1Rematch`, and `MatchScoreCounter`/`MatchStatusBanner`/
`MatchWonOrLostIndicator` are all match-shaped. None of it is needed to ship the mode.

#### 4c. Go Home in the game menu

`GameMenu.vue:22-43` already branches: spectators get a Go Home
item (`mdi-home`, `data-cy="stop-spectating"`, key `game.menus.gameMenu.home`), players get the
Concede/Stalemate `v-else`. Cutthroat allows neither, so the condition becomes
`isSpectating || !canConcede`. The i18n key already exists in every locale, so there is no
translation work. The handler needs a player variant: `stopSpectate()` calls
`gameStore.requestSpectateLeave()` first, which a player must not; theirs is a plain
`$router.push('/')`.

**Built.** `canConcede` and `canRequestStalemate` read the game's rule set
(`disallowedMoveTypes`), not its seat count, so each menu item follows its own rule. The spectator's
item keeps `data-cy="stop-spectating"`; a player's is `data-cy="go-home"`. One `goHome()` handler
releases the spectator slot only when spectating. Covered by
`tests/e2e/specs/in-game/three-player/gameMenu.spec.js`.

#### 4d. Three-player games in the current-games list

Required by 4c, and not deferrable: `find-current-games-for-user.js:45` derives the
opponent by alternation (sweep category C5). Go Home is only an exit if the player can get back,
so the home-page current-games list must render three-player games in the first release.

**Also the join and spectate lists** (moved here from 4g, since all three are rows of one
component). `GameListItem.vue` showed `numPlayers / 2` and counted a game as full at two players,
so the third player could never join from the list. It reads the seat count from the rule set
each list now carries (current and spectatable games gain `ruleSet`; open games had it from 2c).

- **Current games** search every seat, populate p2, and send `opponents[]` in seat order instead of
  one `opponent`. Every seat column is dropped from the response, p2's included.
- **The marker.** A three-player row carries an outlined chip, `mdi-account-group` with the label
  "Cutthroat" ("3P" on phones), in every mode. Hovering or tapping it shows the rule set: player
  count, win thresholds, hand limit and jokers. Two-player rows are unchanged.

**Acceptance criteria:** p2 sees their game in the current-games list, and every seated player
sees both opponents; a three-player lobby shows `n / 3` and stays joinable at `2 / 3`; three-player
rows are marked in all three lists, live and after a reload, with the rules on the marker;
two-player rows are unchanged.

#### 4e. Jokers on the board

Jokers ship in the first release: card art for `XR`/`XB`, and stacks drawn on face cards.
`TwoPlayerGameView.vue` only draws attachments under point cards (lines 202-271).

**Also playing a joker.** The engine has the `joker` and `sevenJoker` moves (3d), but the client
has neither: no move choice and no targeting. A joker targets a Royal base or the top stealer of
any stack on an opponent's board, under the graded Queen rule, so its valid targets come from the
same per-seat lookup as the Jack's (4a-3). Depends on 4a-3 for that targeting.

As built, the art is `public/img/cards/card-4-14.svg` (`XR`, gold) and `card-5-14.svg` (`XB`, blue),
named like every other card by suit and rank, so `GameCard` draws them with no joker case. On the three-player board each Royal sits in a `royal-slot`
like a point card's `point-slot`, with its stealers stacked half-size on its corner, so a joker on a
King, Queen or Glasses reads as a jack on points does; the two-player board is unchanged, since jokers
are never dealt there. The client restates the targeting rules in `seats.js` (`topStealerIds`,
`isTargetable`, `stealTargetIds`), because `utils/game-utils.js` is CommonJS and Vite won't serve
it to the client; keep the two in step. `useMoveLogic` uses them for the Jack's and Joker's targets and
for Twos and Nines on stacks over Royals, and clicking any stealer in a stack hits its top. The
store's `hasStealTargets` replaces `hasJackTargets`, and `mustDiscardFromSeven` drives the Seven's
discard dialog and its waiting overlay with the server's "neither revealed card can be played" rule.
`SocketEvent` gains `joker` and `sevenJoker`, without which no client would update after a joker. The
Seven discard dialog keeps its jack-named component, ids and keys (renaming them is left for a
separate change); only its text now says "Jack or Joker".

#### 4f. Rules page lines

All in the `3Players` section, across all five locale files:

- **Glasses:** private — they show *you* every other player's hand, and nobody else sees them.
  `glassesDescription` reads "reveal your opponent's hand", which is ambiguous at three players.
- **Empty deck:** hands stay hidden when the deck runs out. The two-player reveal is undocumented
  (`deckExhaustAnswer` never mentions it), so experienced players will expect it without having
  read anywhere that it exists.
- **Jokers:** a joker on a jack or another joker steals the card underneath. Rule 3 says only
  "steal target Royal", which does not convey the stacking.

#### 4g. Three-player lobby and game creation

Found while planning 4a: the server has accepted three-player games since 2a, but nothing in the
client can create, find or ready one, so without this item nobody can start a game. Seats and rules
come from the rule set each game carries (4a-1), never from a hard-coded two.

- **Creation.** `CreateGameDialog.vue` sends `isRanked` and no player count. It gains a choice of
  two or three players. Ranked is offered only for two, the same rule as `canBeRanked` in
  `utils/variants`; the server already rejects it (2a), so this is presentation only.
- **The home-page list** moved to [4d](#4d-three-player-games-in-the-current-games-list).
- **Lobby.** `LobbyView.vue` shows two `PlayerReadyIndicator`s, "you" and `opponentUsername`
  (lines 12-30), and `iAmReady` is `myPNum === 0 ? p0Ready : p1Ready` (127-129). It shows one
  indicator per seat, readiness per seat from 4a-1's `p2Ready`, and plays the join and leave sound
  for any seat. It shows the game's rules the same way the home-page list does (4d's chip).
- **Waiting to start.** `GameOverlays.vue:194` waits on `p0Ready && p1Ready`; it waits on every
  seat.

**Acceptance criteria:** three users create, find, join and ready a three-player game from the UI,
and it starts; the ranked toggle is unavailable for three players; two-player creation and the
lobby are otherwise unchanged.

**Depends on:** 4a-1, for the store's seats, `p2Ready`, and the rule set on the lobby and list
responses.

**Built.** The create game dialog has a player-count radio group under the game name, "1v1 (2P)"
(the default) or "Cutthroat (3P)", and sends `playerCount`. Choosing three players turns ranked off
and disables the switch; going back to 1v1 re-enables it without turning it back on. The saved ranked
preference changes only when the player flips the switch, so a forced off doesn't overwrite it.
While the switch is disabled, its helper text reads "Only 1v1 matches can be ranked". The
lobby shows one `PlayerReadyIndicator` per seat (`opponent-indicator-<i>` clockwise from you at three
seats; two-player data-cy values are unchanged), plays the join and leave sounds for any seat, shows
4d's `CutthroatChip` under the game name, and has no ranked switch for three players. Covered
by `tests/e2e/specs/in-game/three-player/lobby.spec.js` and the create game cases in
`tests/e2e/specs/out-of-game/home.spec.js`.

#### 4h. Spectate from any seat

Found while planning 4a. Spectating picks a perspective with `?pNum`, and both the router
(`setupSpectate`, `router.js:114-115`) and the store's `myPNum` (`src/stores/game.js`, the
`queryPNum` check) accept only 0 or 1. Allow any seat of the game, checked against its seat count,
and let a spectator switch between seats. The spectator payload already holds every player (1f), so
this is client-only.

**Following a player across a match.** Found in review of 2d. When a spectator moves between the
games of a match, `MatchGameSelector.resolvePNum` keeps the same player in view by finding the seat
they hold in the target game, and since 2d that can be p2: rematch rotates every player through
each seat. The selector writes `pNum=2`, but both checks above reject it, so the board falls back to
seat 0 and shows someone else, and reloading that URL is rewritten the same way. Before 2d the
selector couldn't find p2's player at all and kept the old pNum, which was just as wrong, so this
is not a regression. 4h fixes it with the two checks, and covers it with a test.

**Not needed for the first release:** a spectator can already watch a three-player game from p0's
or p1's seat once 4a-3 ships. Lands after it.

**Acceptance criteria:** a spectator can watch a three-player game from each of the three seats,
and an out-of-range `pNum` falls back as it does today; a spectator watching one player in a
three-player match stays on that player when moving to a game of the match in which they sit in p2,
including after reloading that game's URL.

**Depends on:** 4a-3.

**Built.** The store's `isValidSeat(pNum)` checks a seat against the game's seat count, and both
`myPNum` and `setupSpectate` use it; the router now checks `pNum` after the game loads, since the
seat count comes with it. Changing `?pNum` switches seats in place, without reloading the game.
**Seats are chosen by URL only (decided):** there is no seat-switch control, at two or three
players; one can follow if spectators ask for it. Covered by the spectator cases in
`tests/unit/specs/game-store-seats.spec.js`, the spectating cases in
`tests/e2e/specs/in-game/three-player/board.spec.js`, and the match-following case in
`tests/e2e/specs/in-game/three-player/rematch.spec.js`.

---

## Pending items

No open questions remain. The last one, the glasses audience, was decided **private**; the
architecture is in [Private glasses](#private-glasses). The comparison it was decided on:

| | Public | Private to the controller (chosen) |
|---|---|---|
| **Who sees** | Everyone sees every hand except the holder's | Only the holder sees the other two hands |
| **The card** | Smaller personal edge, more political | A strong personal edge — complete information about both opponents — and a prime target for jokers, Twos and Nines |
| **Jokering the glasses** | Shifts whose hand is hidden | Hands over the view: the thief at once sees both hands, including the former holder's |
| **Data** | One global `revealedCards` set | Per-player `seenCards`, in a new column per seat, empty for legacy rows (exact) |
| **UI** | Every revealed card is known to everyone | Needs "only you know this" versus "everyone knows this" |

### Standing rule: every new gamestate field goes through unpack, validation and pack

`validateGamestate` rebuilds the state from a fixed field list, and pack serializes from another;
both silently drop anything they do not name. So every new field must be added in three places:
unpack's field mapping, `validateGamestate`'s list, and pack's list. This applies to
`oneOffTargetPNum` (1c), each player's `seenCards` (1e, stored from 2a),
and the players themselves (1e converts `validateGamestate`'s `p0`/`p1` to `players[]`; Phase 2's
third seat follows). Review found the rule set being dropped this way, which is why it is now
passed alongside the state instead.

### Standing rule: every new gamestate column declares a legacy read rule

Each phase deploys separately, so a game can be paused on a row written before a column existed.
Every new column must state how such a row reads, and come with a test that resumes a paused
legacy game across the deploy:

| Column or field | Legacy read rule |
|---|---|
| `owner` on hand and field cards | the column; parity reconstruction for legacy stacks (1a) |
| `owner` on `twos` | alternation from the caster (1a) |
| owners in snapshot slots | none — never reconstructed (1a) |
| `oneOffTargetPNum` | the non-caster, when `oneOff` is a Two, Four or Nine (1c) |
| `pXSeenCards` | empty — exact, since promotion keeps the sets empty at two players (2a) |
| `p2*` | null, meaning no third seat — exact, since every row before 2a is two-player (2a) |
| a `ruleVariants` flag on `Game` | the flag's default for the game's player count (3a) |

### Found along the way

**`counter/validate.js` never checked that the counter is a Two.** A crafted request could counter
with any card, including a rank-14 joker. Since fixed: the validator now rejects any rank but 2.

**The column-less pack path writes `undefined` into suffixes.** `targetCard` and `oneOffTarget` are
serialized through pack's generic path, which calls `convertCardToStr` without a column. For a card
with an even number of attachments that produces suffixes like `TH(JH-undefined,JC-p0)`, and stored
rows almost certainly contain them: any jack played on a card that already carries one jack writes
one. Harmless today, since the reader discards attachment suffixes. The new reader tolerates them the
same way, by ignoring legacy suffixes (see 1a's grammar), so no migration is planned; 1a-write stops
new ones.

### A recurring pattern worth carrying into the issues

Four separate findings in this plan share one shape: **something prevented by construction
becomes expressible, and must then be explicitly forbidden.** Buried jacks (parity made them
unreachable), self-targeting (`find-target-card.js` takes a single player), `twos` ownership
(alternation made it unambiguous), and face-card stacks (only point cards could carry
attachments). When implementing 1a and Phase 3, enumerate what the new
representation makes *possible* and decide which of those stay impossible, rather than discovering
them as bugs.

---

## Appendix: two-player assumption sweep

Line numbers in this appendix refer to the code as it stood when the sweep was run, before 1e
converted the in-memory state to `players[]`; search for the pattern rather than trusting a line.

Run before implementing 1a/1c so no further instances surface mid-change. Two passes:

1. **Pattern grep** over `api/` and `src/` for **a value that resolves to *a player* (rather than to a
   turn) via two-player alternation** — `playedBy ? p0 : p1`, `(x + 1) % 2`, `% 2`.
2. **Per-file coverage check.** The pattern pass missed two shapes that contain no ternary or
   modulo: *pairwise-by-name* (destructure `{ p0, p1 }`, then cross-reference by name, as in
   `update-revealed-cards.js`) and *seat enumeration* (listing `p0, p1` as the seats that exist). So
   every file in `api/` and `src/` that names `p0` or `p1` was checked against this document.
   **Every such file is now classified below**; `src/plugins/sockets/inGameEvents.js` holds only
   rematch flags and is covered by 2d.

### Benign — no action beyond 1e

- **`players[pNum]` lookup.** `const player = playedBy ? result.p1 : result.p0` and friends, ~25
  sites across `moves/*/{validate,execute}.js`, plus `check-game-state-for-win{,-sync}.js:23/29`.
  These index a *known* pNum; they are not alternation. 1e made them `players[playedBy]`.
- **Turn arithmetic.** `get-active-player-p-num.js:26,35,39`,
  `discard-to-hand-limit/validate.js:41`, `resolve/execute.js:57`, `src/stores/game.js:195`, and
  the ~20 `turn % 2 !== playedBy` guards. These resolve to *whose turn*; 1e made them
  `whoseTurn(state)`, which is `turn % players.length`. `src/stores/game.js:195` is client
  code and still uses `% 2`.
- **`resolve/execute.js:41`** — `twos.length % 2 === 1` for fizzle. Pure stack parity, correct at
  any player count. Confirmed benign.

### The bug class — a player identity derived from alternation

**C1 — "the target's owner" (12 sites). All resolved by one item:** `targetPNum`, deferred to
Phase 3. Not twelve separate problems.

`one-off/{validate:42,execute:43}`, `seven-one-off/{validate:42,execute:43}`,
`jack/{validate:41,execute:44}`, `seven-jack/{validate:43,execute:44}`,
`scuttle/{validate:41,execute:42}`, `seven-scuttle/{validate:43,execute:41}`.

**C2 — "the one-off's victim". Done in 1c, by `oneOffTargetPNum`.**
`resolve/four.js:29`, `resolve/nine.js:24-25`, `resolve/two.js:25-26`,
`discard-four/execute.js:42`, `create-socket-events.js:62`. 1c also found
`reveal-four/validate.js`, which allowed any player but the caster to reveal, and the reveal phase
of `get-active-player-p-num.js`.

**C3 — "the stack-top owner". Done in 1c, by `stackTopOwner`: `twos` ownership (1a) + caster-from-turn.**
`counter/validate.js:61`. The sweep confirms this is the **only** instance of this sub-class.

**C4 — "all opponents" — needs iteration, not a different single pick.**

- `resolve/six.js:19,37-38` (pairwise swap) and `resolve/ace.js:23-24` (wipes `p0`/`p1`
  explicitly) — done in 1b. The six returns each point card to `players[card.owner]`; the
  ace needed no change after 1e.
- **`update-revealed-cards.js:32-69` — found by the per-file pass.** Pairwise-by-name throughout;
  glasses, `publicIds` and the empty-deck branch all name `p0` and `p1`. 1e rewrote it to iterate
  players and gated the empty-deck branch on `revealHandsOnEmptyDeck`. Its twin, the `deckIsEmpty`
  branch of `create-socket-events.js`, was gated in 1f.
- **`seven-discard/validate.js:69-73` — NEW.** A revealed double-jack may only be discarded when
  the jacks are unplayable, tested as *the opponent has a Queen or has no points*. At three
  players this must hold against **every** opponent: `opponents.every(o => hasQueen(o) ||
  !o.points.length)`. This is a semantic generalization, not a lookup swap — the only site in the
  sweep where the *rule* changes shape rather than the player reference. With jokers it generalizes
  once more, to "neither revealed card can legally be played" (Phase 3).

**C5 — presentation. Phase 4 or later; no correctness impact at two players.**

- **`get-log.js:31` — NEW.** Indexes `game` by a template-literal `p<n>` key built from
  `(row.playedBy + 1) % 2`, naming "the opponent" in log text. At three players log lines need the actual target player. Note this file
  already branches on `rulesVersion` (line 124), so it is an established place for
  variant-dependent rendering.
- `find-current-games-for-user.js:45`; `src/stores/game.js:175,183,204,211,420`;
  `MatchGameSelector.vue:69`; `GameOverDialog.vue:195-219`;
  `gameOver/composables/playerData.js:17-21`; `ProfileView.vue:76,84`; `LobbyView.vue:128`;
  `GameOverlays.vue:194`.

**C6 — AI. Out of scope (see Architecture decisions).**
`minimax/score-game-state.js:58,59,63`, `minimax/get-minimax-score.js:60`,
`ai/get-move-bodies-for-move-type.js:42`, `ai/create-vs-ai.js:27`.

**C7 — parity encodings already covered.** `convert-card-to-str.js:18` (1a),
`resolve/six.js:29` (done in 1b), `your-turn-to-counter.js:25` with `src/stores/game.js:220,225`
(done in 3c).

**C8 — seat enumeration. Phase 2.** Found by the per-file pass. Fails **open**, into full
visibility: `get-game.js:22-26`, `spectate/join.js:26` — see 2b. Fails closed or
silently wrong: `move.js:36-44`, `ready.js:13-31`, `leave-lobby.js:16-22`, `lock-game.js:46-47`,
`find-open-games.js:19-35`, `get-history.js:15-47`, `StatsController.js:13-14`,
`set-is-ranked.js:8`, `load-fixture-gamestate.js`, `broadcast-game-event.js:27-29` (1f),
`check-game-state-for-win.js:66-69` (Phase 3), `validate-gamestate.js:74-75` (done in 1e). Done in
2d, with rematch: `get-match-games.js:9-10`, `get-rematch-games.js:6-8`. `get-casual-match.js:20-21`
needs no change: its `player1`/`player2` mirror the two-player Match model and nothing reads them,
while its `games` carry p2 through `get-rematch-games`.

`validate-gamestate.js` was found later, in review. The per-file pass counted a file as covered
whenever this document mentioned it, and it did — but only for the ownership invariant, never for
its `p0`/`p1` field list. A mention is not a classification.

### Outcome

No fourth instance of C3 exists, and C1 collapses to a single deferred item. The pattern pass's net
new work was two sites: `seven-discard/validate.js` (C4, a rule-shape change) and `get-log.js` (C5).
The per-file pass added `update-revealed-cards.js` (1e) and the whole of C8, including the two
fail-open seat checks — the most consequential finding of either pass, since they leak hidden
information on the ordinary page-load path.
