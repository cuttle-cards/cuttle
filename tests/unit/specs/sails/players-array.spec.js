import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import DeckIds from '../../../../utils/DeckIds.json';
import {
  STANDARD,
  revealsHandsOnEmptyDeck,
  whoseTurn,
  opponentsOf,
  defaultOpponentPNum,
} from '../../../../utils/variants';

// Three-player rules for synthetic states; the cutthroat rule set itself arrives in 3a (#1504)
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

const withAttachments = (card, ...attachments) => ({ ...card, attachments });

// Fills in the owner of every hand and field card from its column, as unpack does, keeping any owner
// already given. Stacked cards must give their owners, since a column can't recover them
const withOwners = (state) => {
  state.players.forEach((player, pNum) => {
    [ 'hand', 'points', 'faceCards' ].forEach((column) => {
      player[column] = player[column].map((card) => ({ ...card, owner: card.owner ?? pNum }));
    });
  });
  return state;
};

// A synthetic three-player state with something for every move type to act on. The move helpers are
// pure functions of the state, so it needs no database and no complete deck
function threePlayerState(overrides = {}) {
  return withOwners({
    players: [
      {
        hand: [
          Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FOUR_OF_CLUBS, Card.FIVE_OF_CLUBS,
          Card.SIX_OF_CLUBS, Card.SEVEN_OF_CLUBS, Card.NINE_OF_CLUBS, Card.JACK_OF_CLUBS,
        ],
        points: [ Card.TEN_OF_CLUBS ],
        faceCards: [ Card.EIGHT_OF_CLUBS ],
      },
      {
        hand: [
          Card.ACE_OF_DIAMONDS, Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS,
          Card.NINE_OF_DIAMONDS, Card.JACK_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS, Card.KING_OF_DIAMONDS,
        ],
        points: [
          Card.TEN_OF_DIAMONDS,
          // p1's jack holds p0's five of diamonds
          withAttachments({ ...Card.FIVE_OF_DIAMONDS, owner: 0 }, { ...Card.JACK_OF_HEARTS, owner: 1 }),
        ],
        faceCards: [ Card.KING_OF_SPADES ],
      },
      {
        hand: [
          Card.ACE_OF_HEARTS, Card.TWO_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.SIX_OF_HEARTS,
          Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS, Card.QUEEN_OF_HEARTS,
        ],
        points: [ Card.TEN_OF_HEARTS, Card.SEVEN_OF_HEARTS ],
        faceCards: [ Card.KING_OF_HEARTS ],
      },
    ],
    deck: [ Card.NINE_OF_SPADES, Card.QUEEN_OF_SPADES, Card.THREE_OF_SPADES, Card.FIVE_OF_SPADES ],
    scrap: [ Card.THREE_OF_HEARTS, Card.FIVE_OF_HEARTS ],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    oneOff: null,
    oneOffTarget: null,
    oneOffTargetType: null,
    resolved: null,
    playedCard: null,
    targetCard: null,
    gameId: 1,
    playedBy: 2,
    moveType: MoveType.DRAW,
    turn: 0,
    phase: GamePhase.MAIN,
    ...overrides,
  });
}

