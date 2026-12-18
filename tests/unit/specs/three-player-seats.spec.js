import { describe, it, expect } from 'vitest';
import { SeatRole, SEAT_COLORS, seatRole, seatColor, kingCount } from '@/routes/game/three-player/seats';

describe('Three-player seats', () => {
  describe('seatRole', () => {
    it('names each seat relative to the viewer, clockwise', () => {
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 0, 3))).toEqual([ SeatRole.YOU, SeatRole.NEXT, SeatRole.PREV ]);
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 1, 3))).toEqual([ SeatRole.PREV, SeatRole.YOU, SeatRole.NEXT ]);
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 2, 3))).toEqual([ SeatRole.NEXT, SeatRole.PREV, SeatRole.YOU ]);
    });
  });

  describe('seatColor', () => {
    it('colours you pink, the next seat cyan and the previous seat violet, from any seat', () => {
      [ 0, 1, 2 ].forEach((viewer) => {
        expect(seatColor(viewer, viewer, 3)).toBe('#E1306C');
        expect(seatColor((viewer + 1) % 3, viewer, 3)).toBe('#4DD0E1');
        expect(seatColor((viewer + 2) % 3, viewer, 3)).toBe('#C5A3FF');
      });
    });

    it('gives the same player a different colour from a different seat', () => {
      expect(seatColor(1, 0, 3)).toBe(SEAT_COLORS[SeatRole.NEXT]);
      expect(seatColor(1, 2, 3)).toBe(SEAT_COLORS[SeatRole.PREV]);
    });
  });

  describe('kingCount', () => {
    it('counts only Kings among the Royals', () => {
      const faceCards = [ { rank: 13 }, { rank: 12 }, { rank: 13 }, { rank: 8 } ];
      expect(kingCount({ faceCards })).toBe(2);
    });

    it('is zero for a missing player', () => {
      expect(kingCount(null)).toBe(0);
    });
  });
});
