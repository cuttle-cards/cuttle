import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import { STANDARD, CUTTHROAT } from '../../../../utils/variants';

// A card carrying its owner, as unpacking fills it in, so a Two played from a hand owns its place in the twos
const owned = (card, owner) => ({ ...card, owner });

// Each player's hand, points and face cards, by pNum
const seats = (playerCount, boards) =>
  Array.from({ length: playerCount }, (_, pNum) => {
    const { hand = [], points = [], faceCards = [] } = boards[pNum] ?? {};
    return {
      hand: hand.map((card) => owned(card, pNum)),
      points: points.map((card) => owned(card, pNum)),
      faceCards: faceCards.map((card) => owned(card, pNum)),
      seenCards: [],
    };
  });

// The deal of a game whose seats hold boards, p0 to act on turn 0. The last seat deals
const dealt = (playerCount, boards, { scrap = [] } = {}) => ({
  gameId: 1,
  playedBy: playerCount - 1,
  moveType: MoveType.DEAL,
  turn: 0,
  phase: GamePhase.MAIN,
  players: seats(playerCount, boards),
  deck: [ Card.ACE_OF_SPADES, Card.THREE_OF_SPADES, Card.FIVE_OF_SPADES ],
  scrap,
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
});

const usernames = { p0: { username: 'p0' }, p1: { username: 'p1' }, p2: { username: 'p2' } };

const decline = [ { moveType: MoveType.DECLINE_COUNTER }, 1 ];
const resolveBy = (pNum) => [ { moveType: MoveType.RESOLVE }, pNum ];

