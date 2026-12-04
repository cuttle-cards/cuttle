import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import DeckIds from '../../../../utils/DeckIds.json';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import TargetType from '../../../../utils/TargetType.json';
import { STANDARD, stackTopOwner } from '../../../../utils/variants';

// Three players under otherwise standard rules, so these synthetic states are dealt from the
// standard deck and needn't place cutthroat's jokers
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

// A card on the field with its owner and stealers, bottom to top
const owned = (card, owner, ...attachments) => ({ ...card, owner, attachments });

const emptyPlayer = () => ({ hand: [], points: [], faceCards: [] });

// A state with one entry in players per seat. Every card not placed in a hand, on the field, in the
// scrap, in the twos or as the one-off goes in the deck, so the result passes validateGamestate
function makeState({ players = [ emptyPlayer(), emptyPlayer() ], ...overrides } = {}) {
  const state = {
    gameId: 1,
    playedBy: 0,
    moveType: MoveType.ONE_OFF,
    turn: 0,
    phase: GamePhase.MAIN,
    players,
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
  const placed = [
    ...state.players.flatMap((player) => [ ...player.hand, ...player.points, ...player.faceCards ])
      .flatMap((card) => [ card, ...(card.attachments ?? []) ]),
    ...state.scrap,
    ...state.twos,
    ...(state.oneOff ? [ state.oneOff ] : []),
  ].map(({ id }) => id);
  state.deck = DeckIds.filter((id) => !placed.includes(id))
    .map((id) => sails.helpers.gameStates.convertStrToCard(id));
  return state;
}

// Three seats, with p0 casting on turn 0 and its one-off pending against p2. With three players, the
// player who resolves the one-off (here p1) is no longer necessarily its target
const threePlayerPending = (oneOff, players, overrides = {}) => makeState({
  players,
  oneOff,
  oneOffTargetPNum: 2,
  phase: GamePhase.COUNTERING,
  ...overrides,
});

// A packed row written before oneOffTargetPNum existed. The column is missing outright, as sails-disk
// returns it; Postgres returns null, which reads the same
function legacyRow(overrides) {
  const row = {
    gameId: 1,
    playedBy: 0,
    moveType: MoveType.ONE_OFF,
    turn: 0,
    phase: GamePhase.COUNTERING,
    p0Hand: [],
    p0Points: [],
    p0FaceCards: [],
    p1Hand: [],
    p1Points: [],
    p1FaceCards: [],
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
    resolved: null,
    ...overrides,
  };
  const placed = [ 'p0Hand', 'p1Hand', 'p0Points', 'p1Points', 'p0FaceCards', 'p1FaceCards', 'scrap' ]
    .flatMap((column) => row[column])
    .concat(row.oneOff ? [ row.oneOff ] : []);
  row.deck = DeckIds.filter((id) => !placed.includes(id));
  return row;
}

const idsOf = (cards) => cards.map(({ id }) => id);

describe('One-off target player', () => {
  let moves, validateGamestate, unpackGamestate, getActivePlayerPNum;
  beforeAll(() => {
    ({ moves, getActivePlayerPNum } = sails.helpers.gameStates);
    // Every state here is dealt from the standard 52-card deck, whatever its player count
    const { gameStates } = sails.helpers;
    validateGamestate = (state) => gameStates.validateGamestate(state, STANDARD);
    unpackGamestate = (row) => gameStates.unpackGamestate(row, STANDARD);
  });

  describe('Casting', () => {
    const casterWith = (card) => makeState({
      players: [
        { hand: [ card ], points: [], faceCards: [] },
        { hand: [], points: [ owned(Card.TEN_OF_SPADES, 1) ], faceCards: [] },
      ],
    });

    it.each([
      [ 'Two', Card.TWO_OF_CLUBS, { targetId: 'TS', targetType: TargetType.point } ],
      [ 'Four', Card.FOUR_OF_CLUBS, {} ],
      [ 'Nine', Card.NINE_OF_CLUBS, { targetId: 'TS', targetType: TargetType.point } ],
    ])('Records the opponent as the target of a %s', (_name, card, target) => {
      const move = { moveType: MoveType.ONE_OFF, cardId: card.id, ...target };
      const result = moves.oneOff.execute(casterWith(card), move, 0, [], STANDARD);
      expect(result.oneOffTargetPNum).to.eq(1);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it.each([
      [ 'Ace', Card.ACE_OF_CLUBS ],
      [ 'Three', Card.THREE_OF_CLUBS ],
      [ 'Five', Card.FIVE_OF_CLUBS ],
      [ 'Six', Card.SIX_OF_CLUBS ],
      [ 'Seven', Card.SEVEN_OF_CLUBS ],
    ])('Records no target for a %s, which targets no player', (_name, card) => {
      const move = { moveType: MoveType.ONE_OFF, cardId: card.id };
      const result = moves.oneOff.execute(casterWith(card), move, 0, [], STANDARD);
      expect(result.oneOffTargetPNum).to.eq(null);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Records the target of a one-off played from the top of the deck with a seven', () => {
      const state = makeState({ oneOff: Card.SEVEN_OF_CLUBS, phase: GamePhase.RESOLVING_SEVEN });
      const move = { moveType: MoveType.SEVEN_ONE_OFF, cardId: Card.FOUR_OF_HEARTS.id };
      const result = moves.sevenOneOff.execute(state, move, 0, [], STANDARD);
      expect(result.oneOff.id).to.eq('4H');
      expect(result.oneOffTargetPNum).to.eq(1);
      expect(() => validateGamestate(result)).not.toThrow();
    });
  });

  describe('Resolving against the target, not the resolver', () => {
    const resolveBy = (state, playedBy) =>
      moves.resolve.execute(state, { moveType: MoveType.RESOLVE }, playedBy, [], THREE_PLAYERS);

    it('Discards a short hand from the four\'s target', () => {
      const state = threePlayerPending(Card.FOUR_OF_CLUBS, [
        emptyPlayer(),
        { hand: [ Card.ACE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS ], points: [], faceCards: [] },
        { hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS ], points: [], faceCards: [] },
      ]);
      const result = resolveBy(state, 1);

      expect(idsOf(result.discardedCards)).to.deep.eq([ 'AH', 'TH' ]);
      expect(result.players[2].hand).to.deep.eq([]);
      expect(idsOf(result.players[1].hand)).to.deep.eq([ 'AD', 'TD' ]);
      expect(result.oneOffTargetPNum).to.eq(null);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Has only the four\'s target reveal, then discards the chosen cards from them', () => {
      const hand = [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS, Card.KING_OF_HEARTS, Card.QUEEN_OF_HEARTS ];
      const p1Hand = [ Card.ACE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, Card.KING_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS ];
      const state = threePlayerPending(Card.FOUR_OF_CLUBS, [
        emptyPlayer(),
        { hand: p1Hand, points: [], faceCards: [] },
        { hand, points: [], faceCards: [] },
      ]);

      const revealing = resolveBy(state, 1);
      expect(revealing.phase).to.eq(GamePhase.RESOLVING_FOUR_REVEAL);
      expect(getActivePlayerPNum(revealing)).to.eq(2);

      const reveal = { moveType: MoveType.REVEAL_FOUR, fourRevealedCards: [ 'AH', 'TH', 'KH' ] };
      const revealFromP1 = { ...reveal, fourRevealedCards: [ 'AD', 'TD', 'KD' ] };
      expect(() => moves.revealFour.validate(revealing, revealFromP1, 1, [], THREE_PLAYERS))
        .to.throw('game.snackbar.global.notYourTurn');
      expect(() => moves.revealFour.validate(revealing, reveal, 2, [], THREE_PLAYERS)).not.toThrow();

      const choosing = moves.revealFour.execute(revealing, reveal, 2, [], THREE_PLAYERS);
      const discard = { moveType: MoveType.DISCARD_FOUR, discardedCards: [ 'AH', 'KH' ] };
      expect(() => moves.discardFour.validate(choosing, discard, 0, [], THREE_PLAYERS)).not.toThrow();
      const result = moves.discardFour.execute(choosing, discard, 0, [], THREE_PLAYERS);

      expect(idsOf(result.players[2].hand)).to.deep.eq([ 'TH', 'QH' ]);
      expect(result.players[1].hand).to.have.length(4);
      expect(result.oneOffTargetPNum).to.eq(null);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Puts the nine\'s target card from the target\'s board on top of the deck', () => {
      const state = threePlayerPending(Card.NINE_OF_CLUBS, [
        emptyPlayer(),
        { hand: [], points: [ owned(Card.TEN_OF_DIAMONDS, 1) ], faceCards: [] },
        { hand: [], points: [ owned(Card.TEN_OF_HEARTS, 2) ], faceCards: [] },
      ], { oneOffTarget: owned(Card.TEN_OF_HEARTS, 2), oneOffTargetType: TargetType.point });
      const result = resolveBy(state, 1);

      expect(result.deck[0].id).to.eq('TH');
      expect(result.players[2].points).to.deep.eq([]);
      expect(idsOf(result.players[1].points)).to.deep.eq([ 'TD' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Scraps the two\'s target card from the target\'s board', () => {
      const state = threePlayerPending(Card.TWO_OF_CLUBS, [
        emptyPlayer(),
        { hand: [], points: [], faceCards: [ owned(Card.KING_OF_DIAMONDS, 1) ] },
        { hand: [], points: [], faceCards: [ owned(Card.KING_OF_HEARTS, 2) ] },
      ], { oneOffTarget: owned(Card.KING_OF_HEARTS, 2), oneOffTargetType: TargetType.faceCard });
      const result = resolveBy(state, 1);

      expect(idsOf(result.scrap)).to.include('KH');
      expect(result.players[2].faceCards).to.deep.eq([]);
      expect(idsOf(result.players[1].faceCards)).to.deep.eq([ 'KD' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Clears the target when the one-off fizzles', () => {
      const state = threePlayerPending(Card.NINE_OF_CLUBS, [
        emptyPlayer(),
        emptyPlayer(),
        { hand: [], points: [ owned(Card.TEN_OF_HEARTS, 2) ], faceCards: [] },
      ], {
        oneOffTarget: owned(Card.TEN_OF_HEARTS, 2),
        oneOffTargetType: TargetType.point,
        twos: [ { ...Card.TWO_OF_DIAMONDS, owner: 2 } ],
      });
      const result = resolveBy(state, 0);

      expect(result.moveType).to.eq(MoveType.FIZZLE);
      expect(result.oneOffTargetPNum).to.eq(null);
      expect(() => validateGamestate(result)).not.toThrow();
    });
  });

  describe('Validating', () => {
    const pendingNine = (overrides) => makeState({
      players: [ emptyPlayer(), { hand: [], points: [ owned(Card.TEN_OF_SPADES, 1) ], faceCards: [] } ],
      oneOff: Card.NINE_OF_CLUBS,
      oneOffTarget: owned(Card.TEN_OF_SPADES, 1),
      oneOffTargetType: TargetType.point,
      oneOffTargetPNum: 1,
      phase: GamePhase.COUNTERING,
      ...overrides,
    });

    it('Accepts a pending one-off that targets the caster\'s opponent', () => {
      expect(() => validateGamestate(pendingNine())).not.toThrow();
    });

    it('Rejects a one-off that targets a player but records no target', () => {
      expect(() => validateGamestate(pendingNine({ oneOffTargetPNum: null }))).to.throw('must be a number');
    });

    it('Rejects a one-off that targets the player who played it', () => {
      expect(() => validateGamestate(pendingNine({ oneOffTargetPNum: 0 }))).to.throw('cannot target the player who played it');
    });

    it('Rejects a target that is not a player', () => {
      expect(() => validateGamestate(pendingNine({ oneOffTargetPNum: 2 }))).to.throw('must be a number');
    });

    it('Rejects a target with no pending one-off, or one that targets no player', () => {
      expect(() => validateGamestate(makeState({ oneOffTargetPNum: 1 }))).to.throw('no pending one-off targets a player');
      const pendingAce = makeState({ oneOff: Card.ACE_OF_CLUBS, oneOffTargetPNum: 1, phase: GamePhase.COUNTERING });
      expect(() => validateGamestate(pendingAce)).to.throw('no pending one-off targets a player');
    });
  });

  describe('Countering', () => {
    // p0 casts an ace on turn 0, p2 counters it, and p0 counters back
    const counterBack = (p1FaceCards, p2FaceCards) => makeState({
      players: [
        { hand: [ Card.TWO_OF_CLUBS ], points: [], faceCards: [] },
        { hand: [], points: [], faceCards: p1FaceCards },
        { hand: [], points: [], faceCards: p2FaceCards },
      ],
      oneOff: Card.ACE_OF_CLUBS,
      twos: [ { ...Card.TWO_OF_DIAMONDS, owner: 2 } ],
      phase: GamePhase.COUNTERING,
      moveType: MoveType.COUNTER,
      playedBy: 2,
    });
    const counter = { moveType: MoveType.COUNTER, cardId: Card.TWO_OF_CLUBS.id };

    it('Owns the stack top by the last Two\'s owner, or by the caster before anyone counters', () => {
      expect(stackTopOwner(makeState({ turn: 1, oneOff: Card.ACE_OF_CLUBS }))).to.eq(1);
      expect(stackTopOwner(counterBack([], []))).to.eq(2);
    });

    it('Is blocked by a queen belonging to whoever played the top of the stack', () => {
      const state = counterBack([], [ owned(Card.QUEEN_OF_HEARTS, 2) ]);
      expect(() => moves.counter.validate(state, counter, 0, [], THREE_PLAYERS))
        .to.throw('game.snackbar.global.blockedByQueen');
    });

    it('Ignores a queen belonging to a player who did not play the top of the stack', () => {
      const state = counterBack([ owned(Card.QUEEN_OF_HEARTS, 1) ], []);
      expect(() => moves.counter.validate(state, counter, 0, [], THREE_PLAYERS)).not.toThrow();
    });
  });

  describe('Reading rows written before the target was stored', () => {
    it('Reads the target of a pending Two, Four or Nine as the caster\'s opponent', () => {
      const countering = unpackGamestate(legacyRow({ oneOff: '4C', turn: 1, playedBy: 1 }));
      expect(countering.oneOffTargetPNum).to.eq(0);

      const nullColumn = unpackGamestate(legacyRow({ oneOff: '4C', oneOffTargetPNum: null }));
      expect(nullColumn.oneOffTargetPNum).to.eq(1);
    });

    it('Reads no target for a pending one-off that targets no player, or for no one-off', () => {
      expect(unpackGamestate(legacyRow({ oneOff: 'AC' })).oneOffTargetPNum).to.eq(null);
      expect(unpackGamestate(legacyRow({ phase: GamePhase.MAIN })).oneOffTargetPNum).to.eq(null);
    });

    it('Resumes a four paused in the countering phase against the right victim', () => {
      // p1 cast the four on turn 1, and p0 resolves it
      const state = unpackGamestate(legacyRow({
        oneOff: '4C',
        turn: 1,
        playedBy: 1,
        p0Hand: [ 'AH', 'TH' ],
        p1Hand: [ '3C' ],
      }));
      const result = moves.resolve.execute(state, { moveType: MoveType.RESOLVE }, 0, [], STANDARD);

      expect(idsOf(result.discardedCards)).to.deep.eq([ 'AH', 'TH' ]);
      expect(idsOf(result.players[1].hand)).to.deep.eq([ '3C' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Resumes a four paused in the reveal phase against the right victim', () => {
      // p0 cast the four on turn 0, and p1 has yet to reveal
      const state = unpackGamestate(legacyRow({
        oneOff: '4C',
        moveType: MoveType.RESOLVE,
        playedBy: 1,
        phase: GamePhase.RESOLVING_FOUR_REVEAL,
        p0Hand: [ '3C' ],
        p1Hand: [ 'AH', 'TH', 'KH', 'QH' ],
      }));
      expect(getActivePlayerPNum(state)).to.eq(1);

      const reveal = { moveType: MoveType.REVEAL_FOUR, fourRevealedCards: [ 'AH', 'TH', 'KH' ] };
      expect(() => moves.revealFour.validate(state, { ...reveal, fourRevealedCards: [ '3C' ] }, 0, [], STANDARD))
        .to.throw('game.snackbar.global.notYourTurn');
      expect(() => moves.revealFour.validate(state, reveal, 1, [], STANDARD)).not.toThrow();

      const choosing = moves.revealFour.execute(state, reveal, 1, [], STANDARD);
      const discard = { moveType: MoveType.DISCARD_FOUR, discardedCards: [ 'AH', 'KH' ] };
      const result = moves.discardFour.execute(choosing, discard, 0, [], STANDARD);

      expect(idsOf(result.players[1].hand)).to.deep.eq([ 'TH', 'QH' ]);
      expect(idsOf(result.players[0].hand)).to.deep.eq([ '3C' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });
  });
});
