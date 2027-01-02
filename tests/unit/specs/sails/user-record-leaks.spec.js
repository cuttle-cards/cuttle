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

// The password hash must never reach a client, whether sent directly or inside a populated record
describe('User records sent to clients', () => {
  let players;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    vi.spyOn(sails.sockets, 'join').mockImplementation(() => {});
    vi.spyOn(sails.sockets, 'blast').mockImplementation(() => {});
    players = [];
    for (const username of [ 'player0', 'player1' ]) {
      players.push(await signupPlayer(username));
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Serializing a user', () => {
    it('Leaves out the password hash, but keeps it on the record for the server', async () => {
      const user = await User.findOne({ id: players[0].user.id });
      expect(user.encryptedPassword).to.be.a('string');
      expect(JSON.parse(JSON.stringify(user))).to.deep.include({ id: user.id, username: 'player0' });
      expect(JSON.stringify(user)).not.to.include('encryptedPassword');
    });

    it('Leaves it out of populated records too', async () => {
      const { id } = await Game.create({ name: 'Test Game', p0: players[0].user.id }).fetch();
      const game = await Game.findOne({ id }).populate('p0');
      expect(game.p0.encryptedPassword).to.be.a('string');
      expect(JSON.stringify(game)).not.to.include('encryptedPassword');
    });
  });

  it('Sends the open-games list only usernames', async () => {
    await Game.create({ name: 'Test Game', status: GameStatus.CREATED, p0: players[0].user.id });
    const { body } = await players[1].agent.get('/api/game').expect(200);

    const [ openGame ] = body.openGames;
    expect(openGame.players).to.deep.eq([ { username: 'player0', pNum: 0 } ]);
    expect(openGame).not.to.have.property('p0');
    expect(JSON.stringify(body)).not.to.include('encryptedPassword');
  });

  it('Sends a joining player only the seated usernames', async () => {
    const { body: { gameId } } = await players[0].agent.post('/api/game')
      .send({ gameName: 'Test Game' })
      .expect(200);
    await players[0].agent.post(`/api/game/${gameId}/join`).expect(200);

    const { body } = await players[1].agent.post(`/api/game/${gameId}/join`).expect(200);
    expect(body.pNum).to.eq(1);
    expect(body.game.p0).to.eq('player0');
    expect(body.game.players).to.deep.eq([
      { username: 'player0', pNum: 0 },
      { username: 'player1', pNum: 1 },
    ]);
    expect(JSON.stringify(body)).not.to.include('encryptedPassword');
  });
});
