import { Card } from '../Card';
import GamePhase from '../../../../utils/GamePhase.json';
import MoveType from '../../../../utils/MoveType.json';
import GameStatus from '../../../../utils/GameStatus.json';
import { gameFixture } from '../Game';

const gameStateRow = {
  p0Hand: [ 'AS' ],
  p0Points: [ 'TS', '8D(JS-p0,JC-p1)' ],
  p0FaceCards: [ 'KS' ],
  p1Hand: [ 'AH', 'AD' ],
  p1Points: [ 'TH', 'AC' ],
  p1FaceCards: [],
  deck: [ '7S', '7C', '2C', '3C', '4C', '5C', '8C', '9C', 'TC', 'QC', 'KC',
    '2D', '3D', '4D', '5D', '6D', '7D', '9D', 'TD', 'JD', 'QD', 'KD',
    '2H', '3H', '4H', '5H', '6H', '7H', '8H', '9H', 'JH', 'QH', 'KH'
    , '2S', '3S', '4S', '5S', '6S', '8S', '9S','QS' ],
  scrap: [ '6C' ],
  twos: [],
  discardedCards: [],
  fourRevealedCards: [],
  revealedCards: [],
  playedCard: 'TS',
  oneOff: null,
  oneOffTarget: null,
  oneOffTargetType: null,
  oneOffTargetPNum: null,
  resolved: null,
  gameId: 1,
  playedBy: 0,
  moveType: MoveType.POINTS,
  turn: 3,
  phase: GamePhase.MAIN,
  targetCard: null,
};

// gameStateRow is in the legacy format, which is still read but no longer written.
// Packing gameState writes the same stack with explicit owners
const packedGameStateRow = {
  ...gameStateRow,
  p0Points: [ 'TS', '8D-p0(JS-p1,JC)' ],
};

