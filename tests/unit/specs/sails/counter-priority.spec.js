import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import { STANDARD, counterPriority } from '../../../../utils/variants';

// Three players under otherwise standard rules, so these synthetic states needn't place cutthroat's jokers
const THREE_PLAYERS = { ...STANDARD, playerCount: 3 };

// A card in a hand, carrying its owner as unpack fills it in, so a Two played from it owns the stack top
const owned = (card, owner) => ({ ...card, owner });

const player = (pNum, ...hand) => ({ hand: hand.map((card) => owned(card, pNum)), points: [], faceCards: [] });

// p0 casts an Ace one-off on turn 0. Each player's hand holds the Twos passed in for them
function castState({ twosInHand = [ [], [], [] ] } = {}) {
  return {
    players: twosInHand.map((twos, pNum) => player(pNum, Card.THREE_OF_CLUBS, ...twos)),
    deck: [ Card.FIVE_OF_CLUBS ],
    scrap: [],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    oneOff: Card.ACE_OF_CLUBS,
    oneOffTarget: null,
    oneOffTargetType: null,
    oneOffTargetPNum: null,
    resolved: null,
    playedCard: null,
    targetCard: null,
    gameId: 1,
    playedBy: 0,
    moveType: MoveType.ONE_OFF,
    turn: 0,
    phase: GamePhase.COUNTERING,
  };
}

const counter = (card) => ({ moveType: MoveType.COUNTER, cardId: card.id });
const decline = { moveType: MoveType.DECLINE_COUNTER };
const resolve = { moveType: MoveType.RESOLVE };