// One state per phase, each with a different player to act where the phase allows it
const scenarios = [
  threePlayerState({ turn: 0 }),
  threePlayerState({ turn: 1 }),
  threePlayerState({ turn: 2 }),
  // Passing needs an empty deck
  threePlayerState({ turn: 1, deck: [] }),
  ...[ Card.ACE_OF_SPADES, Card.SIX_OF_SPADES ].map((oneOff) =>
    threePlayerState({ phase: GamePhase.COUNTERING, oneOff, moveType: MoveType.ONE_OFF, playedBy: 0 })),
  threePlayerState({ phase: GamePhase.RESOLVING_THREE, oneOff: Card.THREE_OF_DIAMONDS, moveType: MoveType.RESOLVE }),
  threePlayerState({ phase: GamePhase.RESOLVING_FIVE, oneOff: Card.FIVE_OF_CLUBS, moveType: MoveType.RESOLVE }),
  threePlayerState({ phase: GamePhase.RESOLVING_SEVEN, oneOff: Card.SEVEN_OF_SPADES, moveType: MoveType.RESOLVE }),
  threePlayerState({
    phase: GamePhase.RESOLVING_SEVEN,
    oneOff: Card.SEVEN_OF_SPADES,
    moveType: MoveType.RESOLVE,
    deck: [ Card.TEN_OF_SPADES, Card.JACK_OF_SPADES, Card.FOUR_OF_SPADES ],
  }),
  // Both revealed cards are jacks, and p0's default opponent has a queen, so neither can be played
  threePlayerState({
    phase: GamePhase.RESOLVING_SEVEN,
    oneOff: Card.SEVEN_OF_SPADES,
    moveType: MoveType.RESOLVE,
    deck: [ Card.JACK_OF_SPADES, Card.JACK_OF_HEARTS, Card.FOUR_OF_SPADES ],
    players: threePlayerState().players.map((player, pNum) =>
      (pNum === 1 ? { ...player, faceCards: [ Card.QUEEN_OF_SPADES ] } : player)),
  }),
  threePlayerState({
    phase: GamePhase.RESOLVING_FOUR_REVEAL,
    oneOff: Card.FOUR_OF_SPADES,
    oneOffTargetPNum: 1,
    moveType: MoveType.RESOLVE,
  }),
  threePlayerState({
    phase: GamePhase.RESOLVING_FOUR_DISCARD,
    oneOff: Card.FOUR_OF_SPADES,
    oneOffTargetPNum: 1,
    moveType: MoveType.REVEAL_FOUR,
    playedBy: 1,
    fourRevealedCards: [ Card.ACE_OF_DIAMONDS, Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS ],
  }),
  threePlayerState({ phase: GamePhase.DISCARDING_TO_HAND_LIMIT, moveType: MoveType.DRAW, playedBy: 0 }),
  threePlayerState({ phase: GamePhase.CONSIDERING_STALEMATE, moveType: MoveType.STALEMATE_REQUEST, playedBy: 0 }),
];

// Move types with no move helper, or that are never requested by a player
const NON_PLAYER_MOVES = [ 'DEAL', 'FIZZLE', 'LOADFIXTURE', 'RESOLVE_FOUR' ];
const playerMoveTypes = Object.entries(MoveType)
  .filter(([ key ]) => !NON_PLAYER_MOVES.includes(key))
  .map(([ , moveType ]) => moveType);

// The AI's move-body generator covers every move but these, which need no body beyond the move type
const BODILESS_MOVES = [ MoveType.STALEMATE_REQUEST, MoveType.STALEMATE_ACCEPT, MoveType.CONCEDE ];
const AI_MOVE_TYPES = playerMoveTypes.filter((moveType) => !BODILESS_MOVES.includes(moveType));

// An error raised by indexing a player that doesn't exist, rather than by the move being illegal
const isShapeError = (err) => {
  const original = err?.raw ?? err;
  return original instanceof TypeError || /Cannot read|undefined|not a function|not iterable/.test(original?.message);
};

