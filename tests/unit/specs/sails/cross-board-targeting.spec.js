import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import TargetType from '../../../../utils/TargetType.json';
import CustomErrorType from '../../../../api/errors/customErrorType';
import hasValidMoveBody from '../../../../api/policies/hasValidMoveBody';
import { STANDARD } from '../../../../utils/variants';

// Three players under otherwise standard rules, so these tests isolate the player count from
// cutthroat's other rule changes
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

// A card on the field with its owner and stealers, bottom to top
const owned = (card, owner, ...attachments) => ({ ...card, owner, attachments });

const emptyPlayer = () => ({ hand: [], points: [], faceCards: [] });

/**
 * A synthetic state, p0 to act on turn 0. p1 is the next player clockwise, so the tests target p2 to
 * tell a found target apart from a guessed one. The move helpers are pure functions of the state, so it
 * needs no complete deck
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

// Every player has a ten of points, so a move landing on the wrong board is visible
function threeBoards({ hand = [], p0 = {}, p1 = {}, p2 = {} } = {}) {
  return [
    { ...emptyPlayer(), hand, points: [ owned(Card.TEN_OF_CLUBS, 0) ], ...p0 },
    { ...emptyPlayer(), points: [ owned(Card.TEN_OF_DIAMONDS, 1) ], ...p1 },
    { ...emptyPlayer(), points: [ owned(Card.TEN_OF_HEARTS, 2) ], ...p2 },
  ];
}

// p2's king, and a jack of p2's stealing p1's nine
const p2Royals = {
  faceCards: [ owned(Card.KING_OF_HEARTS, 2) ],
  points: [ owned(Card.TEN_OF_HEARTS, 2), owned(Card.NINE_OF_DIAMONDS, 1, owned(Card.JACK_OF_HEARTS, 2)) ],
};

const pointIds = (player) => player.points.map(({ id }) => id);

/**
 * Freezes value and everything in it. Execute helpers get their input frozen, since locateTarget hands
 * back live references into whichever state it searched: an execute that searched currentState rather
 * than its clone would change its input. Array methods like splice throw on a frozen array; a plain
 * assignment fails silently instead, but then the clone lacks the change and the assertions catch it
 */
const deepFreeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
};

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

  describe('Locating a target card', () => {
    const state = () => makeState({ players: threeBoards({ p2: p2Royals }) });

    it.each([
      { targetId: 'TH', targetType: TargetType.point },
      { targetId: 'KH', targetType: TargetType.faceCard },
      { targetId: 'JH', targetType: TargetType.jack },
    ])('Finds $targetId on the opponent whose board holds it, as a $targetType', ({ targetId, targetType }) => {
      const searched = state();
      const target = gameStates.locateTarget(searched, 0, targetId);
      expect(target.pNum).to.eq(2);
      // The opponent itself, from the state searched, so an execute can change it in place
      expect(target.opponent).to.eq(searched.players[2]);
      expect(target.card.id).to.eq(targetId);
      expect(target.targetType).to.eq(targetType);
    });

    it('Finds a stolen card on the board of the opponent who stole it, not its owner\'s', () => {
      expect(gameStates.locateTarget(state(), 0, '9D').pNum).to.eq(2);
    });

    it('Never finds the moving player\'s own cards', () => {
      expect(gameStates.locateTarget(state(), 0, 'TC')).to.eq(null);
      expect(gameStates.locateTarget(state(), 2, 'TH')).to.eq(null);
    });

    it('Finds nothing for a card on no board, or no card at all', () => {
      [ 'AS', undefined, null, 9 ].forEach((targetId) => {
        expect(gameStates.locateTarget(state(), 0, targetId)).to.eq(null);
      });
    });
  });

  describe('Checking a move body\'s shape', () => {
    // The policy's verdict on body: 'next', or the message it rejects it with
    const verdict = (body) => {
      let result;
      hasValidMoveBody(
        { body },
        { badRequest: ({ message }) => (result = message) },
        () => (result = 'next'),
      );
      return result;
    };

    it.each([ MoveType.ONE_OFF, MoveType.SEVEN_ONE_OFF ])('Accepts a %s two or nine that names only its target card', (moveType) => {
      expect(verdict({ moveType, cardId: '2S', targetId: 'KH' })).to.eq('next');
      expect(verdict({ moveType, cardId: '9S', targetId: 'TH' })).to.eq('next');
    });

    it.each([ MoveType.ONE_OFF, MoveType.SEVEN_ONE_OFF ])('Requires a %s four to name its victim as a pNum', (moveType) => {
      expect(verdict({ moveType, cardId: '4S', targetPNum: 2 })).to.eq('next');
      [ undefined, null, '2', 1.5 ].forEach((targetPNum) => {
        expect(verdict({ moveType, cardId: '4S', targetPNum }))
          .to.eq('You must choose which opponent your four targets');
      });
    });

    it('Needs no target player for other one-offs', () => {
      expect(verdict({ moveType: MoveType.ONE_OFF, cardId: '6S' })).to.eq('next');
    });
  });

  describe('Validating a target player', () => {
    it('Accepts an opponent', () => {
      gameStates.validateTargetPNum(makeState(), { targetPNum: 2 }, 0);
    });

    it('Rejects a missing target, or one that is not a seat', () => {
      [ undefined, null, 3, -1, 1.5, '2' ].forEach((targetPNum) => {
        expect(() => gameStates.validateTargetPNum(makeState(), { targetPNum }, 0))
          .to.throw('Choose which opponent to target');
      });
    });

    it('Rejects targeting yourself', () => {
      expect(() => gameStates.validateTargetPNum(makeState(), { targetPNum: 0 }, 0))
        .to.throw('You can\'t target yourself');
    });

    it('Rejects as a bad request, through the move validators', () => {
      const state = makeState({ players: threeBoards({ hand: [ Card.FOUR_OF_SPADES ] }) });
      const err = errorFrom(() => moves.oneOff.validate(
        state, { moveType: MoveType.ONE_OFF, cardId: '4S', targetPNum: 0 }, 0, [], THREE_PLAYERS,
      ));
      expect(err.code).to.eq(CustomErrorType.BAD_REQUEST);
      expect(err.message).to.include('You can\'t target yourself');
    });
  });

  // Moves that take a point card from an opponent's points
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
    const move = (targetId) => ({ moveType, cardId: card.id, targetId });
    const validate = (state, body) => moves[moveType].validate(state, body, 0, [], THREE_PLAYERS);
    const execute = (state, body) => moves[moveType].execute(deepFreeze(state), body, 0, [], THREE_PLAYERS);

    it('Hits whichever opponent holds the target, not the next player clockwise', () => {
      const state = stateWith();
      validate(state, move('TH'));
      const next = execute(state, move('TH'));

      expect(pointIds(next.players[2])).to.deep.eq([]);
      expect(pointIds(next.players[1])).to.deep.eq([ 'TD' ]);
      if (steals) {
        expect(pointIds(next.players[0])).to.include('TH');
      } else {
        expect(next.scrap.map(({ id }) => id)).to.include('TH');
      }
    });

    it('Rejects your own point card', () => {
      expect(() => validate(stateWith(), move('TC'))).to.throw();
    });

    it('Rejects a card that isn\'t an opponent\'s point card', () => {
      expect(() => validate(stateWith({ p2: p2Royals }), move('KH'))).to.throw();
    });

    if (steals) {
      it('Is blocked by the target\'s queen, and not by the other opponent\'s', () => {
        const queen = (owner) => ({ faceCards: [ owned(Card.QUEEN_OF_CLUBS, owner) ] });
        validate(stateWith({ p1: queen(1) }), move('TH'));
        expect(() => validate(stateWith({ p2: { ...queen(2), points: [ owned(Card.TEN_OF_HEARTS, 2) ] } }), move('TH')))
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
    const execute = (state, body) => moves[moveType].execute(deepFreeze(state), body, 0, [], THREE_PLAYERS);

    it.each([
      { card: Card.TWO_OF_SPADES, targetId: 'KH', targetType: TargetType.faceCard },
      { card: Card.TWO_OF_SPADES, targetId: 'JH', targetType: TargetType.jack },
      { card: Card.NINE_OF_SPADES, targetId: 'TH', targetType: TargetType.point },
    ])('Records $targetId\'s board and position as the target of $card.id', ({ card, targetId, targetType }) => {
      const state = stateWith(card, { p2: p2Royals });
      const body = { moveType, cardId: card.id, targetId };
      validate(state, body);
      const next = execute(state, body);

      expect(next.oneOffTarget.id).to.eq(targetId);
      expect(next.oneOffTargetPNum).to.eq(2);
      expect(next.oneOffTargetType).to.eq(targetType);
    });

    it('Ignores a targetType in the request, which the target card already determines', () => {
      const state = stateWith(Card.TWO_OF_SPADES, { p2: p2Royals });
      const body = { moveType, cardId: '2S', targetId: 'KH', targetType: TargetType.point };
      validate(state, body);
      expect(execute(state, body).oneOffTargetType).to.eq(TargetType.faceCard);
    });

    it('Rejects a two aimed at a point card', () => {
      expect(() => validate(stateWith(Card.TWO_OF_SPADES), { moveType, cardId: '2S', targetId: 'TH' }))
        .to.throw('Twos can only target royals or glasses');
    });

    it('Rejects a two or nine aimed at your own board', () => {
      const ownKing = { p0: { faceCards: [ owned(Card.KING_OF_CLUBS, 0) ] } };
      [ [ Card.TWO_OF_SPADES, 'KC' ], [ Card.NINE_OF_SPADES, 'TC' ] ].forEach(([ card, targetId ]) => {
        expect(() => validate(stateWith(card, ownKing), { moveType, cardId: card.id, targetId }))
          .to.throw(`Can't find the ${targetId} on an opponent's board`);
      });
    });

    it('Records the opponent a four names as its victim', () => {
      const state = stateWith(Card.FOUR_OF_SPADES);
      const body = { moveType, cardId: '4S', targetPNum: 2 };
      validate(state, body);
      const next = execute(state, body);
      expect(next.oneOffTargetPNum).to.eq(2);
      expect(next.oneOffTarget).to.eq(null);
      expect(next.oneOffTargetType).to.eq(null);
    });

    it('Requires a four to name an opponent as its victim', () => {
      expect(() => validate(stateWith(Card.FOUR_OF_SPADES), { moveType, cardId: '4S' }))
        .to.throw('Choose which opponent to target');
      expect(() => validate(stateWith(Card.FOUR_OF_SPADES), { moveType, cardId: '4S', targetPNum: 0 }))
        .to.throw('You can\'t target yourself');
    });

    it('Rejects a target player on any one-off but a four', () => {
      [
        { cardId: '6S', card: Card.SIX_OF_SPADES },
        { cardId: '9S', card: Card.NINE_OF_SPADES, targetId: 'TH' },
      ].forEach(({ card, ...body }) => {
        expect(() => validate(stateWith(card), { moveType, ...body, targetPNum: 2 }))
          .to.throw('Only a four names a target player');
      });
    });

    it('Records no target for a one-off that has none', () => {
      const state = stateWith(Card.SIX_OF_SPADES);
      validate(state, { moveType, cardId: '6S' });
      const next = execute(state, { moveType, cardId: '6S' });
      expect(next.oneOffTargetPNum).to.eq(null);
      expect(next.oneOffTargetType).to.eq(null);
    });

    it('Is blocked by the target\'s queen, and not by the other opponent\'s', () => {
      const body = { moveType, cardId: '9S', targetId: 'TH' };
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
        .to.throw('game.snackbar.oneOffs.seven.jacksMustBeUnplayable');
      expect(() => validate(stateWith({ p2: { faceCards: queen(2) } })))
        .to.throw('game.snackbar.oneOffs.seven.jacksMustBeUnplayable');
    });
  });

  describe('AI move bodies', () => {
    const bodies = (hand, moveType) => gameStates.ai.getMoveBodiesForMoveType(
      makeState({ players: threeBoards({ hand }) }), 0, moveType, THREE_PLAYERS,
    );

    it('Target every opponent\'s cards, naming only the card', () => {
      expect(bodies([ Card.JACK_OF_SPADES ], MoveType.JACK)).to.deep.eq([
        { moveType: MoveType.JACK, playedBy: 0, cardId: 'JS', targetId: 'TD' },
        { moveType: MoveType.JACK, playedBy: 0, cardId: 'JS', targetId: 'TH' },
      ]);
    });

    it('Name each opponent as a four\'s victim', () => {
      expect(bodies([ Card.FOUR_OF_SPADES ], MoveType.ONE_OFF)).to.deep.eq([
        { moveType: MoveType.ONE_OFF, playedBy: 0, cardId: '4S', targetPNum: 1 },
        { moveType: MoveType.ONE_OFF, playedBy: 0, cardId: '4S', targetPNum: 2 },
      ]);
    });
  });
});
