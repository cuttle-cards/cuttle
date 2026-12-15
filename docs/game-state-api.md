# Move History and Gamestate API

This doc outlines the database, backend processing, and client socket payload architecture of processing individual moves and their resulting game states in cuttle.cards. This powers the core game loop and facilitates a variety of features that leverage granular data collection. In particular makes possible:

* Building the vs AI experience into the main application   
* Watchable game replays of completed games   
* Async play
* Strategic analysis of gameplay

# Enums

## GamePhase

Enum describing the phase of a turn the game is currently in. Used to validate which next-moves are legal.

* main \- 'main' player phase. Can make 'regular' moves:  
   * draw  
   * points  
   * faceCard  
   * jack  
   * scuttle  
   * oneOff  
   * pass  
   * stalemateRequest
   
* countering \- phase where players play counters. Only legal moves are   
   * counter  
   * resolve  
* resolvingThree \- Picking card from scrap. Only legal move is resolveThree  
* resolvingFour \- **Legacy (rules \< 3.0.0).** Choosing cards to discard due to opponent four; the only legal move was resolveFour. As of rules 3.0.0 no new game enters this phase (3.x discarded two cards at random; 4.0.0 uses resolvingFourReveal and resolvingFourDiscard). The value is retained because stored games still hold it and are re-rendered on replay.  
* resolvingFive \- Choosing card to discard before drawing. Only legal move is resolveFive  
* resolvingFourReveal \- The victim of a four chooses three cards from their hand to reveal. Only legal move is revealFour. Skipped when the victim holds three cards or fewer  
* resolvingFourDiscard \- The player of a four chooses two of the revealed cards for their opponent to discard. Only legal move is discardFour. Skipped when the victim holds two cards or fewer, which are discarded as the four resolves  
* resolvingSeven \- Picking one of the top cards from the deck. Must play a seven move next. Legal next moves:  
   * sevenPoints  
   * sevenFaceCard  
   * sevenScuttle  
   * sevenOneOff  
   * sevenJack  
   * sevenJoker  
   * sevenDiscard  
* discardingToHandLimit \- discarding due to hand limit at end of turn. Only legal move is discardToHandLimit  
* consideringStalemate \- deciding whether to accept opponent's stalemate request. Only legal moves are stalemateAccept and stalemateReject

`concede` is not phase-gated and is legal at any point in the game.

## MoveType

Enum designating which kind of move was made.

