import { beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import GameStatus from '_/utils/GameStatus.json';

const socket = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));

vi.mock('@/plugins/sails', () => ({ io: { socket } }));

const { useGameListStore } = await import('@/stores/gameList');

const ruleSet = { playerCount: 2 };

const openGame = (id, overrides = {}) => ({
  id,
  name: `Game ${id}`,
  status: GameStatus.CREATED,
  isRanked: false,
  players: [ { username: 'alice', pNum: 0 } ],
  ruleSet,
  ...overrides,
});

// Makes the next request through the given socket method answer with body and statusCode
const respondWith = (method, body, statusCode = 200) => {
  socket[method].mockImplementationOnce((...args) => args.at(-1)(body, { statusCode }));
};

describe('gameList store', () => {
  let store;

  beforeEach(() => {
    vi.clearAllMocks();
    setActivePinia(createPinia());
    store = useGameListStore();
  });

  describe('requestGameList', () => {
    it('Summarizes open and spectatable games and keeps current games as sent', async () => {
      // A game without players is listed as empty
      const { players: _players, ...spectatableGame } = openGame(2, { status: GameStatus.STARTED, isRanked: true });
      const currentGame = { id: 3, name: 'Game 3', canArchive: true, opponents: [ { id: 9, username: 'bob' } ] };
      respondWith('get', {
        openGames: [ openGame(1) ],
        spectatableGames: [ spectatableGame ],
        myCurrentGames: [ currentGame ],
      });

      await store.requestGameList();

      expect(store.openGames).toEqual([
        { id: 1, name: 'Game 1', players: [ { username: 'alice', pNum: 0 } ], status: GameStatus.CREATED, isRanked: false, ruleSet, isOver: false },
      ]);
      expect(store.spectateGames).toEqual([
        { id: 2, name: 'Game 2', players: [], status: GameStatus.STARTED, isRanked: true, ruleSet, isOver: false },
      ]);
      expect(store.myCurrentGames).toEqual([ currentGame ]);
    });

    it('Rejects when the request fails', async () => {
      respondWith('get', {}, 400);

      await expect(store.requestGameList()).rejects.toThrow('Could not retrieve list of games');
    });
  });

  describe('socket event updates', () => {
    beforeEach(() => {
      store.addGameToList(openGame(1));
      store.addGameToList(openGame(2));
    });

    it('Moves a started game to the spectate list, then marks it over when it finishes', () => {
      store.gameStarted(1);

      expect(store.openGames.map(({ id }) => id)).toEqual([ 2 ]);
      expect(store.spectateGames).toMatchObject([ { id: 1, status: GameStatus.STARTED, isOver: false } ]);

      store.gameFinished(1);

      expect(store.spectateGames).toMatchObject([ { id: 1, isOver: true } ]);
    });

    it('Removes a finished game from the current games', () => {
      store.refreshGames({ openGames: [], spectateGames: [], myCurrentGames: [ { id: 1 }, { id: 2 } ] });

      store.gameFinished(1);

      expect(store.myCurrentGames).toEqual([ { id: 2 } ]);
    });

    it('Lists players in seat order as they join and leave', () => {
      const alice = { username: 'alice', pNum: 0 };
      const bob = { username: 'bob', pNum: 1 };
      store.otherLeftGame(1, 0);
      expect(store.openGames[0].players).toEqual([]);

      store.joinGame({ gameId: 1, newPlayer: bob, newStatus: GameStatus.CREATED });
      store.joinGame({ gameId: 1, newPlayer: alice, newStatus: GameStatus.CREATED });
      store.joinGame({ gameId: 1, newPlayer: alice, newStatus: GameStatus.CREATED });
      expect(store.openGames[0].players).toEqual([ alice, bob ]);

      store.otherLeftGame(1, 0);
      expect(store.openGames[0].players).toEqual([ bob ]);
    });

    it('Updates status and ranked only on the matching game', () => {
      store.updateGameStatus({ id: 1, newStatus: GameStatus.STARTED });
      store.setIsRanked({ gameId: 1, isRanked: true });

      expect(store.openGames).toMatchObject([
        { id: 1, status: GameStatus.STARTED, isRanked: true },
        { id: 2, status: GameStatus.CREATED, isRanked: false },
      ]);
    });

    it('Ignores games it does not know', () => {
      store.gameStarted(99);
      store.gameFinished(99);
      store.joinGame({ gameId: 99, newPlayer: { username: 'bob', pNum: 1 }, newStatus: GameStatus.STARTED });
      store.otherLeftGame(99, 0);

      expect(store.openGames).toHaveLength(2);
      expect(store.spectateGames).toHaveLength(0);
    });
  });

  describe('requestCreateGame', () => {
    it('Defaults to a casual two-player game', async () => {
      respondWith('post', { gameId: 7 });

      await expect(store.requestCreateGame({ gameName: 'New game' })).resolves.toEqual({ gameId: 7 });
      expect(socket.post).toHaveBeenCalledWith(
        '/api/game',
        { gameName: 'New game', isRanked: false, playerCount: 2 },
        expect.any(Function),
      );
    });

    it.each([
      [ 'the message in the response', { message: 'lobby.error' }, 'lobby.error' ],
      [ 'a plain string response', 'Bad request', 'Bad request' ],
      [ 'a generic error otherwise', {}, new Error('Unknown error creating game') ],
    ])('Rejects with %s', async (_, body, expected) => {
      respondWith('post', body, 400);

      await expect(store.requestCreateGame({ gameName: '' })).rejects.toEqual(expected);
    });
  });

  describe('requestCreateAIGame', () => {
    it('Resolves with the new game id', async () => {
      respondWith('post', 8);

      await expect(store.requestCreateAIGame()).resolves.toBe(8);
      expect(socket.post).toHaveBeenCalledWith('/api/game/ai', { previousGameId: null }, expect.any(Function));
    });
  });

  describe('requestArchiveGame', () => {
    beforeEach(() => {
      store.refreshGames({ openGames: [], spectateGames: [], myCurrentGames: [ { id: 1 } ] });
    });

    it('Removes the archived game from the current games', async () => {
      respondWith('delete', 'OK');

      await store.requestArchiveGame(1);

      expect(store.myCurrentGames).toEqual([]);
    });

    it.each([
      [ { message: 'home.error.forbidden' }, 'home.error.forbidden' ],
      [ undefined, 'Unknown error archiving game' ],
    ])('Keeps the game and rejects with an Error when the response is %o', async (body, message) => {
      respondWith('delete', body, 403);

      await expect(store.requestArchiveGame(1)).rejects.toThrow(message);
      expect(store.myCurrentGames).toEqual([ { id: 1 } ]);
    });
  });
});
