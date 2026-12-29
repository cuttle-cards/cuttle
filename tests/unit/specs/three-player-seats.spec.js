import { describe, it, expect } from 'vitest';
import {
  SeatRole,
  SEAT_COLORS,
  seatRole,
  seatColor,
  TurnStatus,
  turnStatusOf,
  kingCount,
  initialOf,
  knownByMark,
  stackOwnerMarks,
  StackOwnership,
  stackOrder,
  hasGlasses,
  isTargetable,
  stealTargetIds,
  topStealerIds,
} from '@/routes/game/three-player/seats';

describe('Three-player seats', () => {
  describe('seatRole', () => {
    it('names each seat relative to the viewer, clockwise', () => {
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 0, 3))).toEqual([ SeatRole.YOU, SeatRole.NEXT, SeatRole.PREV ]);
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 1, 3))).toEqual([ SeatRole.PREV, SeatRole.YOU, SeatRole.NEXT ]);
      expect([ 0, 1, 2 ].map((pNum) => seatRole(pNum, 2, 3))).toEqual([ SeatRole.NEXT, SeatRole.PREV, SeatRole.YOU ]);
    });
  });

  describe('turnStatusOf', () => {
    it('names each seat relative to the one whose turn it is', () => {
      const statusesOnTurn = (turnPNum) => [ 0, 1, 2 ].map((pNum) => turnStatusOf(pNum, turnPNum, 3));
      expect(statusesOnTurn(0)).toEqual([ TurnStatus.CURRENT, TurnStatus.NEXT, TurnStatus.PREV ]);
      expect(statusesOnTurn(1)).toEqual([ TurnStatus.PREV, TurnStatus.CURRENT, TurnStatus.NEXT ]);
      expect(statusesOnTurn(2)).toEqual([ TurnStatus.NEXT, TurnStatus.PREV, TurnStatus.CURRENT ]);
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

  describe('initialOf', () => {
    it('capitalises the first letter of the username', () => {
      expect(initialOf('ben')).toBe('B');
      expect(initialOf('Ана')).toBe('А');
    });

    it('falls back to a question mark without a username', () => {
      expect(initialOf('')).toBe('?');
      expect(initialOf(undefined)).toBe('?');
    });
  });

  describe('knownByMark', () => {
    const usernameOf = (pNum) => [ 'ana', 'ben', 'cy' ][pNum];

    it('marks a card with the player who knows it, in their colour from the viewer\'s seat', () => {
      expect(knownByMark({ knownBy: [ 2 ] }, 0, 3, usernameOf)).toEqual({
        pNum: 2,
        initial: 'C',
        color: SEAT_COLORS[SeatRole.PREV],
        name: 'cy',
      });
      // The same player is the next seat from seat 1
      expect(knownByMark({ knownBy: [ 2 ] }, 1, 3, usernameOf).color).toBe(SEAT_COLORS[SeatRole.NEXT]);
    });

    it('colours a mark for the watched seat itself pink, as a spectator sees an opponent\'s card', () => {
      expect(knownByMark({ knownBy: [ 0 ] }, 0, 3, usernameOf).color).toBe(SEAT_COLORS[SeatRole.YOU]);
    });

    it('gives no mark to a card nobody privately knows', () => {
      expect(knownByMark({}, 0, 3, usernameOf)).toBeNull();
      expect(knownByMark({ knownBy: [] }, 0, 3, usernameOf)).toBeNull();
      expect(knownByMark(null, 0, 3, usernameOf)).toBeNull();
    });

    it('leaves a card everyone knows to the eye', () => {
      expect(knownByMark({ knownBy: [ 1 ], isRevealed: true }, 0, 3, usernameOf)).toBeNull();
    });
  });

  describe('stackOwnerMarks', () => {
    const usernameOf = (pNum) => [ 'ana', 'ben', 'cy' ][pNum];

    it('marks every card in a stack but the top one with its owner, in their colour from the viewer\'s seat', () => {
      const ten = {
        id: 'TH',
        owner: 0,
        attachments: [ { id: 'JC', owner: 2 }, { id: 'XR', owner: 1 } ],
      };
      expect([ ...stackOwnerMarks(ten, 1, 3, usernameOf) ]).toEqual([
        [ 'TH', { pNum: 0, initial: 'A', color: SEAT_COLORS[SeatRole.PREV], name: 'ana' } ],
        [ 'JC', { pNum: 2, initial: 'C', color: SEAT_COLORS[SeatRole.NEXT], name: 'cy' } ],
      ]);
    });

    it('gives no mark to a card nobody has stolen', () => {
      expect(stackOwnerMarks({ id: 'TH', owner: 0, attachments: [] }, 0, 3, usernameOf).size).toBe(0);
      expect(stackOwnerMarks({ id: 'TH', owner: 0 }, 0, 3, usernameOf).size).toBe(0);
    });

    it('skips a stacked card whose owner isn\'t recorded', () => {
      expect(stackOwnerMarks({ id: 'TH', owner: null, attachments: [ { id: 'JC' } ] }, 0, 3, usernameOf).size).toBe(0);
    });
  });

  describe('stackOrder', () => {
    const usernameOf = (pNum) => [ 'ana', 'ben', 'cy' ][pNum];
    const jack = { id: 'JC', owner: 2 };
    const joker = { id: 'XR', owner: 0 };
    const topJack = { id: 'JS', owner: 1 };
    const summary = (base, isPoints) =>
      stackOrder(base, isPoints, 0, 3, usernameOf)
        .map(({ card, ownership, owner }) => [ card.id, ownership, owner.name ]);

    it('lists a point card\'s stack from the top down, its base last, which a Six returns', () => {
      expect(summary({ id: 'TH', owner: 0, attachments: [ jack, joker, topJack ] }, true)).toEqual([
        [ 'JS', StackOwnership.NOW, 'ben' ],
        [ 'XR', StackOwnership.NEXT, 'ana' ],
        [ 'JC', StackOwnership.THEN, 'cy' ],
        [ 'TH', StackOwnership.ALL_SCRAPPED, 'ana' ],
      ]);
    });

    it('never returns a Royal all at once, since a Six scraps it with its jokers', () => {
      const attachments = [ { id: 'XB', owner: 2 }, { id: 'XR', owner: 1 } ];
      expect(summary({ id: 'KS', owner: 0, attachments }, false).at(-1)).toEqual([ 'KS', StackOwnership.THEN, 'ana' ]);
    });

    it('puts the base next under a single stealer', () => {
      expect(summary({ id: 'TH', owner: 0, attachments: [ jack ] }, true)).toEqual([
        [ 'JC', StackOwnership.NOW, 'cy' ],
        [ 'TH', StackOwnership.NEXT, 'ana' ],
      ]);
    });
  });

  describe('hasGlasses', () => {
    const eight = { id: '8S', rank: 8 };

    it('is true for an Eight among the Royals', () => {
      expect(hasGlasses({ faceCards: [ { id: 'QH', rank: 12 }, eight ] })).toBe(true);
    });

    it('is false without an Eight, or for a missing player', () => {
      expect(hasGlasses({ faceCards: [ { id: 'QH', rank: 12 } ] })).toBe(false);
      expect(hasGlasses(null)).toBe(false);
    });

    it('ignores an Eight a Nine is putting on top of the deck', () => {
      expect(hasGlasses({ faceCards: [ eight ] }, '8S')).toBe(false);
    });
  });

  describe('stacks', () => {
    const jack = { id: 'JC', rank: 11 };
    const joker = { id: 'XR', rank: 14 };
    const otherJoker = { id: 'XB', rank: 14 };
    // A Ten stolen by a jack, then by a joker; and a King stolen by the other joker
    const ten = { id: 'TH', rank: 10, attachments: [ jack, joker ] };
    const king = { id: 'KS', rank: 13, attachments: [ otherJoker ] };
    const field = { points: [ ten ], faceCards: [ king ] };
    // Only a stealer's rank matters to what it can steal
    const aJoker = { rank: 14 };

    it('finds the top stealer of each stack, on points and Royals', () => {
      expect(topStealerIds(field)).toEqual([ 'XR', 'XB' ]);
      expect(topStealerIds(null)).toEqual([]);
    });

    it('targets only the top stealer of a stack, and any Royal base', () => {
      expect(isTargetable(field, joker)).toBe(true);
      expect(isTargetable(field, jack)).toBe(false);
      expect(isTargetable(field, king)).toBe(true);
    });

    it('lets one Queen be targeted alone, even past a joker on her, and two protect everything', () => {
      const queen = { id: 'QD', rank: 12, attachments: [ joker ] };
      const thief = { points: [], faceCards: [ queen ] };
      expect(isTargetable(thief, queen)).toBe(true);
      // The joker tops her stack, but only the Queen herself can be targeted
      expect(isTargetable(thief, joker)).toBe(false);
      expect(stealTargetIds(thief, aJoker)).toEqual([ 'QD' ]);

      const twoQueens = { points: [], faceCards: [ queen, { id: 'QC', rank: 12, attachments: [] } ] };
      expect(stealTargetIds(twoQueens, aJoker)).toEqual([]);
    });

    it('steals point cards with a jack, and Royals or top stealers with a joker', () => {
      expect(stealTargetIds(field, jack)).toEqual([ 'TH' ]);
      expect(stealTargetIds(field, aJoker)).toEqual([ 'KS', 'XR', 'XB' ]);
    });
  });
});