* deal  
* draw  
* points  
* scuttle  
* faceCard (king, queen, or glasses eight)  
* jack  
* joker \- steal a Royal: a face card, or the top jack or joker of any stack. The joker attaches to the stolen card's base, so stacks never nest  
* oneOff \- a one-off played from hand. Covers both targeted and untargeted one-offs; targeting is expressed by `targetId` (or a four's `targetPNum`) on the move body rather than by a separate MoveType  
* counter  
* resolve  
* fizzle \- a one-off was countered, so it and everything played on it are scrapped  
* resolveThree (picking a card from the scrap)  
* resolveFour (discarding from hand) \- **Legacy (rules \< 3.0.0);** no longer accepted, retained so stored games still render  
* resolveFive (discarding before drawing)  
* revealFour (the victim of a four reveals three cards from hand)  
* discardFour (the player of a four chooses two revealed cards for their opponent to discard)  
* discardToHandLimit  
* sevenPoints  
* sevenScuttle  
* sevenFaceCard  
* sevenJack  
* sevenJoker  
* sevenDiscard \- neither of the top two cards could be played, so the revealed card is discarded  
* sevenOneOff \- the seven equivalent of `oneOff`; likewise covers both targeted and untargeted  
* pass  
* stalemateRequest  
* stalemateReject  
* stalemateAccept  
* concede  
* loadFixture (test/dev only \- sets the game to an arbitrary state)

# Database Layer

## Game

The `Game` object/table contains the metadata about the game that doesn’t generally change while a game is played. It has the game’s id, name, the ids of which users are p0 and p1.

* id: primary key  
* name: `String`  
* p0: `int` fk (user) \- id of which user is player 0  
* p1: `int` fk (user) \- id of which user is player 1  
* p0Ready: `boolean` \- whether p0 is ready for the game to start  
* p1Ready: `boolean` \- whether p1 is ready for the game to start  
* status: `int` (enum) \- what state of the game lifecycle we are in  
   *   "CREATED" : 1,  
   *   "STARTED" : 2,  
   *   "FINISHED" : 3,  
   *   "ARCHIVED" : 4  
* lock: `String` \- UUID specifying which request currently locked the game for updates  
* lockedAt: `timestampz` \- Time the game was last locked  
* winner: `int` fk (user) \- which user won the game  
* match: `int` fk(match) \- which match the game is part of

## GameStateRow

A GameState record represents one move made by a player and the resulting game state. It contains a breadth of data that can be used to power various features and analysis within a given game and across games. GameStateRows are compressed using domain-specific string\[\] lists to represent the cards. They can be uncompressed into the `GameState` object with the `unpackGameState()` helper.

* id: primary key  
* playedBy: `int` 0 | 1: Which player made the move (0 if p0, 1 if p1)  
* moveType: `MoveType` \- designates which kind of move was made  
* turn: `int` \- which turn number the move was made on  
* phase: `GamePhase` \- What phase of a turn the game is currently in. Used to validate which next-moves are legal  
* playedCard: `String | null` the card that was played  
* targetCard: `String | null` the card that was targeted  
* discardedCards: `Array<String>`  
* fourRevealedCards: `Array<String>` \- cards the victim of a four revealed, still in their hand, awaiting the four player's choice of two to discard. Empty outside the resolvingFourDiscard phase  
* revealedCards: `Array<String>` \- cards in a hand or the deck that both players have seen, e.g. picked from the scrap with a three, returned to the deck with a nine, shown by a seven or four, or seen through glasses. A card drops off the list when it leaves the hands and deck  
* p0Hand: `Array<String>`  
   * Specially formatted string representing the list of cards in p0’s hand. See [‘Game State Array\<String\> Lists](#game-state-array\<string\>-lists) below for full explanation  
   * ex) `[‘AC’, ‘5H’, ‘8D’]`  
      * P0 hand has the Ace of Clubs, 5 of Hearts, 8 of Diamonds  
* p1Hand: `Array<String>`: Cards in p1 hand  
* p0Points: `Array<String>`: Cards in p0 points  
* p1Points: `Array<String>`  
* p0FaceCards: `Array<String>`  
* p1FaceCards: `Array<String>`  
* deck: `Array<String>`: Cards in the deck, in order
* scrap: `Array<String>`: list of cards currently in the scrap
* oneOff: `String | null`: the one-off currently in play, before resolution. Unset once resolved
* oneOffTarget: `String | null`: target of the currently resolving one-off. Unset once one-off resolves 
* oneOffTargetPNum: `int | null`: the player the pending one-off targets, when it is a Two, Four or Nine. Unset once the one-off resolves. Rows written before this column existed leave it null; unpack reads those as the caster's opponent
* twos: `Array<String>`: array of twos played as counters, currently on the stack, awaiting resolution
* resolving: `String`: one-off being resolved in a secondary step e.g. a three while awaiting player selection from the scrap
* gameId: ID \- FK to the games table  
* createdAt: `timestampz` \- When the move took place

## Game State Array\<String\> Lists {#game-state-array<string>-lists}

Several columns on the `GameStateRow` table describe a list of cards in a specific place:   
`p0Hand`, `p0Points`, `p0FaceCards`, `p1Hand`, `p1Points`, `p1FaceCards`, `scrap`, `deck` and `twos`.   
Each of these columns contains a list of strings that specify which cards appear in which order in that list, who owns them where that can't be told from the column, and which cards, if any, are attached to each of those cards. Each card is specified by a `String` id that describes the cards suit and rank, as follows:

**Suit**: ‘C’ (Clubs), ‘D’ (Diamonds), ‘H’ (Hearts), ‘S’ (Spades)  
**Rank:** ‘A’ (Ace), ‘2’, ‘3’, ‘4’, ‘5’, ‘6’, ‘7’, ‘8’, ‘9’, ‘T’ (Ten), ‘J’ (Jack), ‘Q’ (Queen), ‘K’ (King)  
**Jokers:** ‘XR’ and ‘XB’ (rank 14). The parser accepts them, though no game contains them yet

So ‘AC’ is the Ace of Clubs, ‘4D’ is the Four of Diamonds, and ‘TH’ is the Ten of Hearts.

### Grammar

This is the single formal statement of the card string format. See `docs/three-player-cuttle.md` (item 1a) for the rationale.

```
cardStr    := cardId [ "-" pNum ] [ "(" attachment { "," attachment } ")" ]
attachment := cardId [ "-" pNum ]        ; the writer omits the suffix on the last attachment only
cardId     := rank suit                  ; exactly 2 characters, including XR and XB
pNum       := "p" digit
```

A "column" here means a per-player column (`pXHand`, `pXPoints`, `pXFaceCards`), whose name says which player holds or controls its cards. A stack is a base card plus its stealers (jacks, and later jokers), listed bottom to top. The stack sits in its controller's column, and the controller is the owner of the top stealer.

* The base's `-pN` is its **original owner**: the player who played it to the field
* Each attachment's `-pN` is the owner of **that stealer**: the player who played it. The top stealer's suffix is omitted, since its owner is the column
* A suffix is written only where the owner can't be recovered from the column:
  * an unstacked card in a per-player column: omitted (owner is the column)
  * a stacked card: written on the base and on every stealer except the top one
  * a card in `twos`: always written, e.g. `2H-p0`
  * unstacked cards in the deck, the scrap and the snapshot slots (`targetCard`, `oneOffTarget`, etc.): never written

For example, `TH-p0(JH-p2,JC)` in `p1Points` means p0 played the Ten of Hearts, p2 jacked it, and then p1 jacked it, so p1 controls it.

### Legacy format

Rows written before rules version 6.0.0 (item 1a-write in `docs/three-player-cuttle.md`) use a different meaning for the same characters. The writer only emits the format above, and `pack-gamestate` throws rather than write a stack or a two whose owners are missing, since the reader would take it for legacy. The reader accepts both. In the legacy format, a stacked card has **no host suffix**, and every attachment carries a suffix that is shifted one card too high (and in `targetCard` / `oneOffTarget` may read `-undefined`). Suffixes in `twos` are absent.

`p0Points: [‘3D’, ‘4S(JS-p0)’, ‘TH(JH-p0,JC-p1,JD-p0)’]` is a legacy row in which p0 controls all three point cards.

The format is detected per card string, never from a version field: a stacked card with no host suffix is legacy. The reader ignores a legacy string's attachment suffixes without validating them, and `unpack-gamestate` reconstructs owners from the column instead: the top jack belongs to the column's player and ownership alternates down the stack. Legacy `twos` are reconstructed by alternation starting with the caster's opponent. Every legacy row is two-player, so this is exact.

Stealers are listed from bottom to top order, meaning that the last one in the list is always the last one played and the one that determines who controls the card.

# Backend Processing Layer

## Card

Represents a single card, in its object format.

* id: `String` (same format as the gameStateRow cards e.g. ‘AS’ for Ace of Spades)  
* suit: `0 | 1 | 2 | 3` (`4 | 5` for the jokers `XR` / `XB`)  
* rank: `[1- 13]` (14 for jokers)  
* owner: `Number | null` \- the player this card belongs to: its holder for a card in a hand, and the player who played it for a card on the field (a base's original owner, or a stealer's owner). Filled in by `unpack-gamestate` and `save-gamestate` for hands, the field and `twos`; null in the deck and the scrap. A stack's controller is not stored: it is `attachments.at(-1)?.owner ?? owner`  
* isFrozen: `Boolean` \- whether the card is currently frozen and can’t be played this turn. No effect currently freezes a card; retained pending the outcome of the topdeck-nines beta

## Player

Represents one player in the game.

* hand: `Array<Card>`  
* points: `Array<Card>`  
* faceCards: `Array<Card>`  
* seenCards: `Array<Card>` \- cards in other players' hands or the deck that only this player has seen, through glasses. Recomputed by `updateRevealedCards()`; a card every other player has seen moves to `revealedCards` instead, so this is always empty at two players. Not stored until a third seat exists, and never sent to clients


## GameState

An uncompressed, object-oriented representation of a `GameStateRow`, created using the `unpackGameState()` helper used for all game logic processing e.g. validating which moves are legal and executing the change of a given move. Conversely, a `GameState` can be converted to a `GameStateRow` object using the `packGameState()` helper. Generally, game logic is processed using `GameState` objects and then the result is converted + saved with `saveGameState()`.

* id: primary key  
* playedBy: `int?` 0 | 1 | null: Which player made the move, as an index into `players`  
* moveType: `MoveType` \- designates which kind of move was made  
* playedCard: `Card | null` \- which card was played if any in this latest move. This is not a “place” the card can be (as the card will be in the player’s points/wherever it was played), but is rather a description of which card was played for reference and logging  
* targetCardId: `Card | null` \- which card was targeted by the current move. Used for 2’s, 9’s, jacks, and scuttling. This is not a “place” that cards can go, but rather a description of which card was targeted, for reference and logging   
* fourRevealedCards: `Array<Card>` \- during resolvingFourDiscard, the cards the victim of a four revealed from their hand. These cards are still in the victim's hand; this is a description of which of them the four's player may choose to discard  
* revealedCards: `Array<Card>` \- the cards in any hand or the deck that every player has seen. Recomputed after every move by the `updateRevealedCards()` helper from the previous state and where the cards are now, never taken from the move's request body  
* discardedCards: `Array<Card>` \- which cards, if any were discarded from this move via resolving a 4 or 5\. This is not a “place” cards can exist on the board (as these cards will actually be in the scrap), but rather a description of which cards were discarded for reference and logging  
* turn: `int` \- which turn number the move was made on  
* phase: `GamePhase` \- What phase of a turn the game is currently in. Used to validate which next-moves are legal  
* players: `Array<Player>` \- one entry per seat, indexed by pNum: `players[0]` is built from the `p0Hand`, `p0Points` and `p0FaceCards` columns, and so on  
* deck: `Array<Card>`: Cards in the deck, in order (this removes the need for topCard and secondCard)  
* scrap: `Array<Card>` \- the cards currently in the scrap  
* oneOff: `Card | null` \- the current one-off that is waiting to resolve or be countered. Playing a oneOff removes the card from the player’s hand and puts it here while players counter back and forth until someone resolves, at which point the oneOff and all twos are scrapped and the effect resolves or fizzles base on the number of twos played   
* oneOffTarget: `Card | null` \- when a 2 or 9 one-off is played, this describes which card is targeted by its effect  
* oneOffTargetType `‘point’ | ‘faceCard’ | ‘jack’ | ‘joker’`  
    * When the current oneOff is a 2/9, this describes where the target is located e.g. if the target is the 8 of hearts, is that a point card or face card (glasses)  
* oneOffTargetPNum: `Number | null` \- when the current oneOff is a 2, 4 or 9, the pNum of the player it targets: whose board holds the 2/9's target card, or whose hand the 4 discards from. Null for every other one-off, which hits every board or only the caster's. The player who resolves a one-off is not necessarily its target, and the caster needs no field: a one-off is cast on your turn and the turn doesn't advance until it resolves, so the caster is whoever's turn it is  
* twos: `Array<Card>` \- array of twos that have been played to counter the current oneOff  
* resolved: `Card | null` \- for a MoveType.RESOLVE move, this describes which oneOff just resolved or fizzled. This is not considered a “place” the cards can exist as the card is in the scrap at that point. Instead it’s just a description of which oneOff just resolved/fizzled.  
* gameId: ID \- FK to the games table  
* createdAt: `timestampz` \- When the move took place

# Api Layer

## Socket Payload

* moveType: MoveType  (which type of move was done last)
* playerId: int  
* playedCard?: Object (the card that was played)  
* targetCard?: Object (the card that was targeted)  
* attachedToTarget?: Object (the point card that the target was attached to if the target was a jack)  
* gameOver: boolean  
* game: Object (full game state)  
   * id: int  
   * name: string  
   * status: enum  
      * CREATED  
      * STARTED  
      * FINISHED  
      * ARCHIVED  
   * players: Array\<Player\>  
   * passes: int  
   * deck: Array\<Card\>  
   * scrap: Array\<Card\>  
   * oneOff: Card | null  
   * oneOffTarget  
      * nullable, card object | player  
   * oneOffTargetType: enum  
       * PLAYER  
       * POINT\_CARD  
       * FACE\_CARD  
       * JACK  
   * attachedToTarget: Card | null  
   * twos : Array\<Card\>  
   * fourRevealedCards: Array\<Card\> (cards the victim of a four revealed; sent to both players even though they sit in a hidden hand)  
   * turn: int  
   * phase: GamePhase  
   * log  
       * array of moves  
   * spectatingUsers  
       * array of users  
   * matchGames: Array\<{ id, status, winner, p0, p1, createdAt }\> (only on the `get-game` and `spectate/join` responses for FINISHED/ARCHIVED games; every game in the match, oldest first, from `sails.helpers.getMatchGames`. Populates the spectator's game dropdown)  
* \<Player\>  
   * Hand Array\<Card\>  
   * Points Array\<Card\>  
   * Face Cards Array\<Card\>  
   * Name String  
   * ID Int  
* \<Card\>

   * id: Int  
   * suit: int  
   * rank: int  
   * Frozen: Bool  
   * isRevealed?: Bool (set on hand and deck cards in `revealedCards`, which are sent face up to both players instead of as `{ isHidden: true }` placeholders)

# Backend Control Flow

Generally, requests to make moves on the game will lock the requested game to prevent other requests from updating it, retrieve the latest game state, validate the requested move, make the requested changes, persist the changes in the database, and emit a socket event with the resulting state. This is done via a single endpoint in `api/controllers/game/move`. It delegates to move-specific helpers based on the `moveType` specified in the request body. These `execute()` and `validate()` helpers for each move live in a folder named after the move inside `api/helpers/game-states/moves` e.g. `api/helpers/game-states/moves/draw/execute.js`

```javascript
// api/controllers/game/move  
 // Request to make a move  
// Which move is requested is determined by req.body.moveType  
// Request to make a move  
module.exports \= async function (req, res) {  
 let game;  
 try {  
   const { saveGamestate, publishGameState, unpackGamestate, updateRevealedCards } \= sails.helpers.gameStates;  
   // Use the execute and validate helpers specific to the requested moveType  
   const { execute, validate } \= sails.helpers.gameStates.moves\[req.body.moveType\];

   game \= await sails.helpers.lockGame(req.params.gameId);  
   const gameState \= unpackGamestate(game.gameStates.at(\-1));  
   if (\!game.gameStates.length || \!gameState) {  
     throw new Error({ message: 'Game has not yet started' });  
   }

   // Verify whether user is in requested game and as which player  
   let playedBy;  
   switch (req.session.usr) {  
     case game.p0.id:  
       playedBy \= 0;  
       break;  
     case game.p1.id:  
       playedBy \= 1;  
       break;  
     default:  
       throw new Error('You are not a player in this game\!');  
   }

   // The rule set comes from the game and is passed alongside the state, never on it
   const ruleSet \= resolveRuleSet(game);
   validate(gameState, req.body, playedBy, game.gameStates, ruleSet);  
   const updatedState \= updateRevealedCards(
     gameState,
     execute(gameState, req.body, playedBy, game.gameStates, ruleSet),
     ruleSet,
   );  
   const gameStateRow \= await saveGamestate(updatedState);  
   game.gameStates.push(gameStateRow);  
   await publishGameState(game, updatedState);  
   await sails.helpers.unlockGame(game.lock);

   return res.ok();  
 } catch (err) {  
   //unlock game if failing due to validation  
   if (game?.lock) {  
     try {  
       await sails.helpers.unlockGame(game.lock);  
     } catch (err) {  
       //fall through for generic error handling  
     }  
   }  
   return res.badRequest({ message: err.message });  
 }  
};
```

The `validate` helper functions (e.g. `sails.helpers.gameStates.moves.draw.validate()`) will be MoveType-specific utilities that throw errors if the move is illegal e.g. because it is not your turn or because another move e.g. countering is ongoing.  

Every `validate` and `execute` helper takes the same arguments: `currentState`, `requestedMove`, `playedBy`, `priorStates` and a required `ruleSet`, the plain-data rule set from `utils/variants` (resolved from the game with `resolveRuleSet(game)`). There is no default, so a forgotten rule set fails at the call rather than silently applying two-player rules. Read rule values straight off the rule set (e.g. `ruleSet.handLimit`), or through the few lookups in `utils/variants` that carry logic of their own (e.g. `pointsToWin(ruleSet, kingCount)`). Turn order needs no rule set: use `whoseTurn(state)` rather than `turn % 2`, and index players directly with `players[playedBy]`.  

Moves that target a card name only the card, as `targetId`: `jack`, `scuttle`, a Two or Nine `oneOff`, and their `seven*` equivalents. Card ids are unique, so the card alone says which opponent's board it is on and where. Both their validate and execute helpers find it with `sails.helpers.gameStates.locateTarget()`, which searches only the moving player's opponents' boards, so a move can't target its own player's cards. It returns the card and the opponent holding it as live references into the state it searched, so an execute helper passes its clone, never `currentState`. A Four targets a hand rather than a card, so its request names its victim with a required `targetPNum`. The `hasValidMoveBody` policy checks that it is an integer, as it checks the other moves' required fields, and validate checks with `sails.helpers.gameStates.validateTargetPNum()` (an opponent, never yourself) and execute then reads as is; any other one-off rejects a `targetPNum`. The one-off helpers store the target's owner and position as `oneOffTargetPNum` and `oneOffTargetType`, worked out once at cast time, so the resolve helpers needn't search. A `targetType` sent by older clients is ignored.  
```javascript
// api/helpers/game-states/moves/draw/validate.js  
const GameStatus \= require('../../utils/GameStatus.json');  
module.exports \= {  
 friendlyName: 'Validate whether draw is legal',

 description:  
   'Throws error if it is illegal for the requesting player to draw a card',

 inputs: {  
   currentState: {  
     type: 'ref',  
     description: 'The latest game state before the requesting player draws a card',  
     required: true,  
   },  
   requestedMove: {  
     type: 'ref',  
     description: 'The move being requested. Specifies which player is asking to draw a card'  
   }  
 },  
 sync: true, // synchronous helper  
  fn: ({ currentState, playedBy }, exits) => {
    try {

      // Must be MAIN phase of the turn
      if (currentState.phase !== GamePhase.MAIN) {
        throw new BadRequestError('game.snackbar.global.notInMainPhase');
      }

      // Must be your turn
      if (currentState.turn % 2 !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      // Deck must have cards
      if (!currentState.deck.length) {
        throw new BadRequestError('game.snackbar.draw.deckIsEmpty');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
```

The `execute()` helpers return a new GameState object that reflects the changes of a given move, including moving cards around, updating the turn, setting the phase, and which player played the move.

```javascript
// api/helpers/game-states/moves/draw/execute.js  
const \_ \= require('lodash');

module.exports \= {  
 friendlyName: 'Draw a card',

 description:  
   'Returns new GameState resulting from requested draw move',

 inputs: {  
   currentState: {  
     type: 'ref',  
     description: 'The latest game state before the requesting player draws a card',  
     required: true,  
   },  
   /\*\*  
    \* @param {Object} requestedMove \- Object describing the request to draw  
    \* @param {1 | 0} requestedMove.playedBy \- Which player is drawing  
    \* @param { number } requestedMove.turn \- Turn number (should be 1 greater than currentState.turn)  
    \* @param { MoveType.DRAW } requestedMove.moveType \- Specifies that this a draw move  
    \*/  
   requestedMove: {  
     type: 'ref',  
     description: 'The move being requested. Specifies which player is asking to draw a card',  
   }  
  },  
  sync: true, // synchronous helper  
  fn: ({ currentState, requestedMove, playedBy }, exits) => {
    let result = _.cloneDeep(currentState);

    const player = result.players[playedBy];

    player.hand.push(result.deck.shift());
    const playerMustDiscard = player.hand.length > 8;

    result = {
      ...result,
      ...requestedMove,
      phase: playerMustDiscard ? GamePhase.DISCARDING_TO_HAND_LIMIT : GamePhase.MAIN,
      turn: playerMustDiscard ? result.turn : result.turn + 1,
      playedBy,
      playedCard: null,
      targetCard: null,
      discardedCards: [],
      resolved: null,
    };

    return exits.success(result);
  },
};
```

The `publishGameState()` helper is used to send the latest game state to the client

```javascript
     Game.publish(\[fullGame.id\], {  
       change: 'points',  
       game: fullGame,  
       victory,  
     });
```
The published event has the following shape:  

```javascript
  const socketUpdate = {  
       change: MoveType,  
       game: PopulatedGame,  
       victory: { gameOver: boolean, winner: boolean | null, conceded: boolean, currentMatch: Match | null } 
  };
```
