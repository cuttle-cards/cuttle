import { beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { handleInGameEvents } from '@/plugins/sockets/inGameEvents';
import GameStatus from '../../../utils/GameStatus.json';

vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ username: 'me' }) }));
const gameHistory = vi.hoisted(() => ({ isSpectating: false, gameStates: [] }));
vi.mock('@/stores/gameHistory', () => ({ useGameHistoryStore: () => gameHistory }));
const route = vi.hoisted(() => ({ query: {} }));
vi.mock('vue-router', () => ({ useRoute: () => route }));
const socket = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), request: vi.fn() }));
vi.mock('@/plugins/sails.js', () => ({ io: { socket } }));
vi.mock('@/plugins/sockets/inGameEvents', () => ({ handleInGameEvents: vi.fn() }));
vi.mock('@/router', () => ({ default: {}, ROUTE_NAME_VS_AI: 'vsAI' }));

const { useGameStore } = await import('@/stores/game');

const hidden = () => ({ isHidden: true });
const revealed = (id, rank, suit) => ({ id, rank, suit, isRevealed: true });
const card = (id, rank, suit) => ({ id, rank, suit });
const glasses = { id: 80, rank: 8, suit: 3 };

// A non-empty deck keeps showOpponentHand false, so the hand stays masked unless I have glasses
const gameWith = (opponentHand, myFaceCards = []) => ({
  deck: [ { id: 90, rank: 2, suit: 1 }, { id: 91, rank: 4, suit: 1 } ],
  players: [
    { pNum: 0, username: 'me', hand: [], points: [], faceCards: myFaceCards },
    { pNum: 1, username: 'them', hand: opponentHand, points: [], faceCards: [] },
  ],
});

/**
 * The opponent's hand is keyed by slot rather than by card, so that a card keeps its DOM node
 * while it is in the hand: revealing it flips that node in place, and a card leaving releases
 * its own node. These assert the two halves of that, which pull in opposite directions.
 */
