import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import GameStatus from '../../../../utils/GameStatus.json';

const PASSWORD = 'myPassword1';

async function signupPlayer(username) {
  const agent = request.agent(globalThis.sailsApp);
  await agent
    .post('/api/user/signup')
    .send({ username, password: PASSWORD })
    .expect(200);
  const user = await User.findOne({ username });
  return { agent, user };
}

// Rematch by seat rotation, with unanimous agreement (#1503)
describe('Rematch', () => {
  let players;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    vi.spyOn(sails.sockets, 'join').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'blast').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'broadcast').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'addRoomMembersToRooms').mockImplementation(() => {});
    players = [];
    for (const username of [ 'player0', 'player1', 'player2', 'player3' ]) {
      players.push(await signupPlayer(username));
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /**
   * A finished casual game seating the given players in order
   * @param {number[]} seating indexes into players, one per seat
   */
  function createFinishedGame(seating, { winner = null, ...rest } = {}) {
    const seats = Object.fromEntries(seating.map((playerIndex, pNum) => [ `p${pNum}`, players[playerIndex].user.id ]));
    return Game.create({
      name: 'Test Game',
      playerCount: seating.length,
      status: GameStatus.FINISHED,
      winner: winner === null ? null : players[winner].user.id,
      ...seats,
      ...rest,
    }).fetch();
  }

  // Chains the games into a rematch series, oldest first, and returns the last one
  async function createSeries(games) {
    const created = [];
    for (const { seating, winner } of games) {
      created.push(await createFinishedGame(seating, { winner }));
    }
    for (let i = 0; i < created.length - 1; i++) {
      await Game.updateOne({ id: created[i].id }).set({ rematchGame: created[i + 1].id });
    }
    return created.at(-1);
  }

  function requestRematch(playerIndex, gameId, rematch = true) {
    return players[playerIndex].agent.post(`/api/game/${gameId}/rematch`).send({ rematch });
  }

  async function findRematchGame(gameId) {
    const { rematchGame } = await Game.findOne({ id: gameId });
    return rematchGame ? Game.findOne({ id: rematchGame }) : null;
  }

  const seatIds = (game) =>
    Array.from({ length: game.playerCount }, (_, pNum) => game[`p${pNum}`]);

  describe('Three players', () => {
    it('Does not start a new game until every player accepts', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      await requestRematch(0, game.id).expect(200);
      await requestRematch(1, game.id).expect(200);
      expect(await findRematchGame(game.id)).to.eq(null);

      await requestRematch(2, game.id).expect(200);
      expect(await findRematchGame(game.id)).not.to.eq(null);
    });

    it('Records the third player\'s answer on their own seat', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      await requestRematch(2, game.id, false).expect(200);

      const updated = await Game.findOne({ id: game.id });
      expect(updated.p2Rematch).to.eq(false);
      expect(updated.p0Rematch).to.eq(null);
      expect(updated.p1Rematch).to.eq(null);
    });

    it('Does not start a new game once any player declines', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      await requestRematch(2, game.id, false).expect(200);
      await requestRematch(0, game.id).expect(200);
      await requestRematch(1, game.id).expect(200);

      expect(await findRematchGame(game.id)).to.eq(null);
    });

    it('Refuses a user with no seat', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      await requestRematch(3, game.id).expect(403);
    });

    it('Starts a three-player game with the seats rotated by one', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      for (const playerIndex of [ 0, 1, 2 ]) {
        await requestRematch(playerIndex, game.id).expect(200);
      }

      const newGame = await findRematchGame(game.id);
      expect(newGame.playerCount).to.eq(3);
      expect(newGame.ruleVariants).to.deep.eq(game.ruleVariants);
      expect(newGame.status).to.eq(GameStatus.STARTED);
      expect(seatIds(newGame)).to.deep.eq([ 1, 2, 0 ].map((i) => players[i].user.id));
      expect([ newGame.p0Ready, newGame.p1Ready, newGame.p2Ready ]).to.deep.eq([ true, true, true ]);
    });

    it('Names the series in first-game seating order, with each player\'s wins then stalemates', async () => {
      // Each rematch rotates the seats, so later games seat the players differently
      const game = await createSeries([
        { seating: [ 0, 1, 2 ], winner: 1 },
        { seating: [ 1, 2, 0 ], winner: 1 },
        { seating: [ 2, 0, 1 ], winner: null },
        { seating: [ 0, 1, 2 ], winner: 2 },
      ]);

      for (const playerIndex of [ 0, 1, 2 ]) {
        await requestRematch(playerIndex, game.id).expect(200);
      }

      const newGame = await findRematchGame(game.id);
      expect(newGame.name).to.eq('player0 VS player1 VS player2 0-2-1-1');
    });

    it('Keeps the name\'s order when the current game seats the players differently', async () => {
      const game = await createSeries([
        { seating: [ 0, 1, 2 ], winner: 2 },
        { seating: [ 1, 2, 0 ], winner: 0 },
      ]);

      for (const playerIndex of [ 0, 1, 2 ]) {
        await requestRematch(playerIndex, game.id).expect(200);
      }

      const newGame = await findRematchGame(game.id);
      expect(newGame.name).to.eq('player0 VS player1 VS player2 1-0-1-0');
      expect(seatIds(newGame)).to.deep.eq([ 2, 0, 1 ].map((i) => players[i].user.id));
    });

    it('Moves every player into their new seat\'s room, and sends them only that seat\'s hand', async () => {
      const game = await createFinishedGame([ 0, 1, 2 ], { winner: 0 });

      for (const playerIndex of [ 0, 1, 2 ]) {
        await requestRematch(playerIndex, game.id).expect(200);
      }

      const newGame = await findRematchGame(game.id);
      const newSeatIds = seatIds(newGame);
      const roomMoves = sails.sockets.addRoomMembersToRooms.mock.calls;
      expect(roomMoves).to.have.length(3);

      for (const oldSeat of [ 0, 1, 2 ]) {
        const userId = game[`p${oldSeat}`];
        const newSeat = newSeatIds.indexOf(userId);
        const oldRoom = `game_${game.id}_p${oldSeat}`;

        // The player's room membership follows them to the seat they now hold
        const destinations = roomMoves.filter(([ from ]) => from === oldRoom).map(([ , to ]) => to);
        expect(destinations).to.deep.eq([ `game_${newGame.id}_p${newSeat}` ]);

        // The new game reaches them from their own seat's perspective
        const [ [ , , { newGame: sentGame } ] ] = sails.sockets.broadcast.mock.calls.filter(
          ([ room, , data ]) => room === oldRoom && data?.change === 'newGameForRematch',
        );
        sentGame.players.forEach((player) => {
          const handIsHidden = player.hand.every(({ isHidden }) => isHidden);
          expect(handIsHidden).to.eq(player.id !== userId);
        });
      }
    });
  });

  describe('Two players', () => {
    it('Swaps the seats and keeps the existing name format', async () => {
      const game = await createSeries([
        { seating: [ 0, 1 ], winner: 0 },
        { seating: [ 1, 0 ], winner: 1 },
        { seating: [ 0, 1 ], winner: null },
      ]);

      await requestRematch(0, game.id).expect(200);
      await requestRematch(1, game.id).expect(200);

      const newGame = await findRematchGame(game.id);
      expect(newGame.playerCount).to.eq(2);
      expect(newGame.name).to.eq('player0 VS player1 1-1-1');
      expect(seatIds(newGame)).to.deep.eq([ 1, 0 ].map((i) => players[i].user.id));
    });

    it('Moves each player into their new seat\'s room', async () => {
      const game = await createFinishedGame([ 0, 1 ], { winner: 0 });

      await requestRematch(0, game.id).expect(200);
      await requestRematch(1, game.id).expect(200);

      const newGame = await findRematchGame(game.id);
      expect(sails.sockets.addRoomMembersToRooms.mock.calls).to.have.deep.members([
        [ `game_${game.id}_p0`, `game_${newGame.id}_p1` ],
        [ `game_${game.id}_p1`, `game_${newGame.id}_p0` ],
      ]);
    });
  });
});
