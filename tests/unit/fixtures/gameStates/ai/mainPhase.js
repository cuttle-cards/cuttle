import { Card } from '../../Card';
import GamePhase from '../../../../../utils/GamePhase.json';
import MoveType from '../../../../../utils/MoveType.json';
import { omit } from 'lodash';

const gameState = {
  players: [
    {
      hand: [
        Card.ACE_OF_SPADES,
        Card.THREE_OF_HEARTS,
        Card.SEVEN_OF_DIAMONDS,
        Card.JACK_OF_HEARTS,
        Card.QUEEN_OF_DIAMONDS,
        Card.KING_OF_CLUBS,
      ],
      points: [
        Card.TEN_OF_SPADES,
      ],
      faceCards: [ Card.KING_OF_SPADES ],
    },
    {
      hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
      points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
      faceCards: [],
    },
  ],
  deck: [ Card.SEVEN_OF_SPADES, Card.SEVEN_OF_CLUBS,
    Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FOUR_OF_CLUBS, Card.FIVE_OF_CLUBS,
    Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS, Card.QUEEN_OF_CLUBS,
    Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS, 
    Card.SIX_OF_DIAMONDS, Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, 
    Card.JACK_OF_DIAMONDS, Card.KING_OF_DIAMONDS, 
    Card.TWO_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.FIVE_OF_HEARTS, 
    Card.SIX_OF_HEARTS, Card.SEVEN_OF_HEARTS, Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS, 
    Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS, 
    Card.TWO_OF_SPADES, Card.THREE_OF_SPADES, Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, 
    Card.SIX_OF_SPADES,  Card.EIGHT_OF_SPADES, Card.NINE_OF_SPADES, 
    Card.QUEEN_OF_SPADES, Card.JACK_OF_SPADES, Card.JACK_OF_CLUBS,
    Card.EIGHT_OF_DIAMONDS,
  ],
  scrap: [ Card.SIX_OF_CLUBS ],
  twos: [],
  discardedCards: [],
  oneOff: null,
  oneOffTarget: null,
  oneOffTargetType: null,
  resolved: null,
  playedCard: Card.TEN_OF_SPADES,
  gameId: 1,
  playedBy: 1,
  moveType: MoveType.DRAW,
  turn: 4,
  phase: GamePhase.MAIN,
  targetCard: null,
};

const passMoveBodies = [ { moveType: MoveType.PASS, playedBy: 0, isValid: false } ];

const drawMoveBodies = [ { moveType: MoveType.DRAW, playedBy: 0, isValid: true } ];

const pointsMoveBodies = [
  { moveType: MoveType.POINTS, playedBy: 0, cardId: 'AS', isValid: true },
  { moveType: MoveType.POINTS, playedBy: 0, cardId: '3H', isValid: true },
  { moveType: MoveType.POINTS, playedBy: 0, cardId: '7D', isValid: true },
];

const faceCardMoveBodies = [
  { moveType: MoveType.FACE_CARD, playedBy: 0, cardId: 'QD', isValid: true },
  { moveType: MoveType.FACE_CARD, playedBy: 0, cardId: 'KC', isValid: true },
];

const scuttleMoveBodies = [
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: 'AS', targetId: 'TH', targetPNum: 1, isValid: false },
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: 'AS', targetId: 'AC', targetPNum: 1, isValid: true },
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: '3H', targetId: 'TH', targetPNum: 1, isValid: false },
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: '3H', targetId: 'AC', targetPNum: 1, isValid: true },
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: '7D', targetId: 'TH', targetPNum: 1, isValid: false },
  { moveType: MoveType.SCUTTLE, playedBy: 0, cardId: '7D', targetId: 'AC', targetPNum: 1, isValid: true },
];

const jackMoveBodies = [
  { moveType: MoveType.JACK, playedBy: 0, cardId: 'JH', targetId: 'TH', targetPNum: 1, isValid: true },
  { moveType: MoveType.JACK, playedBy: 0, cardId: 'JH', targetId: 'AC', targetPNum: 1, isValid: true },
];

const oneOffMoveBodies = [
  { moveType: MoveType.ONE_OFF, playedBy: 0, cardId: 'AS', isValid: true },
  { moveType: MoveType.ONE_OFF, playedBy: 0, cardId: '3H', isValid: true },
  { moveType: MoveType.ONE_OFF, playedBy: 0, cardId: '7D', isValid: true },
];

const validMoveBodies = [
  ...drawMoveBodies,
  ...pointsMoveBodies,
  ...faceCardMoveBodies,
  ...scuttleMoveBodies,
  ...jackMoveBodies,
  ...oneOffMoveBodies,
  ...passMoveBodies,
]
  .filter((move) => move.isValid)
  .map((move) => omit(move, 'isValid'));

function omitIsValid(moveList) {
  return moveList.map((validMove) => omit(validMove, 'isValid'));
}

const minimaxScore = 4.5;

export const mainPhase = {
  name: 'mainPhase',
  gameState,
  playedBy: 0,
  moveBodiesByType: [
    { moveType: MoveType.DRAW, moves: omitIsValid(drawMoveBodies) },
    { moveType: MoveType.POINTS, moves: omitIsValid(pointsMoveBodies) },
    { moveType: MoveType.FACE_CARD, moves: omitIsValid(faceCardMoveBodies) },
    { moveType: MoveType.SCUTTLE, moves: omitIsValid(scuttleMoveBodies) },
    { moveType: MoveType.JACK, moves: omitIsValid(jackMoveBodies) },
    { moveType: MoveType.ONE_OFF, moves: omitIsValid(oneOffMoveBodies) },
    { moveType: MoveType.PASS, moves: omitIsValid(passMoveBodies) }
  ],
  validMoveBodies,
  minimaxScore,
};