export const points = {
  gameState: {
    players: [
      {
        hand: [ Card.ACE_OF_SPADES ],
        points: [
          Card.TEN_OF_SPADES,
          {
            ...Card.EIGHT_OF_DIAMONDS,
            attachments: [ Card.JACK_OF_SPADES, Card.JACK_OF_CLUBS ],
          },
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
      Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS, Card.QUEEN_OF_CLUBS, Card.KING_OF_CLUBS,
      Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS, 
      Card.SIX_OF_DIAMONDS, Card.SEVEN_OF_DIAMONDS, Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, 
      Card.JACK_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS, Card.KING_OF_DIAMONDS, 
      Card.TWO_OF_HEARTS, Card.THREE_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.FIVE_OF_HEARTS, 
      Card.SIX_OF_HEARTS, Card.SEVEN_OF_HEARTS, Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS, 
      Card.JACK_OF_HEARTS, Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS, 
      Card.TWO_OF_SPADES, Card.THREE_OF_SPADES, Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, 
      Card.SIX_OF_SPADES,  Card.EIGHT_OF_SPADES, Card.NINE_OF_SPADES, 
      Card.QUEEN_OF_SPADES
    ],
    scrap: [ Card.SIX_OF_CLUBS ],
    twos: [],
    discardedCards: [],
    fourRevealedCards: [],
    revealedCards: [],
    oneOff: null,
    oneOffTarget: null,
    oneOffTargetType: null,
    oneOffTargetPNum: null,
    resolved: null,
    playedCard: Card.TEN_OF_SPADES,
    gameId: 1,
    playedBy: 0,
    moveType: MoveType.POINTS,
    turn: 3,
    phase: GamePhase.MAIN,
    targetCard: null,
  },

  gameStateRow: gameStateRow,
  packedGameStateRow,

  game: {
    ...gameFixture,
    gameStates: [ gameStateRow ],
    // p0 won: the move endpoint records the winner (finishGame) before the socket event is created
    status: GameStatus.FINISHED,
    winner: gameFixture.p0.id,
  },

  socket: {
    change: MoveType.POINTS,
    happened: true,
    playedBy: 0,
    playedCard: Card.TEN_OF_SPADES,
    pNum: 0,
    activePlayerPNum: 1,
    game: {
      players: [
        {
          hand: [ Card.ACE_OF_SPADES ],
          points: [
            Card.TEN_OF_SPADES,
            {
              ...Card.EIGHT_OF_DIAMONDS,
              attachments: [ Card.JACK_OF_SPADES, Card.JACK_OF_CLUBS ],
            },
          ],
          faceCards: [ Card.KING_OF_SPADES ],
          createdAt: '2024-07-14T12:59:45.813Z',
          updatedAt: '2024-07-14T12:59:51.528Z',
          id: 17,
          username: 'myUsername',
          pNum: 0,
          rank: 1000,
          game: 1,
          frozenId: null,
        },
        {
          hand: [ Card.ACE_OF_HEARTS, Card.ACE_OF_DIAMONDS ],
          points: [ Card.TEN_OF_HEARTS, Card.ACE_OF_CLUBS ],
          faceCards: [],
          createdAt: '2024-07-14T12:59:47.709Z',
          updatedAt: '2024-07-14T12:59:51.769Z',
          id: 18,
          username: 'definitelyNotTheGovernment6969',
          pNum: 1,
          rank: 1000,
          game: 1,
          frozenId: null,
        },
      ],
      name: 'Test Game',
      chat: [],
      status: 3,
      p0Ready: true,
      p1Ready: true,
      p0Rematch: null,
      p1Rematch: null,
      phase: GamePhase.MAIN,
      lock: null,
      lockedAt: null,
      rematchGame: null,
      spectatingUsers: [],
      isRanked: false,
      match: {
        endTime: null,
        games: [
          {
            chat: [],
            gameStates: [ gameStateRow ],
            isRanked: false,
            lock: null,
            lockedAt: null,
            match: null,
            name: 'Test Game',
            p0: gameFixture.p0.id,
            p0Ready: true,
            p0Rematch: null,
            p1: gameFixture.p1.id,
            p1Ready: true,
            p1Rematch: null,
            rematchGame: null,
            spectatingUsers: [],
            status: 3,
            winner: 17,
          },
        ],
        player1: gameFixture.p0.id,
        player2: gameFixture.p1.id,
        winner: null,
      },
      winner: 0,
      log: [ 'myUsername played the 10♠️ for points.' ],
      passes: 0,
      turn: 3,
      deck: [
        Card.SEVEN_OF_SPADES, Card.SEVEN_OF_CLUBS,
        Card.TWO_OF_CLUBS, Card.THREE_OF_CLUBS, Card.FOUR_OF_CLUBS, Card.FIVE_OF_CLUBS,
        Card.EIGHT_OF_CLUBS, Card.NINE_OF_CLUBS, Card.TEN_OF_CLUBS, Card.QUEEN_OF_CLUBS, Card.KING_OF_CLUBS,
        Card.TWO_OF_DIAMONDS, Card.THREE_OF_DIAMONDS, Card.FOUR_OF_DIAMONDS, Card.FIVE_OF_DIAMONDS, 
        Card.SIX_OF_DIAMONDS, Card.SEVEN_OF_DIAMONDS, Card.NINE_OF_DIAMONDS, Card.TEN_OF_DIAMONDS, 
        Card.JACK_OF_DIAMONDS, Card.QUEEN_OF_DIAMONDS, Card.KING_OF_DIAMONDS, 
        Card.TWO_OF_HEARTS, Card.THREE_OF_HEARTS, Card.FOUR_OF_HEARTS, Card.FIVE_OF_HEARTS, 
        Card.SIX_OF_HEARTS, Card.SEVEN_OF_HEARTS, Card.EIGHT_OF_HEARTS, Card.NINE_OF_HEARTS, 
        Card.JACK_OF_HEARTS, Card.QUEEN_OF_HEARTS, Card.KING_OF_HEARTS, 
        Card.TWO_OF_SPADES, Card.THREE_OF_SPADES, Card.FOUR_OF_SPADES, Card.FIVE_OF_SPADES, 
        Card.SIX_OF_SPADES, Card.EIGHT_OF_SPADES, Card.NINE_OF_SPADES,
        Card.QUEEN_OF_SPADES
      ],
      scrap: [ Card.SIX_OF_CLUBS ],
      twos: [],
      resolved: null,
      oneOff: null,
      oneOffTarget: null,
      oneOffTargetType: null,
      fourRevealedCards: [],
      lastEvent: {
        change: MoveType.POINTS,
        happened: true,
        pNum: 0,
      },
      gameStates:  [
        {
          discardedCards:  [],
          moveType: MoveType.POINTS,
          playedBy: 0,
          playedCard: 'TS',
          resolved: null,
          targetCard: null,
        },
      ],
    },
    victory: {
      gameOver: true,
      winner: 0,
      conceded: false,
      currentMatch: {
        endTime: null,
        games: [
          {
            chat: [],
            gameStates: [ gameStateRow ],
            isRanked: false,
            lock: null,
            lockedAt: null,
            match: null,
            name: 'Test Game',
            p0: gameFixture.p0.id,
            p0Ready: true,
            p0Rematch: null,
            p1: gameFixture.p1.id,
            p1Ready: true,
            p1Rematch: null,
            rematchGame: null,
            spectatingUsers: [],
            status: 3,
            winner: 17,
          },
        ],
        player1: gameFixture.p0.id,
        player2: gameFixture.p1.id,
        winner: null,
      },
    },
  },
};

// Unpacking fills in the owner of every card in a hand or on the field from its column
export const pointsUnpackedGameState = {
  ...points.gameState,
  players: [
    {
      hand: [ { ...Card.ACE_OF_SPADES, owner: 0 } ],
      points: [
        { ...Card.TEN_OF_SPADES, owner: 0 },
        {
          ...Card.EIGHT_OF_DIAMONDS,
          owner: 0,
          attachments: [ { ...Card.JACK_OF_SPADES, owner: 1 }, { ...Card.JACK_OF_CLUBS, owner: 0 } ],
        },
      ],
      faceCards: [ { ...Card.KING_OF_SPADES, owner: 0 } ],
      seenCards: [],
    },
    {
      hand: [ { ...Card.ACE_OF_HEARTS, owner: 1 }, { ...Card.ACE_OF_DIAMONDS, owner: 1 } ],
      points: [ { ...Card.TEN_OF_HEARTS, owner: 1 }, { ...Card.ACE_OF_CLUBS, owner: 1 } ],
      faceCards: [],
      seenCards: [],
    },
  ],
};
