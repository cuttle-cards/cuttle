import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { gameFixture } from '../../fixtures/Game';

const require = createRequire(import.meta.url);
const getGame = require('../../../../api/controllers/game/get-game');
const joinSpectate = require('../../../../api/controllers/game/spectate/join');
const move = require('../../../../api/controllers/game/move');
const GameStatus = require('../../../../utils/GameStatus.json');
const { STANDARD, CUTTHROAT } = require('../../../../utils/variants');

// Waterline queries are chainable and awaitable. Keep database access out of
// these controller tests; socket delivery is exercised by the Cypress regression.
function gameQuery(game) {
  return {
    populate: vi.fn().mockReturnThis(),
    then: (resolve, reject) => Promise.resolve(game).then(resolve, reject),
  };
}

describe('Game visibility and socket room membership', () => {
  let game;
  let req;
  let res;
  let socketEvents;

  beforeEach(() => {
    game = _.cloneDeep(gameFixture);
    game.gameStates = [ { id: 101 }, { id: 102 } ];
    req = { params: { gameId: String(game.id) }, session: { usr: game.p0.id }, query: {} };
    res = {
      ok: vi.fn(),
      badRequest: vi.fn(),
      serverError: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    socketEvents = {
      p0State: { game: { perspective: 'p0' } },
      p1State: { game: { perspective: 'p1' } },
      spectatorState: { game: { perspective: 'spectator' } },
    };

    vi.spyOn(Game, 'findOne').mockReturnValue(gameQuery(game));
    vi.spyOn(User, 'findOne').mockImplementation(async ({ id }) => ({ id, username: 'viewer' }));
    vi.spyOn(UserSpectatingGame, 'create').mockResolvedValue(undefined);
    vi.spyOn(UserSpectatingGame, 'updateOne').mockReturnValue({
      set: vi.fn().mockResolvedValue({ id: 1 }),
    });
    vi.spyOn(sails.sockets, 'join').mockReturnValue(true);
    vi.spyOn(sails.helpers.gameStates, 'unpackGamestate').mockReturnValue({ id: 'unpacked' });
    vi.spyOn(sails.helpers.gameStates, 'countPasses').mockReturnValue(0);
    vi.spyOn(sails.helpers.gameStates, 'checkGameStateForWin').mockReturnValue({ gameOver: false });
    vi.spyOn(sails.helpers.gameStates, 'createSocketEvents').mockResolvedValue(socketEvents);
    vi.spyOn(sails.helpers, 'broadcastGameEvent').mockReturnValue(undefined);
    vi.spyOn(sails.helpers, 'getMatchGames').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  for (const status of [ GameStatus.STARTED, GameStatus.FINISHED, GameStatus.ARCHIVED ]) {
    for (const role of [ 'p0', 'p1' ]) {
      it(`Keeps ${role} in their player room when loading a game with status ${status}`, async () => {
        game.status = status;
        req.session.usr = game[role].id;

        await getGame(req, res);

        const perspective = status === GameStatus.STARTED ? role : 'spectator';
        expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_${role}`);
        expect(res.ok).toHaveBeenCalledExactlyOnceWith(socketEvents[`${perspective}State`]);
        expect(UserSpectatingGame.create).not.toHaveBeenCalled();
        const expectedState = game.gameStates[status === GameStatus.STARTED ? 1 : 0];
        expect(sails.helpers.gameStates.unpackGamestate).toHaveBeenCalledWith(expectedState, STANDARD);
      });
    }
  }

  it('Registers a new non-player spectator and returns full visibility', async () => {
    req.session.usr = 99;

    await getGame(req, res);

    expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_spectator`);
    expect(UserSpectatingGame.create).toHaveBeenCalledExactlyOnceWith({
      gameSpectated: game.id, spectator: 99,
    });
    expect(res.ok).toHaveBeenCalledWith(socketEvents.spectatorState);
  });

  it('Does not duplicate an existing spectator registration', async () => {
    req.session.usr = 99;
    game.spectatingUsers = [ { spectator: 99 } ];

    await getGame(req, res);

    expect(UserSpectatingGame.create).not.toHaveBeenCalled();
    expect(res.ok).toHaveBeenCalledWith(socketEvents.spectatorState);
  });

  it('Allows selecting the last state of a finished game', async () => {
    game.status = GameStatus.FINISHED;
    req.query.gameStateIndex = '-1';

    await getGame(req, res);

    expect(sails.helpers.gameStates.unpackGamestate).toHaveBeenCalledWith(game.gameStates[1], STANDARD);
    expect(res.ok).toHaveBeenCalledWith(socketEvents.spectatorState);
  });

  it('Returns 404 for a missing game', async () => {
    Game.findOne.mockReturnValue(gameQuery(null));

    await getGame(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(sails.sockets.join).not.toHaveBeenCalled();
  });

  for (const status of [ GameStatus.FINISHED, GameStatus.ARCHIVED ]) {
    for (const role of [ 'p0', 'p1', 'spectator' ]) {
      it(`Uses the ${role} room when replaying a game with status ${status}`, async () => {
        game.status = status;
        req.session.usr = role === 'spectator' ? 99 : game[role].id;

        await joinSpectate(req, res);

        expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_${role}`);
        expect(res.ok).toHaveBeenCalledExactlyOnceWith(socketEvents.spectatorState);
      });
    }
  }

  for (const role of [ 'p0', 'p1' ]) {
    it(`Prevents ${role} from spectating their live game`, async () => {
      req.session.usr = game[role].id;

      await joinSpectate(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(sails.sockets.join).not.toHaveBeenCalled();
      expect(sails.helpers.gameStates.createSocketEvents).not.toHaveBeenCalled();
    });
  }

  it('Allows a non-player to spectate a live game', async () => {
    req.session.usr = 99;

    await joinSpectate(req, res);

    expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_spectator`);
    expect(res.ok).toHaveBeenCalledWith(socketEvents.spectatorState);
  });

  it('Rejects spectating a game with no saved states', async () => {
    game.status = GameStatus.FINISHED;
    game.gameStates = [];

    await joinSpectate(req, res);

    expect(res.badRequest).toHaveBeenCalledWith({ message: 'home.snackbar.spectateNoGamestates' });
    expect(sails.sockets.join).not.toHaveBeenCalled();
  });

  // The spectator room sees every hand and the deck, so a third player must never land in it
  describe('Three-player game', () => {
    beforeEach(() => {
      game.playerCount = 3;
      game.p2 = { ...game.p1, id: 19, username: 'thirdPlayer', pNum: 2 };
    });

    for (const status of [ GameStatus.STARTED, GameStatus.FINISHED ]) {
      for (const role of [ 'p0', 'p1', 'p2' ]) {
        it(`Keeps ${role} in their player room when loading a game with status ${status}`, async () => {
          game.status = status;
          req.session.usr = game[role].id;

          await getGame(req, res);

          expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_${role}`);
          expect(UserSpectatingGame.create).not.toHaveBeenCalled();
        });
      }
    }

    it('Still puts a non-player in the spectator room', async () => {
      req.session.usr = 99;

      await getGame(req, res);

      expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_spectator`);
    });

    it('Refuses to load a live game for a player whose seat is outside the game\'s seats', async () => {
      game.playerCount = 2;
      req.session.usr = game.p2.id;

      await getGame(req, res);

      expect(res.serverError).toHaveBeenCalledOnce();
      expect(sails.sockets.join).not.toHaveBeenCalled();
      expect(UserSpectatingGame.create).not.toHaveBeenCalled();
    });

    it('Sends the lobby only usernames for every seat', async () => {
      game.status = GameStatus.CREATED;
      game.gameStates = [];
      req.session.usr = game.p2.id;

      await getGame(req, res);

      expect(sails.sockets.join).toHaveBeenCalledExactlyOnceWith(req, `game_${game.id}_p2`);
      expect(res.ok).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        p0: game.p0.username,
        p1: game.p1.username,
        p2: game.p2.username,
      }));
    });

    for (const role of [ 'p0', 'p1', 'p2' ]) {
      it(`Prevents ${role} from spectating their live game`, async () => {
        req.session.usr = game[role].id;

        await joinSpectate(req, res);

        expect(res.status).toHaveBeenCalledWith(409);
        expect(sails.sockets.join).not.toHaveBeenCalled();
        expect(sails.helpers.gameStates.createSocketEvents).not.toHaveBeenCalled();
      });
    }

    it('Rejects spectating while the third seat is empty', async () => {
      game.p2 = null;
      req.session.usr = 99;

      await joinSpectate(req, res);

      expect(res.badRequest).toHaveBeenCalledWith({ message: 'home.snackbar.spectateTwoPlayers' });
      expect(sails.sockets.join).not.toHaveBeenCalled();
    });

    describe('Making a move', () => {
      beforeEach(() => {
        req.body = { moveType: 'draw' };
        res.forbidden = vi.fn();
        vi.spyOn(sails.helpers, 'lockGame').mockResolvedValue(game);
        vi.spyOn(sails.helpers, 'unlockGame').mockResolvedValue(undefined);
      });

      it('Refuses a user with no seat', async () => {
        req.session.usr = 99;

        await move(req, res);

        expect(res.forbidden).toHaveBeenCalledOnce();
      });

      it('Seats the third player, whose move is validated under the cutthroat rules', async () => {
        req.session.usr = game.p2.id;
        const validate = vi.spyOn(sails.helpers.gameStates.moves.draw, 'validate').mockImplementation(() => {
          throw new Error('Stopped after validating');
        });

        await move(req, res);

        expect(res.forbidden).not.toHaveBeenCalled();
        expect(sails.helpers.gameStates.unpackGamestate).toHaveBeenCalledWith(game.gameStates.at(-1), CUTTHROAT);
        expect(validate).toHaveBeenCalledExactlyOnceWith(
          { id: 'unpacked' }, req.body, 2, game.gameStates, CUTTHROAT,
        );
      });
    });
  });
});
