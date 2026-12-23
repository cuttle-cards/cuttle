import { Card } from '../../../Card';
import GamePhase from '../../../../../../utils/GamePhase.json';
import MoveType from '../../../../../../utils/MoveType.json';

const gameState = {
  players: [
    {
      hand: [
        Card.THREE_OF_HEARTS,
        Card.EIGHT_OF_DIAMONDS,
      ],
      points: [],
      faceCards: [ Card.EIGHT_OF_HEARTS, Card.KING_OF_DIAMONDS ],
    },
    {
      hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
      faceCards: [],
    },
  ],
  deck: [ Card.SEVEN_OF_SPADES, Card.SEVEN_OF_CLUBS,
    Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FIVE_OF_CLUBS,
    Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS,
    Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS, 
    Card.SIX_OF_DIAMONDS, Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, 
    Card.JACK_OF_DIAMONDS, 
    Card.TWO_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.FIVE_OF_HEARTS, 
    Card.SIX_OF_HEARTS, Card.SEVEN_OF_HEARTS, Card.NINE_OF_HEARTS, 
    Card.KING_OF_HEARTS, 
    Card.TWO_OF_SPADES, Card.THREE_OF_SPADES, Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, 
    Card.SIX_OF_SPADES, Card.NINE_OF_SPADES, 
    Card.QUEEN_OF_SPADES,
    Card.JACK_OF_SPADES, Card.JACK_OF_CLUBS,
    Card.EIGHT_OF_SPADES,
    Card.TEN_OF_SPADES,
    Card.KING_OF_SPADES,
    Card.KING_OF_CLUBS,
    Card.JACK_OF_HEARTS,
    Card.ACE_OF_SPADES,
    Card.QUEEN_OF_CLUBS, Card.QUEEN_OF_HEARTS,
    Card.FOUR_OF_CLUBS,
    Card.SEVEN_OF_DIAMONDS,
    Card.QUEEN_OF_DIAMONDS,
  ],
  scrap: [ Card.SIX_OF_CLUBS ],
  twos: [],
  discardedCards: [],
  oneOff: null,
  oneOffTarget: null,
  oneOffTargetType: null,
  resolved: null,
  playedCard: null,
  gameId: 1,
  playedBy: 1,
  moveType: MoveType.DRAW,
  turn: 4,
  phase: GamePhase.MAIN,
  targetCard: null,
};

const pointsMoveWithoutPenalty = {
  move: { moveType: MoveType.POINTS, playedBy: 0, cardId: '8D' },
  score: .5,
  description: 'Can play two point cards summing >= 10 without penalty'
};

const moveWithRedundantPointsPenalty = {
  move: { moveType: MoveType.POINTS, playedBy: 0, cardId: '3H' },
  score: -1.5,
  description: 'Penalized for redundant point card (3H + 4C)',
};

const moveWithRedundantQueenPenalty = {
  move: { moveType: MoveType.FACE_CARD, playedBy: 0, cardId: 'QD' },
  score: -1.5,
  description: 'Penalized for redundant (3rd) queen',
};

const movesAndScores = [
  pointsMoveWithoutPenalty,
  moveWithRedundantPointsPenalty,
  moveWithRedundantQueenPenalty,
];


const baseScore = .5;

export const mainPhase3AdditionalPenalties = {
  name: 'mainPhase3: Minimax Penalties for redundant points with 1 king and for redundant glasses',
  gameState,
  playedBy: 0,
  baseScore,
  movesAndScores,
};
