import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
dayjs.extend(utc);

import PendingAuthType from '../../../../utils/PendingAuthType.json';

const PASSWORD = 'password123';
const NEW_PASSWORD = 'newpassword456';

const signup = async (username) => {
  const agent = request.agent(globalThis.sailsApp);
  const res = await agent.post('/api/user/signup').send({ username, password: PASSWORD });
  expect(res.statusCode).toBe(200);
  return { agent, userId: res.body };
};

// Verifies an email for a user the way the add-email flow would, so the reset flow has an
// address to resolve an account from
const withVerifiedEmail = async (username, email) => {
  const { agent, userId } = await signup(username);
  await User.updateOne({ id: userId }).set({ email });
  return { agent, userId, email };
};

// Codes are hashed, so tests set a known code directly on the row
const setKnownCode = async (userId, code = '123456') => {
  await PendingAuthChange.updateOne({ user: userId }).set({
    code: sails.helpers.email.hashVerificationCode(code),
  });
  return code;
};

const app = () => request(globalThis.sailsApp);

const requestCode = (email) => app().post('/api/user/password/forgot')
  .send({ email });
const verifyCode = (email, code) => app().post('/api/user/password/verify-code')
  .send({ email, code });
const reset = (email, resetToken, password) =>
  app().post('/api/user/password/reset')
    .send({ email, resetToken, password });

// Walks a user from "forgot my password" to a token, the way the client does
const tokenFor = async (userId, email) => {
  await requestCode(email);
  const code = await setKnownCode(userId);
  const res = await verifyCode(email, code);
  expect(res.statusCode).toBe(200);
  return res.body.resetToken;
};

const canLogIn = async (username, password) => {
  const res = await app().post('/api/user/login')
    .send({ username, password });
  return res.statusCode === 200;
};