describe('GameState players array', () => {
  let gameStates;
  beforeAll(() => {
    ({ gameStates } = sails.helpers);
  });

  describe('Rule set helpers', () => {
    it('Cycles whose turn it is through every player, with no rule set', () => {
      const turns = [ 0, 1, 2, 3, 4, 5 ].map((turn) => whoseTurn(threePlayerState({ turn })));
      expect(turns).to.deep.eq([ 0, 1, 2, 0, 1, 2 ]);
    });

    it('Lists every other player as an opponent', () => {
      expect(opponentsOf(threePlayerState(), 1)).to.deep.eq([ 0, 2 ]);
    });

    it('Defaults the opponent to the next player clockwise', () => {
      const state = threePlayerState();
      expect([ 0, 1, 2 ].map((pNum) => defaultOpponentPNum(state, pNum))).to.deep.eq([ 1, 2, 0 ]);
    });

    it('Reads a rule value from the rule set, defaulting to the standard rules', () => {
      expect(revealsHandsOnEmptyDeck(threePlayerState(), { ...THREE_PLAYERS, revealHandsOnEmptyDeck: false }))
        .to.eq(false);
      const { players } = threePlayerState();
      expect(revealsHandsOnEmptyDeck(threePlayerState({ players: players.slice(0, 2) }))).to.eq(true);
    });

    it('Throws when reading a rule value from a rule set for a different number of players', () => {
      expect(() => revealsHandsOnEmptyDeck(threePlayerState()))
        .to.throw('Rule set is for 2 players, but the game state has 3');
    });
  });

  describe('Validating a GameState', () => {
    it('Keeps every player', () => {
      // validateGamestate checks every card is accounted for, so deal the whole deck
      const deck = DeckIds.map((id) => gameStates.convertStrToCard(id));
      const players = [ 0, 1, 2 ].map(() => ({ hand: deck.splice(0, 5), points: [], faceCards: [] }));
      const state = threePlayerState({ players, deck, scrap: [], playedBy: 2 });

      const validated = gameStates.validateGamestate(state);
      expect(validated.players).to.have.length(3);
      expect(validated.players[2]).to.deep.eq({ ...players[2], seenCards: [] });
      expect(validated.playedBy).to.eq(2);
    });

    it('Rejects a playedBy outside the players', () => {
      expect(() => gameStates.validateGamestate(threePlayerState({ playedBy: 3 })))
        .to.throw('The playedBy attribute must be a number in [0,2]');
    });

    it('Refuses to pack seenCards, which has no column until 2a (#1500)', () => {
      const state = threePlayerState();
      state.players[0].seenCards = [ Card.ACE_OF_DIAMONDS ];
      expect(() => gameStates.packGamestate(state)).to.throw('Cannot save seenCards');
    });
  });

  describe('Move helpers at three players', () => {
    it('Throws when a rule value is read from a three-player state without a rule set', () => {
      const state = threePlayerState();
      expect(() => gameStates.updateRevealedCards(state, state)).to.throw('Rule set is for 2 players');
    });

    it('Validates and executes every move type without misreading the players', () => {
      const executedMoveTypes = new Set();

      for (const state of scenarios) {
        for (const playedBy of [ 0, 1, 2 ]) {
          for (const moveType of playerMoveTypes) {
            const { validate, execute } = gameStates.moves[moveType];
            const bodies = AI_MOVE_TYPES.includes(moveType)
              ? gameStates.ai.getMoveBodiesForMoveType(state, playedBy, moveType, THREE_PLAYERS)
              : [ { moveType, playedBy } ];

            for (const body of bodies) {
              try {
                validate(state, body, playedBy, [], THREE_PLAYERS);
              } catch (err) {
                expect(isShapeError(err), `${moveType} validate: ${err?.raw?.message ?? err.message}`).to.eq(false);
                continue;
              }
              const next = execute(state, body, playedBy, [], THREE_PLAYERS);
              const revealed = gameStates.updateRevealedCards(state, next, THREE_PLAYERS);
              expect(revealed.players).to.have.length(3);
              executedMoveTypes.add(moveType);
            }
          }
        }
      }

      expect([ ...executedMoveTypes ].sort()).to.deep.eq([ ...playerMoveTypes ].sort());
    });

    it('Lets a jack steal from the next player clockwise, so tests can chain steals across three players', () => {
      const tenOfHearts = Card.TEN_OF_HEARTS;
      const base = threePlayerState({ turn: 2 });
      base.players[0].points = [ tenOfHearts ];
      base.players[2].hand = [ Card.JACK_OF_SPADES ];
      base.players[1].hand = [ Card.JACK_OF_DIAMONDS ];

      // p2 jacks p0's ten of hearts
      const afterP2 = gameStates.moves.jack.execute(
        base, { moveType: MoveType.JACK, cardId: 'JS', targetId: 'TH' }, 2, [], THREE_PLAYERS,
      );
      expect(afterP2.players[2].points.map(({ id }) => id)).to.include('TH');

      // then p1 jacks it from p2
      const afterP1 = gameStates.moves.jack.execute(
        { ...afterP2, turn: 4 }, { moveType: MoveType.JACK, cardId: 'JD', targetId: 'TH' }, 1, [], THREE_PLAYERS,
      );
      const stolen = afterP1.players[1].points.find(({ id }) => id === 'TH');
      expect(stolen.attachments.map(({ id }) => id)).to.deep.eq([ 'JS', 'JD' ]);
    });
  });
});
