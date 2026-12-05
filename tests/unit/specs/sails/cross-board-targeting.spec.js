import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import TargetType from '../../../../utils/TargetType.json';
import CustomErrorType from '../../../../api/errors/customErrorType';
import { STANDARD } from '../../../../utils/variants';

// Three players under otherwise standard rules, so these tests isolate the player count from
// cutthroat's other rule changes
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

// A card on the field with its owner and stealers, bottom to top
const owned = (card, owner, ...attachments) => ({ ...card, owner, attachments });

const emptyPlayer = () => ({ hand: [], points: [], faceCards: [] });

/**
 * A synthetic state, p0 to act on turn 0. p1 is the next player clockwise and so the old default
 * opponent, so every test targets p2 to tell a chosen target apart from that default. The move
 * helpers are pure functions of the state, so it needs no complete deck
 */
function makeState({ players = [ emptyPlayer(), emptyPlayer(), emptyPlayer() ], ...overrides } = {}) {
  return {
    gameId: 1,
    playedBy: 2,
    moveType: MoveType.DRAW,
    turn: 0,
    phase: GamePhase.MAIN,
    players,
    deck: [ Card.ACE_OF_SPADES, Card.THREE_OF_SPADES, Card.FIVE_OF_SPADES ],
    scrap: [],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    playedCard: null,
    targetCard: null,
    oneOff: null,
    oneOffTarget: null,
    oneOffTargetType: null,
    oneOffTargetPNum: null,
    resolved: null,
    ...overrides,
  };
}

// Each opponent has a ten of points, so a move landing on the wrong one is visible
function threeBoards({ hand = [], p1 = {}, p2 = {} } = {}) {
  return [
    { ...emptyPlayer(), hand, points: [ owned(Card.TEN_OF_CLUBS, 0) ] },
    { ...emptyPlayer(), points: [ owned(Card.TEN_OF_DIAMONDS, 1) ], ...p1 },
    { ...emptyPlayer(), points: [ owned(Card.TEN_OF_HEARTS, 2) ], ...p2 },
  ];
}

const pointIds = (player) => player.points.map(({ id }) => id);

// The error a helper call throws, as move.js reads it
const errorFrom = (fn) => {
  try {
    fn();
  } catch (err) {
    return err;
  }
  throw new Error('Expected the call to throw');
};