describe('Password reset', () => {
  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
  });

  it('Does not require login', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    const res = await requestCode(email);
    expect(res.statusCode).toBe(200);
  });

  it('Rejects invalid email formats', async () => {
    const res = await requestCode('not-an-email');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('emailPreference.error.invalidEmail');
  });

  it('Answers the same for an unknown email and sends nothing', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    const known = await requestCode(email);
    const unknown = await requestCode('nobody@example.com');

    expect(unknown.statusCode).toBe(known.statusCode);
    expect(unknown.body).toEqual(known.body);
    // Only the real account's code was sent
    expect(await EmailSend.count({})).toBe(1);
    expect(await PendingAuthChange.count({})).toBe(1);
  });

  it('Does not reveal the cooldown', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    const first = await requestCode(email);
    // The second is inside the cooldown, so no code goes out, but the answer is unchanged
    const second = await requestCode(email);

    expect(second.statusCode).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(await EmailSend.count({})).toBe(1);
  });

  it('Resets the password and logs the user in', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const resetToken = await tokenFor(userId, email);

    const res = await reset(email, resetToken, NEW_PASSWORD);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(userId);

    expect(await canLogIn('myUser', NEW_PASSWORD)).toBe(true);
    expect(await canLogIn('myUser', PASSWORD)).toBe(false);
    // The completed change is gone
    expect(await PendingAuthChange.count({})).toBe(0);
  });

  it('Returns a session the user can act with', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const agent = request.agent(globalThis.sailsApp);
    await agent.post('/api/user/password/forgot').send({ email });
    const code = await setKnownCode(userId);
    const { body: { resetToken } } = await agent.post('/api/user/password/verify-code').send({ email, code });
    await agent.post('/api/user/password/reset').send({ email, resetToken, password: NEW_PASSWORD });

    const status = await agent.get('/api/user/status');
    expect(status.body.authenticated).toBe(true);
    expect(status.body.id).toBe(userId);
  });

  it('Rejects a wrong code and locks after 5 attempts', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await requestCode(email);
    const code = await setKnownCode(userId);

    for (let i = 0; i < 5; i++) {
      const wrong = await verifyCode(email, '000000');
      expect(wrong.statusCode).toBe(400);
      expect(wrong.body.message).toBe('forgotPassword.error.invalidCode');
    }
    // The real code no longer works either
    expect((await verifyCode(email, code)).statusCode).toBe(400);
  });

  it('Rejects an expired code', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await requestCode(email);
    const code = await setKnownCode(userId);
    await PendingAuthChange.updateOne({ user: userId }).set({
      codeExpiresAt: dayjs.utc().subtract(1, 'minute')
        .toDate(),
    });

    expect((await verifyCode(email, code)).statusCode).toBe(400);
  });

  it('Answers an unknown email exactly like a wrong code', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await requestCode(email);
    await setKnownCode(userId);

    const wrongCode = await verifyCode(email, '000000');
    const unknownEmail = await verifyCode('nobody@example.com', '123456');

    expect(unknownEmail.statusCode).toBe(wrongCode.statusCode);
    expect(unknownEmail.body).toEqual(wrongCode.body);
  });

  it('Spends a token only once', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const resetToken = await tokenFor(userId, email);

    expect((await reset(email, resetToken, NEW_PASSWORD)).statusCode).toBe(200);

    const replayed = await reset(email, resetToken, 'thirdpassword789');
    expect(replayed.statusCode).toBe(400);
    expect(replayed.body.message).toBe('forgotPassword.error.invalidToken');
    expect(replayed.body.message).not.toMatch(/^pendingAuthChange\./);
    // The replay didn't take
    expect(await canLogIn('myUser', NEW_PASSWORD)).toBe(true);
  });

  it('Rejects an expired token', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const resetToken = await tokenFor(userId, email);
    await PendingAuthChange.updateOne({ user: userId }).set({
      tokenExpiresAt: dayjs.utc().subtract(1, 'minute')
        .toDate(),
    });

    expect((await reset(email, resetToken, NEW_PASSWORD)).statusCode).toBe(400);
    expect(await canLogIn('myUser', PASSWORD)).toBe(true);
  });

  it('Rejects a forged token', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await tokenFor(userId, email);

    const res = await reset(email, 'a'.repeat(64), NEW_PASSWORD);
    expect(res.statusCode).toBe(400);
    expect(await canLogIn('myUser', PASSWORD)).toBe(true);
  });

  it('Requires a password of at least eight characters', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const resetToken = await tokenFor(userId, email);

    expect((await reset(email, resetToken, 'short')).statusCode).toBe(400);
    // The policy rejected it before the token was spent, so the user can still finish
    expect((await reset(email, resetToken, NEW_PASSWORD)).statusCode).toBe(200);
  });

  it('Replaces a pending change of another type', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await PendingAuthChange.create({
      user: userId,
      pendingAuthType: PendingAuthType.EMAIL,
      email: 'other@example.com',
      promotional: true,
      code: sails.helpers.email.hashVerificationCode('999999'),
      codeExpiresAt: dayjs.utc().add(10, 'minute')
        .toDate(),
    }).fetch();

    await requestCode(email);

    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.pendingAuthType).toBe(PendingAuthType.PASSWORD);
    // The staged address and its opt-in went with the change they belonged to
    expect(pending.email).toBe(email);
    expect(pending.promotional).toBe(false);
    // One row per user: the email change was replaced, not kept alongside
    expect(await PendingAuthChange.count({})).toBe(1);
    // The email change's code is dead
    expect((await verifyCode(email, '999999')).statusCode).toBe(400);
  });

  it('Does not let a token for another type reset a password', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    const resetToken = await tokenFor(userId, email);
    // The same row, now carrying an email change rather than a password reset
    await PendingAuthChange.updateOne({ user: userId }).set({ pendingAuthType: PendingAuthType.EMAIL });

    const res = await reset(email, resetToken, NEW_PASSWORD);
    expect(res.statusCode).toBe(400);
    expect(await canLogIn('myUser', PASSWORD)).toBe(true);
  });

  it('Shares one cooldown across change types for the same user', async () => {
    const { agent, email } = await withVerifiedEmail('myUser', 'me@example.com');

    expect((await requestCode(email)).statusCode).toBe(200);
    // One pending change per user, so the reset's cooldown covers the add-email flow too
    const tooSoon = await agent.post('/api/user/email/request-code').send({ email: 'other@example.com' });
    expect(tooSoon.statusCode).toBe(429);
  });

  it('Does not allow parallel guesses past the attempt limit', async () => {
    const { userId, email } = await withVerifiedEmail('myUser', 'me@example.com');
    await requestCode(email);
    const code = await setKnownCode(userId);

    const results = await Promise.all(Array.from({ length: 10 }, () => verifyCode(email, '000000')));

    // Every guess was refused, and contention never let the attempt counter run past the cap
    expect(results.every((res) => res.statusCode === 400)).toBe(true);
    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.attempts).toBeLessThanOrEqual(5);

    // Spending the remaining attempts still locks the code out
    for (let i = pending.attempts; i < 5; i++) {
      await verifyCode(email, '000000');
    }
    expect((await verifyCode(email, code)).statusCode).toBe(400);
  });

  it('Sends only one code when requests race', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    await Promise.all([ requestCode(email), requestCode(email), requestCode(email) ]);

    // Losers give back the send they reserved against the daily cap
    expect(await EmailSend.count({})).toBe(1);
  });

  it('Stops sending once the daily cap is reached', async () => {
    const { email } = await withVerifiedEmail('firstUser', 'a@example.com');
    const second = await withVerifiedEmail('secondUser', 'b@example.com');
    const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
    process.env.EMAIL_SEND_DAILY_CAP = '1';
    try {
      expect((await requestCode(email)).statusCode).toBe(200);

      const capped = await requestCode(second.email);
      expect(capped.statusCode).toBe(503);
      expect(capped.body.message).toBe('forgotPassword.error.sendingPaused');
    } finally {
      if (previousCap === undefined) {
        delete process.env.EMAIL_SEND_DAILY_CAP;
      } else {
        process.env.EMAIL_SEND_DAILY_CAP = previousCap;
      }
    }
  });

  it('Signs out other sessions but keeps the one that reset the password', async () => {
    const { email, userId } = await withVerifiedEmail('myUser', 'me@example.com');

    // Somebody else is already signed in to this account on another device
    const intruder = request.agent(globalThis.sailsApp);
    const loggedIn = await intruder.post('/api/user/login')
      .send({ username: 'myUser', password: PASSWORD });
    expect(loggedIn.statusCode).toBe(200);
    expect((await intruder.get('/api/user/status')).body.authenticated).toBe(true);

    // The owner recovers the account from a fresh session
    const owner = request.agent(globalThis.sailsApp);
    await owner.post('/api/user/password/forgot').send({ email });
    const code = await setKnownCode(userId);
    const verified = await owner.post('/api/user/password/verify-code')
      .send({ email, code });
    expect(verified.statusCode).toBe(200);
    const reset = await owner.post('/api/user/password/reset')
      .send({ email, resetToken: verified.body.resetToken, password: NEW_PASSWORD });
    expect(reset.statusCode).toBe(200);

    // The intruder is out, and the owner is still in
    expect((await intruder.get('/api/user/status')).body.authenticated).toBeFalsy();
    expect((await owner.get('/api/user/status')).body.authenticated).toBe(true);
  });

  it('Does not make a registered address wait for delivery, which would time it apart', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    const SEND_MS = 1500;
    const sendSpy = vi.spyOn(sails.helpers.email, 'sendVerificationEmail')
      .mockImplementation(() => new Promise((resolve) => setTimeout(resolve, SEND_MS)));

    try {
      const knownStarted = Date.now();
      const known = await requestCode(email);
      const knownMs = Date.now() - knownStarted;

      const unknownStarted = Date.now();
      const unknown = await requestCode('nobody@example.com');
      const unknownMs = Date.now() - unknownStarted;

      expect(known.statusCode).toBe(200);
      expect(unknown.statusCode).toBe(200);
      // The registered address must not carry the cost of the send. A wide margin keeps this
      // from flaking: the point is that delivery is off the response path, not an exact time
      expect(knownMs).toBeLessThan(SEND_MS / 2);
      expect(sendSpy).toHaveBeenCalledTimes(1);
      sails.log.info(`known ${knownMs}ms vs unknown ${unknownMs}ms, send stubbed at ${SEND_MS}ms`);
    } finally {
      sendSpy.mockRestore();
    }
  });

  it('Answers the same for known and unknown addresses once sending is paused', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
    process.env.EMAIL_SEND_DAILY_CAP = '1';
    try {
      // Fill the shared cap, which a caller can do through accounts they control
      expect((await requestCode(email)).statusCode).toBe(200);

      // With the quota full, a registered address must not be distinguishable from an unknown
      // one. Checking the cap only on the path that sends would make the registered address 503
      // and the unknown one 200
      const known = await requestCode(email);
      const unknown = await requestCode('nobody@example.com');
      expect(known.statusCode).toBe(unknown.statusCode);
      expect(known.body).toEqual(unknown.body);
      expect(known.statusCode).toBe(503);
    } finally {
      if (previousCap === undefined) {
        delete process.env.EMAIL_SEND_DAILY_CAP;
      } else {
        process.env.EMAIL_SEND_DAILY_CAP = previousCap;
      }
    }
  });

  it('Shares the daily cap with the add-email flow', async () => {
    const { email } = await withVerifiedEmail('resettingUser', 'me@example.com');
    // A different account, so this tests the shared cap rather than one user's own cooldown
    const { agent } = await signup('addingUser');
    const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
    process.env.EMAIL_SEND_DAILY_CAP = '1';
    try {
      expect((await requestCode(email)).statusCode).toBe(200);
      // The reset used the only send left, so the add-email flow is paused too
      const capped = await agent.post('/api/user/email/request-code').send({ email: 'other@example.com' });
      expect(capped.statusCode).toBe(503);
    } finally {
      if (previousCap === undefined) {
        delete process.env.EMAIL_SEND_DAILY_CAP;
      } else {
        process.env.EMAIL_SEND_DAILY_CAP = previousCap;
      }
    }
  });
});
