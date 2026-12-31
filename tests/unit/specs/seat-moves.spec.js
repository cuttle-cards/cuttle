import { describe, it, expect } from 'vitest';
import {
  cardLocations,
  diffMoves,
  Pile,
  scuttledFrom,
  SLIDE_DISTANCE,
  slideToward,
} from '@/routes/game/three-player/seatMoves';

const UP = -SLIDE_DISTANCE;
const DOWN = SLIDE_DISTANCE;

function seat(pNum, { hand = [], points = [], faceCards = [] } = {}) {
  return { pNum, hand, points, faceCards };
}

describe('Seat moves', () => {
  describe('cardLocations', () => {
    it('places every card that has an id, with jacks at the seat whose point card they sit on', () => {
      const players = [
        seat(0, { hand: [ { id: 1 }, { isHidden: true } ], faceCards: [ { id: 2 } ] }),
        seat(1, { points: [ { id: 3, attachments: [ { id: 4 } ] } ] }),
        seat(2),
      ];
      const locations = cardLocations(players, [ { id: 5 } ], [ { id: 6 }, { isHidden: true } ]);
      expect(Object.fromEntries(locations)).toEqual({
        1: 0,
        2: 0,
        3: 1,
        4: 1,
        5: Pile.SCRAP,
        6: Pile.DECK,
      });
    });

    it('places jokers at the seat whose Royal they sit on, so a stolen King and its jokers move together', () => {
      const before = cardLocations([
        seat(0, { faceCards: [ { id: 'KH', attachments: [] } ] }),
        seat(1, { hand: [ { id: 'XR' } ] }),
        seat(2),
      ]);
      const after = cardLocations([
        seat(0),
        seat(1, { faceCards: [ { id: 'KH', attachments: [ { id: 'XR' } ] } ] }),
        seat(2),
      ]);
      expect(Object.fromEntries(after)).toEqual({ KH: 1, XR: 1 });
      // The joker stays with its seat, from hand to field; only the King changes seats
      expect(Object.fromEntries(diffMoves(before, after))).toEqual({ KH: { from: 0, to: 1 } });
    });
  });

  describe('diffMoves', () => {
    const before = cardLocations([
      seat(0, { hand: [ { id: 1 } ] }),
      seat(1, { points: [ { id: 10 } ], faceCards: [ { id: 11 } ] }),
      seat(2, { points: [ { id: 20 } ] }),
    ]);

    it('finds a stolen point card moving between seats', () => {
      const after = cardLocations([
        seat(0, { hand: [ { id: 1 } ] }),
        seat(1, { faceCards: [ { id: 11 } ] }),
        seat(2, { points: [ { id: 20 }, { id: 10, attachments: [ { id: 30 } ] } ] }),
      ]);
      const moves = diffMoves(before, after, { lastEventChange: 'jack' });
      expect(moves.get('10')).toEqual({ from: 1, to: 2 });
      // The jack came from a hand nobody could see
      expect(moves.has('30')).toBe(false);
    });

    it('finds cards moving both ways at once, as a Six can send them', () => {
      const after = cardLocations([
        seat(0, { hand: [ { id: 1 } ] }),
        seat(1, { points: [ { id: 20 } ] }),
        seat(2, { points: [ { id: 10 } ] }),
      ], [ { id: 11 } ]);
      const moves = diffMoves(before, after, { lastEventChange: 'resolve' });
      expect(moves.get('10')).toEqual({ from: 1, to: 2 });
      expect(moves.get('20')).toEqual({ from: 2, to: 1 });
      expect(moves.get('11')).toEqual({ from: 1, to: Pile.SCRAP });
    });

    it('sends the topdecked card to the deck', () => {
      const after = cardLocations([
        seat(0, { hand: [ { id: 1 } ] }),
        seat(1, { points: [ { id: 10 } ] }),
        seat(2, { points: [ { id: 20 } ] }),
      ]);
      const moves = diffMoves(before, after, { topdeckedCardId: 11 });
      expect(moves.get('11')).toEqual({ from: 1, to: Pile.DECK });
    });

    it('brings a card new to the board off the deck during a Seven', () => {
      const after = cardLocations([
        seat(0, { hand: [ { id: 1 } ], points: [ { id: 40 } ] }),
        seat(1, { points: [ { id: 10 } ], faceCards: [ { id: 11 } ] }),
        seat(2, { points: [ { id: 20 } ] }),
      ]);
      expect(diffMoves(before, after, { lastEventChange: 'sevenPoints' }).get('40')).toEqual({
        from: Pile.DECK,
        to: 0,
      });
      expect(diffMoves(before, after, { lastEventChange: 'points' }).has('40')).toBe(false);
    });

    it('leaves out cards that stay with their seat, and cards that vanish from sight', () => {
      const after = cardLocations([
        seat(0, { points: [ { id: 1 } ] }),
        seat(1, { faceCards: [ { id: 11 } ] }),
        seat(2, { points: [ { id: 20 } ] }),
      ]);
      const moves = diffMoves(before, after);
      expect(moves.has('1')).toBe(false);
      expect(moves.has('10')).toBe(false);
    });

    it('sends discards to the scrap', () => {
      const withDiscards = cardLocations([ seat(0), seat(1, { hand: [ { id: 50 }, { id: 51 } ] }), seat(2) ]);
      const after = cardLocations([ seat(0), seat(1), seat(2) ], [ { id: 50 }, { id: 51 } ]);
      const moves = diffMoves(withDiscards, after, { lastEventChange: 'resolve' });
      expect(moves.get('50')).toEqual({ from: 1, to: Pile.SCRAP });
      expect(moves.get('51')).toEqual({ from: 1, to: Pile.SCRAP });
    });
  });

  describe('slideToward', () => {
    // Viewed from p0: p1 is the next seat (top strip), p2 the previous seat (middle strip)
    it('slides down from the top strip toward the middle strip and you', () => {
      expect(slideToward(1, 2, 0, 3)).toEqual({ x: 0, y: DOWN });
      expect(slideToward(1, 0, 0, 3)).toEqual({ x: 0, y: DOWN });
      expect(slideToward(2, 0, 0, 3)).toEqual({ x: 0, y: DOWN });
    });

    it('slides up from you and the middle strip toward the top strip', () => {
      expect(slideToward(0, 1, 0, 3)).toEqual({ x: 0, y: UP });
      expect(slideToward(2, 1, 0, 3)).toEqual({ x: 0, y: UP });
      expect(slideToward(0, 2, 0, 3)).toEqual({ x: 0, y: UP });
    });

    it('heads for the deck on the left and the scrap on the right, from every seat', () => {
      expect(slideToward(1, Pile.DECK, 0, 3)).toEqual({ x: -SLIDE_DISTANCE, y: DOWN });
      expect(slideToward(2, Pile.DECK, 0, 3)).toEqual({ x: -SLIDE_DISTANCE, y: DOWN });
      expect(slideToward(0, Pile.DECK, 0, 3)).toEqual({ x: -SLIDE_DISTANCE, y: UP });
      expect(slideToward(1, Pile.SCRAP, 0, 3)).toEqual({ x: SLIDE_DISTANCE, y: DOWN });
      expect(slideToward(0, Pile.SCRAP, 0, 3)).toEqual({ x: SLIDE_DISTANCE, y: UP });
    });

    it('heads right for either pile when they sit beside your panel', () => {
      [ Pile.DECK, Pile.SCRAP ].forEach((pile) => {
        expect(slideToward(1, pile, 0, 3, true)).toEqual({ x: SLIDE_DISTANCE, y: DOWN });
        expect(slideToward(2, pile, 0, 3, true)).toEqual({ x: SLIDE_DISTANCE, y: DOWN });
        expect(slideToward(0, pile, 0, 3, true)).toEqual({ x: SLIDE_DISTANCE, y: 0 });
      });
    });

    it('follows the seat the board is viewed from', () => {
      // From p1, p2 is the next seat on top and p0 the previous seat in the middle
      expect(slideToward(2, 0, 1, 3)).toEqual({ x: 0, y: DOWN });
      expect(slideToward(0, 2, 1, 3)).toEqual({ x: 0, y: UP });
      expect(slideToward(0, 1, 1, 3)).toEqual({ x: 0, y: DOWN });
    });

    it('has no direction within one seat', () => {
      expect(slideToward(2, 2, 0, 3)).toBeNull();
    });
  });

  describe('scuttledFrom', () => {
    it('slides the scuttler in from the scuttling seat\'s side', () => {
      // Viewed from p0: you scuttle either opponent from below
      expect(scuttledFrom(0, 1, 0, 3)).toBe('below');
      expect(scuttledFrom(0, 2, 0, 3)).toBe('below');
      // An opponent scuttles you from above
      expect(scuttledFrom(1, 0, 0, 3)).toBe('above');
      // The top strip scuttles the middle one from above, and the middle one scuttles the top from below
      expect(scuttledFrom(1, 2, 0, 3)).toBe('above');
      expect(scuttledFrom(2, 1, 0, 3)).toBe('below');
    });
  });
});