describe('Game log', () => {
  let gameStates;
  beforeAll(() => {
    ({ gameStates } = sails.helpers);
  });

  /**
   * The log of a game dealt as initial, then played through moves ([ body, pNum ] pairs), each
   * validated and executed as move.js does, and every state packed into the row it saves
   */
  const logOf = (initial, moves) => {
    const playerCount = initial.players.length;
    const ruleSet = playerCount === 3 ? CUTTHROAT : STANDARD;
    const states = moves.reduce(
      (played, [ body, pNum ]) => {
        const move = gameStates.moves[body.moveType];
        move.validate(played.at(-1), body, pNum, [], ruleSet);
        return [ ...played, move.execute(played.at(-1), body, pNum, [], ruleSet) ];
      },
      [ initial ],
    );
    return gameStates.getLog({
      ...usernames,
      playerCount,
      rulesVersion: '6.0.0',
      gameStates: states.map((state) => gameStates.packGamestate(state)),
    });
  };

  describe('At three players, names the player each move hit', () => {
    it('Names who goes first after the deal', () => {
      expect(logOf(dealt(3, []), [])).to.deep.eq([ 'p2 dealt; p0 will go first' ]);
    });

    it('Names whose point card a jack stole', () => {
      const initial = dealt(3, { 0: { hand: [ Card.JACK_OF_CLUBS ] }, 2: { points: [ Card.TEN_OF_HEARTS ] } });
      const log = logOf(initial, [ [ { moveType: MoveType.JACK, cardId: 'JC', targetId: 'TH' }, 0 ] ]);
      expect(log.at(-1)).to.eq('p0 stole p2\'s 10♥️ with the J♣️.');
    });

    it('Names whose point card was scuttled', () => {
      const initial = dealt(3, { 0: { hand: [ Card.TEN_OF_SPADES ] }, 2: { points: [ Card.NINE_OF_HEARTS ] } });
      const log = logOf(initial, [ [ { moveType: MoveType.SCUTTLE, cardId: 'TS', targetId: '9H' }, 0 ] ]);
      expect(log.at(-1)).to.match(/^p0 scuttled p2's 9♥️\s+with the 10♠️\.$/);
    });

    it('Names whose card each counter answered', () => {
      const initial = dealt(3, {
        0: { hand: [ Card.TWO_OF_CLUBS, Card.TWO_OF_HEARTS ] },
        2: { hand: [ Card.TWO_OF_DIAMONDS ], faceCards: [ Card.KING_OF_HEARTS ] },
      });
      const log = logOf(initial, [
        [ { moveType: MoveType.ONE_OFF, cardId: '2C', targetId: 'KH' }, 0 ],
        decline,
        [ { moveType: MoveType.COUNTER, cardId: '2D' }, 2 ],
        [ { moveType: MoveType.COUNTER, cardId: '2H' }, 0 ],
      ]);
      expect(log.slice(-3)).to.deep.eq([
        'p1 declined to counter.',
        'p2 played the 2♦️ to counter p0\'s 2♣️.',
        'p0 played the 2♥️ to counter p2\'s 2♦️.',
      ]);
    });

    it('Names the four\'s victim when someone else resolves it', () => {
      const initial = dealt(3, {
        0: { hand: [ Card.FOUR_OF_CLUBS ] },
        1: { hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS ] },
      });
      const log = logOf(initial, [
        [ { moveType: MoveType.ONE_OFF, cardId: '4C', targetPNum: 1 }, 0 ],
        decline,
        resolveBy(2),
      ]);
      expect(log.at(-1)).to.eq('The 4♣️ one-off resolves, discarding the A♥️ and the 10♥️ from p1\'s hand.');
    });

    it('Names the four\'s victim through its reveal and discard', () => {
      const initial = dealt(3, {
        0: { hand: [ Card.FOUR_OF_CLUBS ] },
        1: { hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS, Card.KING_OF_SPADES, Card.THREE_OF_DIAMONDS ] },
      });
      const log = logOf(initial, [
        [ { moveType: MoveType.ONE_OFF, cardId: '4C', targetPNum: 1 }, 0 ],
        decline,
        resolveBy(2),
        [ { moveType: MoveType.REVEAL_FOUR, fourRevealedCards: [ 'AH', 'TH', 'KS' ] }, 1 ],
        [ { moveType: MoveType.DISCARD_FOUR, discardedCards: [ 'AH', 'KS' ] }, 0 ],
      ]);
      expect(log.slice(-3)).to.deep.eq([
        'The 4♣️ one-off resolves; p1 must reveal three cards from their hand.',
        'p1 revealed the A♥️, the 10♥️, and the K♠️.',
        'p0 chose the A♥️ and the K♠️ for p1 to discard.',
      ]);
    });

    it('Names the four\'s victim when the discard is chosen for the last seat', () => {
      const initial = dealt(3, {
        0: { hand: [ Card.FOUR_OF_CLUBS ] },
        2: { hand: [ Card.ACE_OF_HEARTS, Card.TEN_OF_HEARTS, Card.KING_OF_SPADES ] },
      });
      const log = logOf(initial, [
        [ { moveType: MoveType.ONE_OFF, cardId: '4C', targetPNum: 2 }, 0 ],
        decline,
        resolveBy(2),
        [ { moveType: MoveType.DISCARD_FOUR, discardedCards: [ 'AH', 'KS' ] }, 0 ],
      ]);
      expect(log.at(-1)).to.eq('p0 chose the A♥️ and the K♠️ for p2 to discard.');
    });

    it('Names the three\'s caster as the one who draws from the scrap', () => {
      const initial = dealt(3, { 0: { hand: [ Card.THREE_OF_CLUBS ] } }, { scrap: [ Card.ACE_OF_DIAMONDS ] });
      const log = logOf(initial, [ [ { moveType: MoveType.ONE_OFF, cardId: '3C' }, 0 ], decline, resolveBy(2) ]);
      expect(log.at(-1)).to.eq(
        'The 3♣️ one-off resolves; p0 will draw one card of their choice from the Scrap pile.',
      );
    });

    it('Names the five\'s caster as the one who discards and draws', () => {
      const initial = dealt(3, { 0: { hand: [ Card.FIVE_OF_CLUBS, Card.ACE_OF_DIAMONDS ] } });
      const log = logOf(initial, [ [ { moveType: MoveType.ONE_OFF, cardId: '5C' }, 0 ], decline, resolveBy(2) ]);
      expect(log.at(-1)).to.eq('The 5♣️ one-off resolves; p0 must discard 1 card, and will draw up to 3.');
    });

    it('Names who requested the stalemate being answered', () => {
      const log = gameStates.getLog({
        ...usernames,
        playerCount: 3,
        gameStates: [
          { moveType: MoveType.STALEMATE_REQUEST, playedBy: 2, turn: 4 },
          { moveType: MoveType.STALEMATE_REJECT, playedBy: 0, turn: 4 },
        ],
      });
      expect(log).to.deep.eq([ 'p2 requested a stalemate', 'p0 rejected p2\'s offer for a stalemate' ]);
    });
  });

  describe('At two players, reads as before', () => {
    it('Names the opponent for each move that hits one', () => {
      const initial = dealt(2, {
        0: { hand: [ Card.JACK_OF_CLUBS, Card.TWO_OF_CLUBS, Card.TWO_OF_HEARTS ] },
        1: { hand: [ Card.TWO_OF_DIAMONDS ], points: [ Card.TEN_OF_HEARTS ], faceCards: [ Card.KING_OF_HEARTS ] },
      });
      expect(logOf(initial, [ [ { moveType: MoveType.JACK, cardId: 'JC', targetId: 'TH' }, 0 ] ])).to.deep.eq([
        'p1 dealt; p0 will go first',
        'p0 stole p1\'s 10♥️ with the J♣️.',
      ]);

      const counters = logOf(initial, [
        [ { moveType: MoveType.ONE_OFF, cardId: '2C', targetId: 'KH' }, 0 ],
        [ { moveType: MoveType.COUNTER, cardId: '2D' }, 1 ],
        [ { moveType: MoveType.COUNTER, cardId: '2H' }, 0 ],
      ]);
      expect(counters.slice(-2)).to.deep.eq([
        'p1 played the 2♦️ to counter p0\'s 2♣️.',
        'p0 played the 2♥️ to counter p1\'s 2♦️.',
      ]);
    });

    it('Names the opponent in legacy rows, which record no owners', () => {
      const log = gameStates.getLog({
        ...usernames,
        gameStates: [
          { moveType: MoveType.COUNTER, playedBy: 0, turn: 0, playedCard: '2H', targetCard: '2D', twos: [ '2D', '2H' ] },
          { moveType: MoveType.JACK, playedBy: 1, turn: 1, playedCard: 'JC', targetCard: 'TH', p1Points: [ 'TH(JC)' ], p1FaceCards: [] },
        ],
      });
      expect(log).to.deep.eq([
        'p0 played the 2♥️ to counter p1\'s 2♦️.',
        'p1 stole p0\'s 10♥️ with the J♣️.',
      ]);
    });
  });
});
