import { describe, it, expect, beforeAll } from 'vitest';
import { Card } from '../../fixtures/Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import STANDARD_JSON from '../../../../utils/variants/standard.json';
import { STANDARD, handLimit, pointsToWin } from '../../../../utils/variants';

// Rule sets that differ from the standard rules, so a test can tell a value read from the rule set
// apart from a hard-coded one
const HAND_LIMIT_SEVEN = { ...STANDARD, handLimit: 7 };
const SHORT_WIN_TABLE = { ...STANDARD, winThresholds: [ 14, 9, 5, 0 ] };

const withOwners = (state) => {
  state.players.forEach((player, pNum) => {
    [ 'hand', 'points', 'faceCards' ].forEach((column) => {
      player[column] = player[column].map((card) => ({ ...card, owner: card.owner ?? pNum }));
    });
  });
  return state;
};

// p0 holds seven cards, so drawing one more is over a hand limit of 7 but not of 8
function twoPlayerState(overrides = {}) {
  return withOwners({
    players: [
      {
        hand: [
          Card.ACE_OF_CLUBS, Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FOUR_OF_CLUBS,
          Card.FIVE_OF_CLUBS, Card.SIX_OF_CLUBS, Card.SEVEN_OF_CLUBS,
        ],
        points: [],
        faceCards: [],
      },
      {
        hand: [ Card.ACE_OF_DIAMONDS ],
        points: [],
        faceCards: [],
      },
    ],
    deck: [ Card.NINE_OF_SPADES, Card.QUEEN_OF_SPADES ],
    scrap: [],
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
    playedBy: 1,
    moveType: MoveType.DRAW,
    turn: 0,
    phase: GamePhase.MAIN,
    ...overrides,
  });
}

// p0 with the given points and Kings on the board
const scoredState = (points, kingCount) => {
  const kings = [ Card.KING_OF_CLUBS, Card.KING_OF_DIAMONDS, Card.KING_OF_HEARTS, Card.KING_OF_SPADES ];
  const state = twoPlayerState();
  state.players[0].points = points;
  state.players[0].faceCards = kings.slice(0, kingCount);
  return state;
};

describe('Variant-parameterized rule set config', () => {
  let gameStates;
  beforeAll(() => {
    ({ gameStates } = sails.helpers);
  });

  describe('Standard rule set', () => {
    it('Holds the two-player hand limit and win table', () => {
      expect(STANDARD.handLimit).to.eq(8);
      expect(STANDARD.winThresholds).to.deep.eq([ 21, 14, 10, 5, 0 ]);
    });

    it('Matches the JSON the client imports', () => {
      expect(STANDARD).to.deep.eq(STANDARD_JSON);
    });

    it('Is frozen, including the win table', () => {
      expect(Object.isFrozen(STANDARD)).to.eq(true);
      expect(Object.isFrozen(STANDARD.winThresholds)).to.eq(true);
    });
  });

  describe('Accessors', () => {
    it('Reads the hand limit from the rule set, defaulting to the standard rules', () => {
      const state = twoPlayerState();
      expect(handLimit(state)).to.eq(8);
      expect(handLimit(state, HAND_LIMIT_SEVEN)).to.eq(7);
    });

    it('Reads the points to win by King count from the rule set', () => {
      const state = twoPlayerState();
      expect([ 0, 1, 2, 3, 4 ].map((kings) => pointsToWin(state, kings))).to.deep.eq([ 21, 14, 10, 5, 0 ]);
      expect([ 0, 1, 2, 3 ].map((kings) => pointsToWin(state, kings, SHORT_WIN_TABLE))).to.deep.eq([ 14, 9, 5, 0 ]);
    });

    it('Uses the last entry of the win table for more Kings than it covers', () => {
      expect(pointsToWin(twoPlayerState(), 4, SHORT_WIN_TABLE)).to.eq(0);
    });

    it('Throws when the rule set is for a different number of players', () => {
      const state = twoPlayerState();
      state.players.push({ hand: [], points: [], faceCards: [] });
      expect(() => handLimit(state)).to.throw('Rule set is for 2 players, but the game state has 3');
      expect(() => pointsToWin(state, 0)).to.throw('Rule set is for 2 players, but the game state has 3');
    });
  });

  describe('Hand limit in the move helpers', () => {
    it('Ends the turn when a draw stays within the hand limit', () => {
      const result = gameStates.moves.draw.execute(twoPlayerState(), { moveType: MoveType.DRAW }, 0, []);
      expect(result.players[0].hand).to.have.length(8);
      expect(result.phase).to.eq(GamePhase.MAIN);
      expect(result.turn).to.eq(1);
    });

    it('Makes the player discard when a draw goes over the rule set\'s hand limit', () => {
      const result = gameStates.moves.draw.execute(
        twoPlayerState(), { moveType: MoveType.DRAW }, 0, [], HAND_LIMIT_SEVEN,
      );
      expect(result.phase).to.eq(GamePhase.DISCARDING_TO_HAND_LIMIT);
      expect(result.turn).to.eq(0);
    });

    it('Requires discarding down to the rule set\'s hand limit', () => {
      const state = twoPlayerState({ phase: GamePhase.DISCARDING_TO_HAND_LIMIT });
      state.players[0].hand.push(Card.EIGHT_OF_CLUBS);
      const discardOne = { moveType: MoveType.DISCARD_TO_HAND_LIMIT, discardedCards: [ 'AC' ] };

      expect(() => gameStates.moves.discardToHandLimit.validate(state, discardOne, 0, [], HAND_LIMIT_SEVEN))
        .not.to.throw();
      // Eight cards are within the standard limit, so there is nothing to discard
      expect(() => gameStates.moves.discardToHandLimit.validate(state, discardOne, 0, [])).to.throw();
    });

    it('Offers the AI discards down to the rule set\'s hand limit', () => {
      const state = twoPlayerState({ phase: GamePhase.DISCARDING_TO_HAND_LIMIT });
      state.players[0].hand.push(Card.EIGHT_OF_CLUBS);
      const bodies = gameStates.ai.getMoveBodiesForMoveType(
        state, 0, MoveType.DISCARD_TO_HAND_LIMIT, HAND_LIMIT_SEVEN,
      );
      expect(bodies).to.have.length(8);
      bodies.forEach(({ discardedCards }) => expect(discardedCards).to.have.length(1));
    });
  });

  describe('Win table in checkGameStateForWin', () => {
    it('Wins at the standard thresholds', () => {
      expect(gameStates.checkGameStateForWin(scoredState([ Card.TEN_OF_CLUBS, Card.TEN_OF_DIAMONDS ], 0), 0).gameOver)
        .to.eq(false);
      expect(gameStates.checkGameStateForWin(scoredState([ Card.TEN_OF_CLUBS, Card.FOUR_OF_DIAMONDS ], 1), 0).winner)
        .to.eq(0);
      expect(gameStates.checkGameStateForWin(scoredState([], 4), 0).winner).to.eq(0);
    });

    it('Wins at the rule set\'s thresholds', () => {
      const fourteen = [ Card.TEN_OF_CLUBS, Card.FOUR_OF_DIAMONDS ];
      expect(gameStates.checkGameStateForWin(scoredState(fourteen, 0), 0).gameOver).to.eq(false);
      expect(gameStates.checkGameStateForWin(scoredState(fourteen, 0), 0, SHORT_WIN_TABLE).winner).to.eq(0);
      expect(gameStates.checkGameStateForWin(scoredState([], 3), 0, SHORT_WIN_TABLE).winner).to.eq(0);
    });
  });
});
