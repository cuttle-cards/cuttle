import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import { Card } from '../../fixtures/Card';
import GameStatus from '../../../../utils/GameStatus.json';
import { CUTTHROAT } from '../../../../utils/variants';

dayjs.extend(utc);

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

// Every place that lists a game's seats must include the third one (#1502)
describe('Three-player seat lists', () => {
  let players;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    vi.spyOn(sails.sockets, 'join').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'blast').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'broadcast').mockImplementation(() => {});
    players = [];
    for (const username of [ 'player0', 'player1', 'player2', 'player3' ]) {
      players.push(await signupPlayer(username));
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createGame({ playerCount = 3, status = GameStatus.STARTED, ...rest } = {}) {
    const seats = Object.fromEntries(
      players.slice(0, playerCount).map(({ user }, pNum) => [ `p${pNum}`, user.id ]),
    );
    return Game.create({ name: 'Test Game', playerCount, status, ...seats, ...rest }).fetch();
  }

  describe('Archiving', () => {
    beforeEach(() => {
      // Dormancy is read off updatedAt, which can't be backdated
      vi.spyOn(sails.helpers, 'canArchiveGame').mockReturnValue(true);
    });

    it('Lets the third player archive their game', async () => {
      const game = await createGame();
      await players[2].agent.delete(`/api/game/${game.id}`).expect(200);
      expect((await Game.findOne({ id: game.id })).status).to.eq(GameStatus.ARCHIVED);
    });

    it('Refuses a user with no seat', async () => {
      const game = await createGame();
      await players[3].agent.delete(`/api/game/${game.id}`).expect(403);
      expect((await Game.findOne({ id: game.id })).status).to.eq(GameStatus.STARTED);
    });
  });

  describe('Setting ranked', () => {
    it('Lets the third player set a three-player game to casual', async () => {
      const game = await createGame({ status: GameStatus.CREATED });
      await players[2].agent.patch(`/api/game/${game.id}/is-ranked`).send({ isRanked: false })
        .expect(200);
    });

    it('Refuses a user with no seat', async () => {
      const game = await createGame({ status: GameStatus.CREATED });
      await players[3].agent.patch(`/api/game/${game.id}/is-ranked`).send({ isRanked: false })
        .expect(403);
    });
  });

  describe('Listing open games', () => {
    it('Lists every seated player of a three-player lobby', async () => {
      await createGame({ status: GameStatus.CREATED });
      const { body } = await players[3].agent.get('/api/game').expect(200);
      expect(body.openGames).to.have.length(1);
      expect(body.openGames[0].players).to.deep.eq([
        { username: 'player0', pNum: 0 },
        { username: 'player1', pNum: 1 },
        { username: 'player2', pNum: 2 },
      ]);
      expect(body.openGames[0]).not.to.have.any.keys('p0', 'p1', 'p2');
      expect(JSON.stringify(body)).not.to.include('encryptedPassword');
    });

    it('Lists only the filled seats', async () => {
      await createGame({ status: GameStatus.CREATED, p2: null });
      const { body } = await players[3].agent.get('/api/game').expect(200);
      expect(body.openGames[0].players).to.deep.eq([
        { username: 'player0', pNum: 0 },
        { username: 'player1', pNum: 1 },
      ]);
    });
  });

  describe('Listing current games', () => {
    it('Shows the third player their game, with both others as opponents', async () => {
      const game = await createGame();
      const { body } = await players[2].agent.get('/api/game').expect(200);

      expect(body.myCurrentGames).to.have.length(1);
      const [ entry ] = body.myCurrentGames;
      expect(entry.id).to.eq(game.id);
      expect(entry.opponents).to.deep.eq([
        { id: players[0].user.id, username: 'player0' },
        { id: players[1].user.id, username: 'player1' },
      ]);
      expect(entry.ruleSet).to.deep.eq(CUTTHROAT);
      expect(entry).not.to.have.any.keys('p0', 'p1', 'p2', 'lock', 'lockedAt');
      expect(JSON.stringify(body)).not.to.include('encryptedPassword');
    });

    it('Shows the first player both opponents, not only the next seat', async () => {
      await createGame();
      const { body } = await players[0].agent.get('/api/game').expect(200);
      expect(body.myCurrentGames[0].opponents.map(({ username }) => username)).to.deep.eq([
        'player1',
        'player2',
      ]);
    });

    it('Shows a two-player game with its one opponent', async () => {
      await createGame({ playerCount: 2 });
      const { body } = await players[1].agent.get('/api/game').expect(200);
      const [ entry ] = body.myCurrentGames;
      expect(entry.opponents).to.deep.eq([ { id: players[0].user.id, username: 'player0' } ]);
      expect(entry.ruleSet.playerCount).to.eq(2);
    });

    it('Leaves out games the user has no seat in', async () => {
      await createGame();
      const { body } = await players[3].agent.get('/api/game').expect(200);
      expect(body.myCurrentGames).to.have.length(0);
    });
  });

  describe('Listing spectatable games', () => {
    it('Sends player names without the user records', async () => {
      await createGame();
      const { body } = await players[3].agent.get('/api/game').expect(200);
      const [ entry ] = body.spectatableGames;
      expect(entry.players).to.deep.eq([
        { username: 'player0', pNum: 0 },
        { username: 'player1', pNum: 1 },
        { username: 'player2', pNum: 2 },
      ]);
      expect(entry).not.to.have.any.keys('p0', 'p1', 'p2');
      expect(JSON.stringify(body)).not.to.include('encryptedPassword');
    });

    it('Sends each game\'s rule set', async () => {
      await createGame();
      await createGame({ playerCount: 2 });
      const { body } = await players[3].agent.get('/api/game').expect(200);
      expect(body.spectatableGames.map(({ ruleSet }) => ruleSet.playerCount).sort()).to.deep.eq([ 2, 3 ]);
    });
  });

  describe('Game history', () => {
    it('Shows the third player their finished game, with both others as opponents', async () => {
      const game = await createGame({ status: GameStatus.FINISHED });
      const { body } = await players[2].agent.get('/api/game/history').expect(200);

      expect(body.totalCount).to.eq(1);
      const [ entry ] = body.finishedGames;
      expect(entry.id).to.eq(game.id);
      expect([ entry.p0, entry.p1, entry.p2 ]).to.deep.eq([
        { id: players[0].user.id, username: 'player0', isOpponent: true },
        { id: players[1].user.id, username: 'player1', isOpponent: true },
        { id: players[2].user.id, username: 'player2', isOpponent: false },
      ]);
    });

    it('Leaves two-player games without a third seat', async () => {
      await createGame({ playerCount: 2, status: GameStatus.FINISHED });
      const { body } = await players[1].agent.get('/api/game/history').expect(200);

      const [ entry ] = body.finishedGames;
      expect(entry).not.to.have.property('p2');
      expect(entry.p0.isOpponent).to.eq(true);
      expect(entry.p1.isOpponent).to.eq(false);
    });
  });

  describe('Season stats', () => {
    beforeEach(async () => {
      const now = dayjs.utc();
      await Season.create({
        name: 'Test Season',
        startTime: now.subtract(1, 'day').toDate(),
        endTime: now.add(1, 'month').toDate(),
      });
    });

    async function uniquePlayersThisWeek() {
      const { body: [ currentSeason ] } = await players[0].agent.get('/api/stats/seasons/current').expect(200);
      return currentSeason.uniquePlayersPerWeek[0];
    }

    it('Counts every player of a three-player game', async () => {
      await createGame({ status: GameStatus.FINISHED });
      expect(await uniquePlayersThisWeek()).to.eq(3);
    });

    it('Counts no empty third seat for a two-player game', async () => {
      await createGame({ playerCount: 2, status: GameStatus.FINISHED });
      expect(await uniquePlayersThisWeek()).to.eq(2);
    });
  });

  describe('Loading a fixture', () => {
    const fixture = {
      p0Hand: [ Card.ACE_OF_CLUBS ],
      p0Points: [],
      p0FaceCards: [],
      p1Hand: [ Card.ACE_OF_DIAMONDS ],
      p1Points: [],
      p1FaceCards: [],
    };

    async function latestRow(gameId) {
      const [ row ] = await GameStateRow.find({ gameId }).sort('id DESC')
        .limit(1);
      return row;
    }

    it('Still loads a two-player fixture', async () => {
      const game = await createGame({ playerCount: 2 });
      await request(globalThis.sailsApp).post(`/api/game/${game.id}/game-state`)
        .send(fixture)
        .expect(200);
      expect((await latestRow(game.id)).p2Hand).to.eq(null);
    });

    it('Refuses third-seat cards for a two-player game', async () => {
      const game = await createGame({ playerCount: 2 });
      const { body } = await request(globalThis.sailsApp).post(`/api/game/${game.id}/game-state`)
        .send({ ...fixture, p2Hand: [ Card.ACE_OF_HEARTS ] })
        .expect(400);
      expect(body.message).to.eq('p2Hand is for a seat this 2-player game doesn\'t have');
      expect(await latestRow(game.id)).to.eq(undefined);
    });

    it('Stages the third player\'s cards, dealing the rest of the cutthroat deck', async () => {
      const game = await createGame();
      await request(globalThis.sailsApp).post(`/api/game/${game.id}/game-state`)
        .send({ ...fixture, p2Hand: [ Card.ACE_OF_HEARTS ], p2SeenCards: [ Card.TWO_OF_CLUBS ] })
        .expect(200);

      const { players: staged, deck } = sails.helpers.gameStates.unpackGamestate(await latestRow(game.id), CUTTHROAT);
      expect(staged.map(({ hand }) => hand.map(({ id }) => id))).to.deep.eq([ [ 'AC' ], [ 'AD' ], [ 'AH' ] ]);
      expect(staged[2].seenCards.map(({ id }) => id)).to.deep.eq([ '2C' ]);
      // A seen card stays where it is rather than being taken out of the deal
      expect(deck.some(({ id }) => id === '2C')).to.eq(true);
      expect(deck.filter(({ id }) => [ 'XR', 'XB' ].includes(id))).to.have.length(2);
    });
  });
});