describe('Opponent hand slot keys', () => {
  let store;

  beforeEach(() => {
    gameHistory.isSpectating = false;
    route.query = {};
    setActivePinia(createPinia());
    store = useGameStore();
  });

  const keys = () => store.opponents[0].hand.map(({ handKey }) => handKey);

  it('Gives every card in a hidden hand its own key', () => {
    store.updateGame(gameWith([ hidden(), hidden(), hidden() ]));

    expect(keys()).toHaveLength(3);
    expect(new Set(keys()).size).toBe(3);
    expect(keys().every((key) => key !== undefined)).toBe(true);
  });

  it('Keeps every key when a four reveals cards, so they flip in place', () => {
    store.updateGame(gameWith([ hidden(), hidden(), hidden(), hidden(), hidden() ]));
    const before = keys();

    // The victim reveals their 1st, 3rd and 5th cards; the hand neither shrinks nor reorders
    store.updateGame(
      gameWith([ revealed(1, 1, 2), hidden(), revealed(2, 13, 3), hidden(), revealed(3, 7, 0) ]),
    );

    expect(keys()).toEqual(before);
  });

  it('Releases only the discarded cards keys, so the rest stay put', async () => {
    store.updateGame(gameWith([ hidden(), hidden(), hidden(), hidden(), hidden() ]));
    store.updateGame(
      gameWith([ revealed(1, 1, 2), hidden(), revealed(2, 13, 3), hidden(), revealed(3, 7, 0) ]),
    );
    const [ aceKey, firstHiddenKey, kingKey, secondHiddenKey, sevenKey ] = keys();

    // The caster picks the ace and the king; the seven stays revealed in the hand
    vi.useFakeTimers();
    const resolving = store.processFours(
      [ revealed(1, 1, 2), revealed(2, 13, 3) ],
      gameWith([ hidden(), hidden(), revealed(3, 7, 0) ]),
    );
    // Partway through, the discards are still in the hand holding their own keys
    expect(keys()).toEqual([ aceKey, firstHiddenKey, kingKey, secondHiddenKey, sevenKey ]);
    await vi.advanceTimersByTimeAsync(1000);
    await resolving;
    vi.useRealTimers();

    expect(keys()).toEqual([ firstHiddenKey, secondHiddenKey, sevenKey ]);
    expect(keys()).not.toContain(aceKey);
    expect(keys()).not.toContain(kingKey);
  });

  it('Keeps existing keys when the opponent draws', () => {
    store.updateGame(gameWith([ hidden(), hidden() ]));
    const before = keys();

    store.updateGame(gameWith([ hidden(), hidden(), hidden() ]));

    expect(keys().slice(0, 2)).toEqual(before);
    expect(before).not.toContain(keys()[2]);
  });

  it('Keeps a face-up card in its slot when glasses reveal the rest of the hand', () => {
    // The king is already face up in the first slot
    store.updateGame(gameWith([ revealed(1, 13, 2), hidden(), hidden(), hidden(), hidden() ]));
    const before = keys();

    store.updateGame(
      gameWith(
        [ revealed(1, 13, 2), card(2, 3, 0), card(3, 9, 1), card(4, 6, 3), card(5, 1, 2) ],
        [ glasses ],
      ),
    );

    expect(keys()).toEqual(before);
    expect(store.opponents[0].hand.map(({ id }) => id)).toEqual([ 1, 2, 3, 4, 5 ]);
  });

  it('Keeps a face-up hand in order when the opponent draws', () => {
    const faceUpHand = [ revealed(1, 13, 2), card(2, 3, 0), card(3, 9, 1), card(4, 6, 3), card(5, 1, 2) ];
    store.updateGame(gameWith(faceUpHand, [ glasses ]));
    const before = keys();

    store.updateGame(gameWith([ ...faceUpHand, card(6, 2, 0) ], [ glasses ]));

    expect(keys().slice(0, 5)).toEqual(before);
    expect(store.opponents[0].hand.map(({ id }) => id)).toEqual([ 1, 2, 3, 4, 5, 6 ]);
  });

  it('Still sorts my own hand by rank', () => {
    const game = gameWith([ hidden() ]);
    game.players[0].hand = [ card(7, 13, 2), card(8, 3, 0), card(9, 1, 2) ];
    store.updateGame(game);

    expect(store.player.hand.map(({ id }) => id)).toEqual([ 9, 8, 7 ]);
  });

  // Both players hold a king and an ace, in the server's order
  const kingAndAce = (myUsername, opponentHand = [ card(1, 13, 2), card(2, 1, 2) ]) => {
    const game = gameWith(opponentHand);
    game.players[0] = { ...game.players[0], username: myUsername, hand: [ card(3, 13, 0), card(4, 1, 0) ] };
    return game;
  };
  const handIds = () => store.players.map(({ hand }) => hand.map(({ id }) => id));

  it('Sorts both hands for a spectator, even before the spectate url is set', async () => {
    // From the spectate list the first board loads in the route guard, before isSpectating is true
    socket.request.mockImplementationOnce((_request, respond) =>
      respond(null, { statusCode: 200, body: { game: kingAndAce('someoneElse') } }),
    );
    await store.requestSpectate(7, -1);
    expect(handIds()).toEqual([ [ 4, 3 ], [ 2, 1 ] ]);

    store.updateGame(kingAndAce('someoneElse', [ card(1, 13, 2), card(2, 1, 2), card(5, 2, 0) ]));
    expect(handIds()).toEqual([ [ 4, 3 ], [ 2, 5, 1 ] ]);
  });

  it('Sorts both hands when I open my own replay before the route commits', async () => {
    socket.request.mockImplementationOnce((_request, respond) =>
      respond(null, { statusCode: 200, body: { change: 'points', game: { ...kingAndAce('me'), status: GameStatus.FINISHED } } }),
    );
    vi.mocked(handleInGameEvents).mockImplementationOnce(async ({ change, game }) => {
      expect(change).toBe('points');
      expect(gameHistory.isSpectating).toBe(false);
      await Promise.resolve();
      store.updateGame(game);
    });
    await store.requestSpectate(7, -1);

    expect(handIds()).toEqual([ [ 4, 3 ], [ 2, 1 ] ]);
  });

  it('Sorts both hands when I replay my own game, like any other spectator', () => {
    route.query = { pNum: '1' };
    gameHistory.isSpectating = true;
    store.updateGame(kingAndAce('me'));

    expect(handIds()).toEqual([ [ 4, 3 ], [ 2, 1 ] ]);
  });

  it('Keeps the opponent keys for a spectator once the second seat loads', async () => {
    socket.request.mockImplementationOnce((_request, respond) =>
      respond(null, { statusCode: 200, body: { game: kingAndAce('someoneElse') } }),
    );
    await store.requestSpectate(7, -1);
    // The url commits after the first board, so the opponent becomes the player in the first seat
    const firstSeatKeys = () => store.players[0].hand.map(({ handKey }) => handKey);
    const before = firstSeatKeys();
    route.query = { pNum: '1' };
    gameHistory.isSpectating = true;
    store.updateGame(kingAndAce('someoneElse'));

    expect(before.every((key) => key !== undefined)).toBe(true);
    expect(firstSeatKeys()).toEqual(before);
    expect(keys()).toEqual(before);
  });

  it('Keeps every key when a revealed hand is turned face down again, so it flips back in place', () => {
    store.updateGame(gameWith([ hidden(), hidden(), hidden() ]));
    store.updateGame(gameWith([ card(1, 1, 2), card(2, 13, 3), card(3, 7, 0) ], [ glasses ]));
    const before = keys();

    // A fixture takes the glasses away and hides the whole hand again; no card has left it
    store.updateGame(gameWith([ hidden(), hidden(), hidden() ]));

    expect(keys()).toEqual(before);
  });

  it('Keeps a card that stays public in its own slot while the rest are turned face down', () => {
    store.updateGame(gameWith([ card(1, 1, 2), revealed(3, 7, 0), card(2, 13, 3) ], [ glasses ]));
    const before = keys();

    // The glasses go and the seven stays public while the rest are hidden
    store.updateGame(gameWith([ hidden(), revealed(3, 7, 0), hidden() ]));

    expect(keys()).toEqual(before);
  });

  it('Releases a face-up card that leaves the hand while the rest are turned face down', () => {
    store.updateGame(gameWith([ card(1, 1, 2), card(2, 13, 3), card(3, 7, 0) ], [ glasses ]));
    const before = keys();

    // One card leaves the hand while the rest are hidden
    store.updateGame(gameWith([ hidden(), hidden() ]));

    expect(keys()).toHaveLength(2);
    keys().forEach((key) => expect(before).not.toContain(key));
  });

  it('Releases a revealed card that leaves as a hidden card arrives', () => {
    store.updateGame(gameWith([ revealed(1, 1, 2), hidden() ]));
    const [ aceKey, hiddenKey ] = keys();

    // A five discards the ace and draws one card, so the hand is all face down at the same size
    store.updateGame(gameWith([ hidden(), hidden() ]));

    expect(keys()).toContain(hiddenKey);
    expect(keys()).not.toContain(aceKey);
  });

  it('Gives a new key to a face-up card that replaces another face-up card', () => {
    store.updateGame(gameWith([ revealed(1, 1, 2), revealed(2, 13, 3) ]));
    const [ aceKey, kingKey ] = keys();

    // The king leaves and a different face-up card arrives in the same update
    store.updateGame(gameWith([ revealed(1, 1, 2), revealed(3, 12, 0) ]));

    expect(keys()[0]).toBe(aceKey);
    expect(keys()[1]).not.toBe(kingKey);
  });

  it('Keeps a revealed cards key while the cards around it leave', () => {
    store.updateGame(gameWith([ revealed(1, 1, 2), hidden(), hidden() ]));
    const [ aceKey ] = keys();

    store.updateGame(gameWith([ revealed(1, 1, 2) ]));

    expect(keys()).toEqual([ aceKey ]);
  });
});