describe('Cross-board targeting', () => {
  let gameStates;
  let moves;
  beforeAll(() => {
    ({ gameStates } = sails.helpers);
    ({ moves } = gameStates);
  });

  describe('Resolving the target player', () => {
    it('Defaults to the sole opponent at two players', () => {
      const state = makeState({ players: [ emptyPlayer(), emptyPlayer() ] });
      expect(gameStates.resolveTargetPNum(state, {}, 0)).to.eq(1);
      expect(gameStates.resolveTargetPNum(state, {}, 1)).to.eq(0);
    });

    it('Uses the requested opponent', () => {
      expect(gameStates.resolveTargetPNum(makeState(), { targetPNum: 2 }, 0)).to.eq(2);
    });

    it('Requires a target when there are several opponents', () => {
      expect(() => gameStates.resolveTargetPNum(makeState(), {}, 0)).to.throw('Choose which opponent to target');
    });

    it('Rejects targeting yourself', () => {
      expect(() => gameStates.resolveTargetPNum(makeState(), { targetPNum: 0 }, 0))
        .to.throw('You can\'t target yourself');
    });

    it('Rejects a target that is not a seat', () => {
      [ 3, -1, 1.5, '2' ].forEach((targetPNum) => {
        expect(() => gameStates.resolveTargetPNum(makeState(), { targetPNum }, 0)).to.throw('to target');
      });
    });

    it('Rejects as a bad request, through the move validators', () => {
      const state = makeState({ players: threeBoards({ hand: [ Card.JACK_OF_SPADES ] }) });
      const err = errorFrom(() => moves.jack.validate(
        state, { moveType: MoveType.JACK, cardId: 'JS', targetId: 'TC', targetPNum: 0 }, 0, [], THREE_PLAYERS,
      ));
      expect(err.code).to.eq(CustomErrorType.BAD_REQUEST);
      expect(err.message).to.include('You can\'t target yourself');
    });
  });

  // Moves that take a point card from the target's points
  describe.each([
    { moveType: MoveType.JACK, card: Card.JACK_OF_SPADES, fromDeck: false, steals: true },
    { moveType: MoveType.SCUTTLE, card: Card.TEN_OF_SPADES, fromDeck: false, steals: false },
    { moveType: MoveType.SEVEN_JACK, card: Card.JACK_OF_SPADES, fromDeck: true, steals: true },
    { moveType: MoveType.SEVEN_SCUTTLE, card: Card.TEN_OF_SPADES, fromDeck: true, steals: false },
  ])('$moveType', ({ moveType, card, fromDeck, steals }) => {
    const stateWith = (boards = {}) => makeState({
      players: threeBoards({ hand: fromDeck ? [] : [ card ], ...boards }),
      ...(fromDeck
        ? { phase: GamePhase.RESOLVING_SEVEN, oneOff: Card.SEVEN_OF_SPADES, deck: [ card, Card.ACE_OF_SPADES ] }
        : {}),
    });
    const move = (targetId, targetPNum) => ({ moveType, cardId: card.id, targetId, targetPNum });
    const validate = (state, body) => moves[moveType].validate(state, body, 0, [], THREE_PLAYERS);
    const execute = (state, body) => moves[moveType].execute(state, body, 0, [], THREE_PLAYERS);

    it('Hits the opponent it names, not the next player clockwise', () => {
      const state = stateWith();
      const body = move('TH', 2);
      validate(state, body);
      const next = execute(state, body);

      expect(pointIds(next.players[2])).to.deep.eq([]);
      expect(pointIds(next.players[1])).to.deep.eq([ 'TD' ]);
      if (steals) {
        expect(pointIds(next.players[0])).to.include('TH');
      } else {
        expect(next.scrap.map(({ id }) => id)).to.include('TH');
      }
    });

    it('Rejects a card that is not on the named opponent\'s board', () => {
      expect(() => validate(stateWith(), move('TD', 2))).to.throw();
    });

    it('Rejects targeting yourself', () => {
      expect(() => validate(stateWith(), move('TC', 0))).to.throw('You can\'t target yourself');
    });

    it('Requires a target with two opponents', () => {
      expect(() => validate(stateWith(), move('TH'))).to.throw('Choose which opponent to target');
    });

    if (steals) {
      it('Is blocked by the target\'s queen, and not by the other opponent\'s', () => {
        const queen = { faceCards: [ owned(Card.QUEEN_OF_CLUBS, 1) ] };
        validate(stateWith({ p1: queen }), move('TH', 2));
        expect(() => validate(stateWith({ p2: { ...queen, points: [ owned(Card.TEN_OF_HEARTS, 2) ] } }), move('TH', 2)))
          .to.throw('game.snackbar.jack.noJackWithQueen');
      });
    }
  });

  describe.each([
    { moveType: MoveType.ONE_OFF, fromDeck: false },
    { moveType: MoveType.SEVEN_ONE_OFF, fromDeck: true },
  ])('$moveType', ({ moveType, fromDeck }) => {
    const stateWith = (card, boards = {}) => makeState({
      players: threeBoards({ hand: fromDeck ? [] : [ card ], ...boards }),
      ...(fromDeck
        ? { phase: GamePhase.RESOLVING_SEVEN, oneOff: Card.SEVEN_OF_SPADES, deck: [ card, Card.ACE_OF_SPADES ] }
        : {}),
    });
    const validate = (state, body) => moves[moveType].validate(state, body, 0, [], THREE_PLAYERS);
    const execute = (state, body) => moves[moveType].execute(state, body, 0, [], THREE_PLAYERS);

    // p2's king, and a jack of p2's stealing p1's ten
    const p2Royals = {
      faceCards: [ owned(Card.KING_OF_HEARTS, 2) ],
      points: [ owned(Card.TEN_OF_HEARTS, 2), owned(Card.NINE_OF_DIAMONDS, 1, owned(Card.JACK_OF_HEARTS, 2)) ],
    };

    it.each([
      { card: Card.TWO_OF_SPADES, targetId: 'KH', targetType: TargetType.faceCard },
      { card: Card.TWO_OF_SPADES, targetId: 'JH', targetType: TargetType.jack },
      { card: Card.NINE_OF_SPADES, targetId: 'TH', targetType: TargetType.point },
    ])('Targets the named opponent\'s $targetId with $card.id', ({ card, targetId, targetType }) => {
      const state = stateWith(card, { p2: p2Royals });
      const body = { moveType, cardId: card.id, targetId, targetType, targetPNum: 2 };
      validate(state, body);
      const next = execute(state, body);

      expect(next.oneOffTargetPNum).to.eq(2);
      expect(next.oneOffTarget.id).to.eq(targetId);
    });

    it('Records the named opponent as a four\'s victim', () => {
      const state = stateWith(Card.FOUR_OF_SPADES);
      const body = { moveType, cardId: '4S', targetPNum: 2 };
      validate(state, body);
      expect(execute(state, body).oneOffTargetPNum).to.eq(2);
    });

    it('Rejects a two, four or nine aimed at yourself', () => {
      [
        { card: Card.TWO_OF_SPADES, targetId: 'KC', targetType: TargetType.faceCard },
        { card: Card.FOUR_OF_SPADES },
        { card: Card.NINE_OF_SPADES, targetId: 'TC', targetType: TargetType.point },
      ].forEach(({ card, ...target }) => {
        const state = stateWith(card);
        state.players[0].faceCards = [ owned(Card.KING_OF_CLUBS, 0) ];
        expect(() => validate(state, { moveType, cardId: card.id, ...target, targetPNum: 0 }))
          .to.throw('You can\'t target yourself');
      });
    });

    it('Requires a four to name its victim with two opponents', () => {
      expect(() => validate(stateWith(Card.FOUR_OF_SPADES), { moveType, cardId: '4S' }))
        .to.throw('Choose which opponent to target');
    });

    it('Rejects a target player on a one-off that has none', () => {
      expect(() => validate(stateWith(Card.SIX_OF_SPADES), { moveType, cardId: '6S', targetPNum: 2 }))
        .to.throw('That one-off doesn\'t target a player');
    });

    it('Records no target player for a one-off that has none', () => {
      const state = stateWith(Card.SIX_OF_SPADES);
      validate(state, { moveType, cardId: '6S' });
      expect(execute(state, { moveType, cardId: '6S' }).oneOffTargetPNum).to.eq(null);
    });

    it('Is blocked by the target\'s queen, and not by the other opponent\'s', () => {
      const body = { moveType, cardId: '9S', targetId: 'TH', targetType: TargetType.point, targetPNum: 2 };
      validate(stateWith(Card.NINE_OF_SPADES, { p1: { faceCards: [ owned(Card.QUEEN_OF_CLUBS, 1) ] } }), body);
      expect(() => validate(
        stateWith(Card.NINE_OF_SPADES, {
          p2: { faceCards: [ owned(Card.QUEEN_OF_CLUBS, 2) ], points: [ owned(Card.TEN_OF_HEARTS, 2) ] },
        }),
        body,
      )).to.throw('game.snackbar.global.blockedByQueen');
    });
  });

  describe('Discarding double jacks from a seven', () => {
    const stateWith = (boards) => makeState({
      players: threeBoards(boards),
      phase: GamePhase.RESOLVING_SEVEN,
      oneOff: Card.SEVEN_OF_SPADES,
      deck: [ Card.JACK_OF_SPADES, Card.JACK_OF_DIAMONDS, Card.ACE_OF_SPADES ],
    });
    const validate = (state) => moves[MoveType.SEVEN_DISCARD].validate(
      state, { moveType: MoveType.SEVEN_DISCARD, cardId: 'JS' }, 0, [], THREE_PLAYERS,
    );
    const queen = (owner) => [ owned([ Card.QUEEN_OF_CLUBS, Card.QUEEN_OF_HEARTS ][owner - 1], owner) ];

    it('Is allowed once the jacks are unplayable against every opponent', () => {
      validate(stateWith({ p1: { faceCards: queen(1) }, p2: { points: [] } }));
    });

    it('Is rejected while either opponent could still be jacked', () => {
      expect(() => validate(stateWith({ p1: { faceCards: queen(1) } })))
        .to.throw('game.snackbar.jack.jacksMustBeUnplayable');
      expect(() => validate(stateWith({ p2: { faceCards: queen(2) } })))
        .to.throw('game.snackbar.jack.jacksMustBeUnplayable');
    });
  });

  describe('AI move bodies', () => {
    it('Generate one targeted body per opponent, naming it', () => {
      const state = makeState({ players: threeBoards({ hand: [ Card.JACK_OF_SPADES ] }) });
      const bodies = gameStates.ai.getMoveBodiesForMoveType(state, 0, MoveType.JACK, THREE_PLAYERS);
      expect(bodies.map(({ targetId, targetPNum }) => [ targetId, targetPNum ])).to.deep.eq([
        [ 'TD', 1 ],
        [ 'TH', 2 ],
      ]);
    });
  });
});