describe('Counter priority', () => {
  let moves;
  let getActivePlayerPNum;
  beforeAll(() => {
    ({ moves, getActivePlayerPNum } = sails.helpers.gameStates);
  });

  // Validates and executes a move, as move.js does
  const play = (state, move, pNum, ruleSet = THREE_PLAYERS) => {
    moves[move.moveType].validate(state, move, pNum, [], ruleSet);
    return moves[move.moveType].execute(state, move, pNum, [], ruleSet);
  };

  const expectRejected = (state, move, pNum, ruleSet = THREE_PLAYERS) =>
    expect(() => moves[move.moveType].validate(state, move, pNum, [], ruleSet)).to.throw();

  describe('Reading priority from the current row', () => {
    // The rows of the spec's table (docs/three-player-cuttle.md, 3c)
    it('Asks p1 after p0 casts', () => {
      expect(counterPriority(castState())).to.deep.equal({ pNum: 1, isLast: false });
    });

    it('Asks p2, the last in line, after p1 declines p0\'s one-off', () => {
      const state = { ...castState(), playedBy: 1, moveType: MoveType.DECLINE_COUNTER };
      expect(counterPriority(state)).to.deep.equal({ pNum: 2, isLast: true });
    });

    it('Asks p0 after p2 counters', () => {
      const state = { ...castState(), playedBy: 2, moveType: MoveType.COUNTER, twos: [ owned(Card.TWO_OF_CLUBS, 2) ] };
      expect(counterPriority(state)).to.deep.equal({ pNum: 0, isLast: false });
    });

    it('Asks p1, the last in line, after p0 declines p2\'s counter', () => {
      const state = {
        ...castState(),
        playedBy: 0,
        moveType: MoveType.DECLINE_COUNTER,
        twos: [ owned(Card.TWO_OF_CLUBS, 2) ],
      };
      expect(counterPriority(state)).to.deep.equal({ pNum: 1, isLast: true });
    });
  });

  describe('End of round', () => {
    it('Resolves once p1 and p2 both decline p0\'s one-off', () => {
      let state = castState();
      expect(getActivePlayerPNum(state)).to.eq(1);
      // Only the last in line resolves; p1 must decline, and nobody else may act
      expectRejected(state, resolve, 1);
      expectRejected(state, decline, 0);
      expectRejected(state, decline, 2);
      expectRejected(state, resolve, 2);

      state = play(state, decline, 1);
      expect(state.phase).to.eq(GamePhase.COUNTERING);
      expect(state.moveType).to.eq(MoveType.DECLINE_COUNTER);
      expect(state.playedBy).to.eq(1);
      expect(state.oneOff.id).to.eq(Card.ACE_OF_CLUBS.id);
      expect(getActivePlayerPNum(state)).to.eq(2);
      // p2 is last, so their decline is a resolve
      expectRejected(state, decline, 2);
      expectRejected(state, decline, 1);
      expectRejected(state, resolve, 1);

      state = play(state, resolve, 2);
      expect(state.moveType).to.eq(MoveType.RESOLVE);
      expect(state.phase).to.eq(GamePhase.MAIN);
      expect(state.oneOff).to.eq(null);
      expect(state.resolved.id).to.eq(Card.ACE_OF_CLUBS.id);
      expect(state.turn).to.eq(1);
    });
  });

  describe('Re-opening priority', () => {
    it('Asks p0 then p1 after p2 counters, and never asks p2 to counter their own Two', () => {
      let state = castState({ twosInHand: [ [], [ Card.TWO_OF_HEARTS ], [ Card.TWO_OF_DIAMONDS ] ] });
      state = play(state, decline, 1);
      state = play(state, counter(Card.TWO_OF_DIAMONDS), 2);
      expect(state.phase).to.eq(GamePhase.COUNTERING);
      expect(getActivePlayerPNum(state)).to.eq(0);
      // p1 holds a Two but must wait for p0
      expectRejected(state, counter(Card.TWO_OF_HEARTS), 1);
      expectRejected(state, decline, 1);
      expectRejected(state, decline, 2);

      state = play(state, decline, 0);
      expect(getActivePlayerPNum(state)).to.eq(1);
      expectRejected(state, decline, 1);
      expectRejected(state, decline, 2);
      expectRejected(state, resolve, 2);

      // p1's decline is the last: one Two on the stack, so the Ace fizzles
      state = play(state, resolve, 1);
      expect(state.moveType).to.eq(MoveType.FIZZLE);
      expect(state.phase).to.eq(GamePhase.MAIN);
      expect(state.scrap.map(({ id }) => id)).to.include.members([ Card.ACE_OF_CLUBS.id, Card.TWO_OF_DIAMONDS.id ]);
    });

    it('Clears earlier declines when the stack grows', () => {
      let state = castState({ twosInHand: [ [ Card.TWO_OF_CLUBS ], [], [ Card.TWO_OF_DIAMONDS ] ] });
      state = play(state, decline, 1);
      state = play(state, counter(Card.TWO_OF_DIAMONDS), 2);
      state = play(state, counter(Card.TWO_OF_CLUBS), 0);
      // p0 counters back, so p1 is asked again despite having declined, and p2 after them
      expect(counterPriority(state)).to.deep.equal({ pNum: 1, isLast: false });
      state = play(state, decline, 1);
      expect(counterPriority(state)).to.deep.equal({ pNum: 2, isLast: true });

      // Two Twos on the stack, so the Ace resolves
      state = play(state, resolve, 2);
      expect(state.moveType).to.eq(MoveType.RESOLVE);
      expect(state.resolved.id).to.eq(Card.ACE_OF_CLUBS.id);
    });

    it('Lets a player who declined counter once the stack grows', () => {
      let state = castState({ twosInHand: [ [], [ Card.TWO_OF_HEARTS ], [ Card.TWO_OF_DIAMONDS ] ] });
      state = play(state, decline, 1);
      state = play(state, counter(Card.TWO_OF_DIAMONDS), 2);
      state = play(state, decline, 0);
      state = play(state, counter(Card.TWO_OF_HEARTS), 1);
      expect(state.twos.map(({ owner }) => owner)).to.deep.equal([ 2, 1 ]);
      expect(counterPriority(state)).to.deep.equal({ pNum: 2, isLast: false });
    });
  });

  describe('Two players', () => {
    // The rule this replaces: p0 holds priority when it is their turn and the Twos are odd, or the
    // other way round
    const twosParity = (state) => ((state.turn % 2 === 0) !== (state.twos.length % 2 === 0) ? 0 : 1);

    // Every legacy shape: either player casts, then up to three Twos alternate from the other player.
    // The last mover is the caster, or whoever played the last Two
    const shapes = [ 0, 1 ].flatMap((turn) => [ 0, 1, 2, 3 ].map((numTwos) => {
      const twos = [ Card.TWO_OF_CLUBS, Card.TWO_OF_DIAMONDS, Card.TWO_OF_HEARTS ]
        .slice(0, numTwos)
        .map((card, i) => owned(card, (turn + i + 1) % 2));
      const base = castState();
      return {
        ...base,
        players: base.players.slice(0, 2),
        turn,
        twos,
        playedBy: twos.at(-1)?.owner ?? turn,
      };
    }));

    it('Gives the same player priority as twos parity, who is always last in line', () => {
      shapes.forEach((state) => {
        expect(getActivePlayerPNum(state)).to.eq(twosParity(state));
        expect(counterPriority(state).isLast).to.eq(true);
      });
    });

    it('Rejects every decline, and accepts a resolve from the player with priority', () => {
      shapes.forEach((state) => {
        const active = twosParity(state);
        expectRejected(state, decline, active, STANDARD);
        expectRejected(state, decline, (active + 1) % 2, STANDARD);
        expectRejected(state, resolve, (active + 1) % 2, STANDARD);
        expect(() => moves.resolve.validate(state, resolve, active, [], STANDARD)).not.to.throw();
      });
    });
  });
});
