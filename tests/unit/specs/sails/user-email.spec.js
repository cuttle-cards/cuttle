import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
dayjs.extend(utc);

const signup = async (username) => {
  const agent = request.agent(globalThis.sailsApp);
  const res = await agent.post('/api/user/signup').send({ username, password: 'password123' });
  expect(res.statusCode).toBe(200);
  return { agent, userId: res.body };
};

// Codes are hashed, so tests set a known code directly on the row
const setKnownCode = async (userId, code = '123456') => {
  await PendingAuthChange.updateOne({ user: userId }).set({
    code: sails.helpers.email.hashVerificationCode(code),
  });
  return code;
};

describe('User preferred email', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Requires login', async () => {
    const app = request(globalThis.sailsApp);
    const codeRes = await app.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(codeRes.statusCode).toBe(401);
    const verifyRes = await app.post('/api/user/email/verify').send({ code: '123456' });
    expect(verifyRes.statusCode).toBe(401);
  });

  it('Returns no email for a new user', async () => {
    const { agent } = await signup('myUser');
    const { body } = await agent.get('/api/user/status');
    expect(body.email).toBeNull();
    expect(body.promotional).toBe(false);
  });

  it('Rejects invalid email formats', async () => {
    const { agent } = await signup('myUser');
    for (const email of [ '', 'not-an-email', 'a@b', 'a b@c.com', 42 ]) {
      const res = await agent.post('/api/user/email/request-code').send({ email });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('emailPreference.error.invalidEmail');
    }
  });

  it('Verifies the address the code was actually for, not a stale read', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'first@example.com' });
    const code = await setKnownCode(userId);

    // The controller reads the pending change, then the helpers load it again. Swap the staged
    // address in that window, the way a second request-code from another tab would, so the code
    // being verified belongs to the NEW address while the controller still holds the old one
    const realVerifyCode = sails.helpers.pendingAuthChanges.verifyCode;
    const spy = vi.spyOn(sails.helpers.pendingAuthChanges, 'verifyCode')
      .mockImplementation(async (...args) => {
        await PendingAuthChange.updateOne({ user: userId })
          .set({ payload: { email: 'second@example.com', promotional: true } });
        return realVerifyCode(...args);
      });

    try {
      const res = await agent.post('/api/user/email/verify').send({ code });
      expect(res.statusCode).toBe(200);

      // The token was spent against the row staging second@, so that is the only address this
      // code proves control of. Saving first@ would mark it verified with no code ever checked
      const user = await User.findOne({ id: userId });
      expect(user.email).toBe('second@example.com');
      expect(user.promotional).toBe(true);
      expect(res.body.email).toBe('second@example.com');
    } finally {
      spy.mockRestore();
    }
  });

  it('Never serializes the email to a client', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    await agent.post('/api/user/email/verify').send({ code: await setKnownCode(userId) });

    // The record keeps the email for the server, but user records sent to clients never carry it
    const user = await User.findOne({ id: userId });
    expect(user.email).toBe('me@example.com');
    expect(JSON.stringify(user)).not.to.include('me@example.com');

    const { id } = await Game.create({ name: 'Test Game', p0: userId }).fetch();
    const game = await Game.findOne({ id }).populate('p0');
    expect(JSON.stringify(game)).not.to.include('me@example.com');
  });

  it('Does not persist the email until the code is verified', async () => {
    const { agent, userId } = await signup('myUser');

    const res = await agent.post('/api/user/email/request-code').send({ email: ' Me@Example.com ', promotional: true });
    expect(res.statusCode).toBe(200);

    expect((await User.findOne({ id: userId })).email).toBeNull();
    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.payload).toEqual({ email: 'me@example.com', promotional: true });
    expect(pending.code).toMatch(/^[a-f0-9]{64}$/);

    const code = await setKnownCode(userId);
    const verifyRes = await agent.post('/api/user/email/verify').send({ code });
    expect(verifyRes.statusCode).toBe(200);

    expect(verifyRes.body).toEqual({ email: 'me@example.com', promotional: true });
    const { body } = await agent.get('/api/user/status');
    expect(body.email).toBe('me@example.com');
    expect(body.promotional).toBe(true);

    // The completed change is gone
    expect(await PendingAuthChange.count({ user: userId })).toBe(0);
  });

  it('Keeps one pending change per user', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'first@example.com' });
    await PendingAuthChange.updateOne({ user: userId }).set({ codeSentAt: dayjs.utc().subtract(1, 'hour')
      .toDate() });
    await agent.post('/api/user/email/request-code').send({ email: 'second@example.com' });

    const rows = await PendingAuthChange.find({ user: userId });
    expect(rows).toHaveLength(1);
    expect(rows[0].payload.email).toBe('second@example.com');
  });

  it('Rate limits code requests', async () => {
    const { agent } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    const res = await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(res.statusCode).toBe(429);
    expect(res.body.message).toBe('emailPreference.error.tooManyRequests');
    expect(res.body.retryAfter).toBeGreaterThan(55);
    expect(res.body.retryAfter).toBeLessThanOrEqual(60);
  });

  it('Rejects wrong codes and locks after 5 attempts', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    const code = await setKnownCode(userId);

    for (let i = 0; i < 5; i++) {
      const res = await agent.post('/api/user/email/verify').send({ code: '000000' });
      expect(res.body.message).toBe('emailPreference.error.invalidCode');
    }
    const res = await agent.post('/api/user/email/verify').send({ code });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('emailPreference.error.codeExpired');
  });

  it('Rejects expired codes', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    const code = await setKnownCode(userId);
    await PendingAuthChange.updateOne({ user: userId }).set({ codeExpiresAt: dayjs.utc().subtract(1, 'second')
      .toDate() });

    const res = await agent.post('/api/user/email/verify').send({ code });
    expect(res.body.message).toBe('emailPreference.error.codeExpired');
  });

  it('Does not allow an email verified by another user', async () => {
    const { agent: firstAgent, userId: firstId } = await signup('firstUser');
    await firstAgent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    await firstAgent.post('/api/user/email/verify').send({ code: await setKnownCode(firstId) });

    // Requesting a code doesn't reveal that the address is taken
    const { agent: secondAgent, userId: secondId } = await signup('secondUser');
    const codeRes = await secondAgent.post('/api/user/email/request-code').send({ email: 'ME@example.com' });
    expect(codeRes.statusCode).toBe(200);

    // Only someone with the code, i.e. the mailbox owner, learns it's taken
    const res = await secondAgent.post('/api/user/email/verify').send({ code: await setKnownCode(secondId) });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('emailPreference.error.emailTaken');
    expect((await User.findOne({ id: secondId })).email).toBeNull();
  });

  it('Does not send a code for an email the user already verified', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    await agent.post('/api/user/email/verify').send({ code: await setKnownCode(userId) });

    const res = await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(res.statusCode).toBe(409);
    expect(res.body.message).toBe('emailPreference.error.emailTaken');
  });

  it('Returns 409 when another user verifies the same email first', async () => {
    const { agent: firstAgent, userId: firstId } = await signup('firstUser');
    const { agent: secondAgent, userId: secondId } = await signup('secondUser');
    await firstAgent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    const secondCode = await secondAgent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(secondCode.statusCode).toBe(200);

    await firstAgent.post('/api/user/email/verify').send({ code: await setKnownCode(firstId) });
    const res = await secondAgent.post('/api/user/email/verify').send({ code: await setKnownCode(secondId) });
    expect(res.statusCode).toBe(409);

    expect((await User.findOne({ id: secondId })).email).toBeNull();
  });

  it('Does not change the stored opt-in until the new email is verified', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'first@example.com', promotional: true });
    await agent.post('/api/user/email/verify').send({ code: await setKnownCode(userId) });

    // Start changing the email and opt out, but abandon before verifying
    await agent.post('/api/user/email/request-code').send({ email: 'second@example.com', promotional: false });
    const { body: abandoned } = await agent.get('/api/user/status');
    expect(abandoned.email).toBe('first@example.com');
    expect(abandoned.promotional).toBe(true);

    // Verifying applies the new opt-in along with the new email
    const res = await agent.post('/api/user/email/verify').send({ code: await setKnownCode(userId) });
    expect(res.body).toEqual({ email: 'second@example.com', promotional: false });
  });

  it('Does not start the cooldown when the email fails to send', async () => {
    const { agent, userId } = await signup('myUser');
    // Without gmail credentials the email helper fails in production instead of logging the code
    const { environment } = sails.config;
    sails.config.environment = 'production';
    try {
      const res = await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toBe('emailPreference.error.sendFailed');
    } finally {
      sails.config.environment = environment;
    }

    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.codeSentAt).toBeNull();
    expect(pending.sends).toBe(0);
    expect(await EmailSend.count({})).toBe(0);
    const retry = await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(retry.statusCode).toBe(200);
  });

  it('Does not let another account block an address', async () => {
    const { agent: firstAgent } = await signup('firstUser');
    const { agent: secondAgent } = await signup('secondUser');
    await firstAgent.post('/api/user/email/request-code').send({ email: 'me@example.com' });

    // Each account has its own cooldown, so one account requesting an address can't lock out
    // its real owner
    const res = await secondAgent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    expect(res.statusCode).toBe(200);
  });

  it('Waits longer after each unverified code', async () => {
    const { agent, userId } = await signup('myUser');
    const sendCode = () => agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    // Pretend the last code went out this many seconds ago
    const lastSentAgo = (seconds) => PendingAuthChange.updateOne({ user: userId })
      .set({ codeSentAt: dayjs.utc().subtract(seconds, 'second')
        .toDate() });

    const first = await sendCode();
    expect(first.body.retryAfter).toBe(60);

    // Each unverified send lengthens the wait: 60s, 2m, 5m, 15m, then 1h from then on
    for (const [ waited, nextWait ] of [ [ 61, 120 ], [ 121, 300 ], [ 301, 900 ], [ 901, 3600 ], [ 3601, 3600 ] ]) {
      await lastSentAgo(waited - 2);
      const tooSoon = await sendCode();
      expect(tooSoon.statusCode).toBe(429);
      await lastSentAgo(waited);
      const res = await sendCode();
      expect(res.statusCode).toBe(200);
      expect(res.body.retryAfter).toBe(nextWait);
    }
  });

  it('Resets the wait after a successful verification', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'first@example.com' });
    await PendingAuthChange.updateOne({ user: userId }).set({ sends: 4 });
    await agent.post('/api/user/email/verify').send({ code: await setKnownCode(userId) });

    // Succeeding destroys the row, so the next change starts from the shortest wait
    expect(await PendingAuthChange.count({ user: userId })).toBe(0);
    const res = await agent.post('/api/user/email/request-code').send({ email: 'second@example.com' });
    expect(res.statusCode).toBe(200);
    expect(res.body.retryAfter).toBe(60);
  });

  it('Stops sending once the daily cap is reached', async () => {
    const { agent: firstAgent } = await signup('firstUser');
    const { agent: secondAgent } = await signup('secondUser');
    const { agent: thirdAgent } = await signup('thirdUser');
    const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
    process.env.EMAIL_SEND_DAILY_CAP = '2';
    try {
      expect((await firstAgent.post('/api/user/email/request-code').send({ email: 'a@example.com' })).statusCode)
        .toBe(200);
      expect((await secondAgent.post('/api/user/email/request-code').send({ email: 'b@example.com' })).statusCode)
        .toBe(200);
      const capped = await thirdAgent.post('/api/user/email/request-code').send({ email: 'c@example.com' });
      expect(capped.statusCode).toBe(503);
      expect(capped.body.message).toBe('emailPreference.error.sendingPaused');

      // Sends older than 24 hours no longer count
      await EmailSend.update({}).set({ createdAt: dayjs.utc().subtract(25, 'hour')
        .toDate() });
      const afterWindow = await thirdAgent.post('/api/user/email/request-code').send({ email: 'c@example.com' });
      expect(afterWindow.statusCode).toBe(200);
      expect(await EmailSend.count({})).toBe(1);
    } finally {
      if (previousCap === undefined) {
        delete process.env.EMAIL_SEND_DAILY_CAP;
      } else {
        process.env.EMAIL_SEND_DAILY_CAP = previousCap;
      }
    }
  });

  it('Sends only one code when requests race', async () => {
    const { agent, userId } = await signup('myUser');
    const sendCode = () => agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });

    // First request creates the row, the rest race to update it after the cooldown
    const firstRace = await Promise.all([ sendCode(), sendCode(), sendCode() ]);
    expect(firstRace.filter((res) => res.statusCode === 200)).toHaveLength(1);

    await PendingAuthChange.updateOne({ user: userId }).set({ codeSentAt: dayjs.utc().subtract(1, 'hour')
      .toDate() });
    const secondRace = await Promise.all([ sendCode(), sendCode(), sendCode() ]);
    expect(secondRace.filter((res) => res.statusCode === 200)).toHaveLength(1);
    expect(secondRace.filter((res) => res.statusCode === 429)).toHaveLength(2);
    // Requests that lose the race give back the send they reserved against the daily cap
    expect(await EmailSend.count({})).toBe(2);
  });

  it('Does not let parallel requests exceed the daily cap', async () => {
    const agents = [];
    for (let i = 0; i < 5; i++) {
      agents.push((await signup(`user${i}`)).agent);
    }
    const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
    process.env.EMAIL_SEND_DAILY_CAP = '2';
    try {
      const results = await Promise.all(agents.map((agent, i) =>
        agent.post('/api/user/email/request-code').send({ email: `user${i}@example.com` })));
      const sent = results.filter((res) => res.statusCode === 200);
      expect(sent.length).toBeLessThanOrEqual(2);
      expect(results.filter((res) => res.statusCode === 503)).toHaveLength(results.length - sent.length);
      // Only sends that went out stay reserved
      expect(await EmailSend.count({})).toBe(sent.length);
    } finally {
      if (previousCap === undefined) {
        delete process.env.EMAIL_SEND_DAILY_CAP;
      } else {
        process.env.EMAIL_SEND_DAILY_CAP = previousCap;
      }
    }
  });

  it('Does not allow parallel guesses past the attempt limit', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'me@example.com' });
    await setKnownCode(userId);
    const guess = () => agent.post('/api/user/email/verify').send({ code: '000000' });

    await Promise.all(Array.from({ length: 10 }, guess));

    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.attempts).toBeLessThanOrEqual(5);
  });

  it('Does not save an email whose code was replaced by a newer request', async () => {
    const { agent, userId } = await signup('myUser');
    await agent.post('/api/user/email/request-code').send({ email: 'first@example.com' });
    const staleCode = await setKnownCode(userId);

    // A newer request replaces the code, so the one the user is holding is dead
    await PendingAuthChange.updateOne({ user: userId }).set({ codeSentAt: dayjs.utc().subtract(1, 'hour')
      .toDate() });
    await agent.post('/api/user/email/request-code').send({ email: 'second@example.com' });

    const res = await agent.post('/api/user/email/verify').send({ code: staleCode });
    expect(res.statusCode).toBe(400);
    expect((await User.findOne({ id: userId })).email).toBeNull();
  });
});
