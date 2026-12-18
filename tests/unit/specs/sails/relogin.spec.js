import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';

const PASSWORD = 'password123';
const OTHER_PASSWORD = 'otherpassword456';

const app = () => request(globalThis.sailsApp);

const signup = async (username, password = PASSWORD) => {
  const agent = request.agent(globalThis.sailsApp);
  const res = await agent.post('/api/user/signup').send({ username, password });
  expect(res.statusCode).toBe(200);
  return { agent, userId: res.body };
};

const reLogin = (agent, body) => agent.post('/api/user/reLogin').send(body);

const statusOf = async (agent) => {
  const res = await agent.get('/api/user/status');
  expect(res.statusCode).toBe(200);
  return res.body;
};

describe('reLogin', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Re-asserts the session\'s own account without a password', async () => {
    const { agent, userId } = await signup('myUser');

    const res = await reLogin(agent, { username: 'myUser' });
    expect(res.statusCode).toBe(200);
    expect(res.body.username).toBe('myUser');

    const status = await statusOf(agent);
    expect(status.id).toBe(userId);
    expect(status.authenticated).toBe(true);
  });

  it('Requires a password to take on another account', async () => {
    const { userId: otherId } = await signup('otherUser', OTHER_PASSWORD);
    const { agent, userId } = await signup('myUser');

    const res = await reLogin(agent, { username: 'otherUser' });
    expect(res.statusCode).toBe(400);

    // The session still holds the account it logged in with
    const status = await statusOf(agent);
    expect(status.id).toBe(userId);
    expect(status.id).not.toBe(otherId);
    expect(status.username).toBe('myUser');
  });

  it('Rejects another account when the password is wrong', async () => {
    await signup('otherUser', OTHER_PASSWORD);
    const { agent, userId } = await signup('myUser');

    const res = await reLogin(agent, { username: 'otherUser', password: 'wrongpassword' });
    expect(res.statusCode).toBe(400);

    const status = await statusOf(agent);
    expect(status.id).toBe(userId);
  });

  it('Switches to another account when its password is given', async () => {
    const { userId: otherId } = await signup('otherUser', OTHER_PASSWORD);
    const { agent } = await signup('myUser');

    const res = await reLogin(agent, { username: 'otherUser', password: OTHER_PASSWORD });
    expect(res.statusCode).toBe(200);
    expect(res.body.username).toBe('otherUser');

    const status = await statusOf(agent);
    expect(status.id).toBe(otherId);
    expect(status.username).toBe('otherUser');
  });

  it('Requires a password when there is no session', async () => {
    await signup('myUser');

    const res = await reLogin(app(), { username: 'myUser' });
    expect(res.statusCode).toBe(400);
  });
});
