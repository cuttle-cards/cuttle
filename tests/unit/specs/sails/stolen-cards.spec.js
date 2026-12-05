import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import DeckIds from '../../../../utils/DeckIds.json';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import TargetType from '../../../../utils/TargetType.json';
import { STANDARD } from '../../../../utils/variants';

// A card on the field with its owner and stealers, bottom to top
const owned = (card, owner, ...attachments) => ({ ...card, owner, attachments });

// A synthetic three-player state. At two players, parity and stored ownership agree in every
// configuration, so only a third player can tell the fix from the bug. Every card not placed on the
// field, in the scrap or as the one-off goes in the deck, so the result passes validateGamestate
function threePlayerState({ points = [ [], [], [] ], faceCards = [ [], [], [] ], ...overrides }) {
  const state = {
    gameId: 1,
    playedBy: 0,
    moveType: MoveType.RESOLVE,
    turn: 0,
    phase: GamePhase.COUNTERING,
    players: points.map((playerPoints, pNum) => ({
      hand: [],
      points: playerPoints,
      faceCards: faceCards[pNum],
    })),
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
  const placed = [
    ...state.players.flatMap((player) => [ ...player.points, ...player.faceCards ])
      .flatMap((card) => [ card, ...card.attachments ]),
    ...(state.oneOff ? [ state.oneOff ] : []),
  ].map(({ id }) => id);
  state.deck = DeckIds.filter((id) => !placed.includes(id))
    .map((id) => sails.helpers.gameStates.convertStrToCard(id));
  return state;
}

const idsOf = (cards) => cards.map(({ id }) => id);

describe('Returning stolen cards by stored owner', () => {
  let resolve, validateGamestate;
  beforeAll(() => {
    ({ moves: { resolve } } = sails.helpers.gameStates);
    // Every state here is dealt from the standard 52-card deck
    validateGamestate = (state) => sails.helpers.gameStates.validateGamestate(state, STANDARD);
  });

  describe('Six', () => {
    // p0's ten of hearts jacked by p1, and p0's ten of clubs jacked by p1 then p2
    const stolenPoints = () => [
      [ owned(Card.FIVE_OF_CLUBS, 0) ],
      [ owned(Card.TEN_OF_HEARTS, 0, owned(Card.JACK_OF_DIAMONDS, 1)), owned(Card.NINE_OF_DIAMONDS, 1) ],
      [
        owned(Card.TEN_OF_CLUBS, 0, owned(Card.JACK_OF_HEARTS, 1), owned(Card.JACK_OF_SPADES, 2)),
        owned(Card.SEVEN_OF_HEARTS, 2),
      ],
    ];
    const faceCards = () => [ [ owned(Card.KING_OF_CLUBS, 0) ], [], [ owned(Card.QUEEN_OF_HEARTS, 2) ] ];

    it('Returns every stolen point card to its original owner', () => {
      const state = threePlayerState({ points: stolenPoints(), faceCards: faceCards(), oneOff: Card.SIX_OF_SPADES });
      const result = resolve.six(state);

      expect(idsOf(result.players[0].points).sort()).to.deep.eq([ '5C', 'TC', 'TH' ]);
      expect(idsOf(result.players[1].points)).to.deep.eq([ '9D' ]);
      expect(idsOf(result.players[2].points)).to.deep.eq([ '7H' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Scraps every face card and every jack', () => {
      const state = threePlayerState({ points: stolenPoints(), faceCards: faceCards(), oneOff: Card.SIX_OF_SPADES });
      const result = resolve.six(state);

      result.players.forEach(({ faceCards, points }) => {
        expect(faceCards).to.deep.eq([]);
        points.forEach(({ attachments }) => expect(attachments).to.deep.eq([]));
      });
      expect(idsOf(result.scrap).sort()).to.deep.eq([ 'JD', 'JH', 'JS', 'KC', 'QH' ]);
    });
  });

  describe('Ace', () => {
    it('Scraps every point card and its jacks, whoever owns them', () => {
      const state = threePlayerState({
        points: [
          [ owned(Card.FIVE_OF_CLUBS, 0) ],
          [ owned(Card.TEN_OF_HEARTS, 0, owned(Card.JACK_OF_DIAMONDS, 1)) ],
          [ owned(Card.TEN_OF_CLUBS, 0, owned(Card.JACK_OF_HEARTS, 1), owned(Card.JACK_OF_SPADES, 2)) ],
        ],
        faceCards: [ [ owned(Card.KING_OF_CLUBS, 0) ], [], [] ],
        oneOff: Card.ACE_OF_SPADES,
      });
      const result = resolve.ace(state);

      result.players.forEach(({ points }) => expect(points).to.deep.eq([]));
      expect(idsOf(result.players[0].faceCards)).to.deep.eq([ 'KC' ]);
      expect(idsOf(result.scrap).sort()).to.deep.eq([ '5C', 'JD', 'JH', 'JS', 'TC', 'TH' ]);
      expect(() => validateGamestate(result)).not.toThrow();
    });
  });

  // The jack-target branches of the nine and the two, cast by p0 at the stack p2 holds
  describe.each([
    { name: 'Nine', oneOff: Card.NINE_OF_CLUBS, removedJackIn: (result) => result.deck[0] },
    { name: 'Two', oneOff: Card.TWO_OF_CLUBS, removedJackIn: (result) => result.scrap.at(-1) },
  ])('$name on a jack', ({ name, oneOff, removedJackIn }) => {
    const resolveOneOff = (state) => resolve[name.toLowerCase()](state);

    it('Reverts control to the next stealer down', () => {
      // p0's ten of hearts, jacked by p1 then p2
      const state = threePlayerState({
        points: [
          [],
          [],
          [ owned(Card.TEN_OF_HEARTS, 0, owned(Card.JACK_OF_DIAMONDS, 1), owned(Card.JACK_OF_SPADES, 2)) ],
        ],
        oneOff,
        oneOffTarget: owned(Card.JACK_OF_SPADES, 2),
        oneOffTargetType: TargetType.jack,
        oneOffTargetPNum: 2,
        playedBy: 2,
      });
      const result = resolveOneOff(state);

      expect(result.players[0].points).to.deep.eq([]);
      expect(result.players[2].points).to.deep.eq([]);
      const [ tenOfHearts ] = result.players[1].points;
      expect(tenOfHearts.id).to.eq('TH');
      expect(idsOf(tenOfHearts.attachments)).to.deep.eq([ 'JD' ]);
      expect(removedJackIn(result).id).to.eq('JS');
      expect(() => validateGamestate(result)).not.toThrow();
    });

    it('Returns a card with no stealers left to its owner', () => {
      // p0's ten of hearts, jacked by p2
      const state = threePlayerState({
        points: [ [], [], [ owned(Card.TEN_OF_HEARTS, 0, owned(Card.JACK_OF_SPADES, 2)) ] ],
        oneOff,
        oneOffTarget: owned(Card.JACK_OF_SPADES, 2),
        oneOffTargetType: TargetType.jack,
        oneOffTargetPNum: 2,
        playedBy: 2,
      });
      const result = resolveOneOff(state);

      expect(result.players[0].points).to.deep.eq([ owned(Card.TEN_OF_HEARTS, 0) ]);
      expect(result.players[2].points).to.deep.eq([]);
      expect(() => validateGamestate(result)).not.toThrow();
    });
  });
});
