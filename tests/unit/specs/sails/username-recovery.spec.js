import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';

const PASSWORD = 'password123';

const signup = async (username) => {
  const agent = request.agent(globalThis.sailsApp);
  const res = await agent.post('/api/user/signup').send({ username, password: PASSWORD });
  expect(res.statusCode).toBe(200);
  return { agent, userId: res.body };
};

// Verifies an email the way the add-email flow would, so recovery has an address to resolve
// an account from
const withVerifiedEmail = async (username, email) => {
  const { agent, userId } = await signup(username);
  await User.updateOne({ id: userId }).set({ email });
  return { agent, userId, email, username };
};

const app = () => request(globalThis.sailsApp);

const requestUsername = (email) => app()
  .post('/api/user/username/forgot')
  .send({ email });

const requestPasswordCode = (email) => app()
  .post('/api/user/password/forgot')
  .send({ email });

// Delivery is detached, so nothing it does has happened yet when the response arrives. Long
// enough for the helper to run and write, short enough to keep the suite quick
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

// For a detached effect we expect to see: polls so a slow write doesn't flake, and fails on the
// deadline rather than hanging
const until = async (predicate, timeoutMs = 2000) => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await predicate()) {
      return true;
    }
    if (Date.now() >= deadline) {
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const withCap = async (cap, run) => {
  const previousCap = process.env.EMAIL_SEND_DAILY_CAP;
  process.env.EMAIL_SEND_DAILY_CAP = String(cap);
  try {
    await run();
  } finally {
    if (previousCap === undefined) {
      delete process.env.EMAIL_SEND_DAILY_CAP;
    } else {
      process.env.EMAIL_SEND_DAILY_CAP = previousCap;
    }
  }
};

describe('Username recovery', () => {
  let sendSpy;

  beforeEach(async () => {
    await sails.helpers.wipeDatabase();
    // Nothing leaves the app in tests, and spying is how we assert a reminder went out at all
    sendSpy = vi.spyOn(sails.helpers.email, 'sendUsernameEmail').mockResolvedValue(undefined);
  });

  // Without this each spy wraps the last one, so a single send registers on all of them and
  // every call count in the suite reads high
  afterEach(() => {
    sendSpy.mockRestore();
  });

  it('Does not require login', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    const res = await requestUsername(email);
    expect(res.statusCode).toBe(200);
  });

  it('Rejects invalid email formats', async () => {
    const res = await requestUsername('not-an-email');
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe('emailPreference.error.invalidEmail');
  });

  it('Emails the username on the account', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    const res = await requestUsername(email);

    expect(res.statusCode).toBe(200);
    expect(await until(() => sendSpy.mock.calls.length === 1)).toBe(true);
    expect(sendSpy).toHaveBeenCalledWith(email, 'myUser');
  });

  it('Mails no code and stages nothing to confirm', async () => {
    const codeSpy = vi.spyOn(sails.helpers.email, 'sendVerificationEmail').mockResolvedValue(undefined);
    try {
      const { email } = await withVerifiedEmail('myUser', 'me@example.com');

      await requestUsername(email);
      await settle();

      expect(codeSpy).not.toHaveBeenCalled();
      expect(await PendingAuthChange.count({})).toBe(0);
    } finally {
      codeSpy.mockRestore();
    }
  });

  it('Answers the same for an unknown email and sends nothing', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    const known = await requestUsername(email);
    const unknown = await requestUsername('nobody@example.com');
    await settle();

    expect(unknown.statusCode).toBe(known.statusCode);
    expect(unknown.body).toEqual(known.body);
    // Only the real account was mailed
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(await EmailSend.count({})).toBe(1);
  });

  it('Changes nothing about the account', async () => {
    const { email, userId } = await withVerifiedEmail('myUser', 'me@example.com');
    const before = await User.findOne({ id: userId });

    await requestUsername(email);
    await settle();

    expect(await User.findOne({ id: userId })).toEqual(before);
  });

  it('Leaves a password reset in flight untouched', async () => {
    const { email, userId } = await withVerifiedEmail('myUser', 'me@example.com');
    // The owner starts a reset, so a code is pending
    await requestPasswordCode(email);
    const pending = await PendingAuthChange.findOne({ user: userId });
    expect(pending.code).toBeTruthy();

    // Anyone who knows the address can hit this endpoint. Writing no pending row is what keeps
    // it from clearing the code the owner is about to enter
    await requestUsername(email);
    await settle();

    expect(await PendingAuthChange.findOne({ user: userId })).toEqual(pending);
  });

  it('Sends every time it is asked', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    await requestUsername(email);
    await requestUsername(email);

    // No per user cooldown by design: the daily cap is the only thing that stops a send
    expect(await until(() => sendSpy.mock.calls.length === 2)).toBe(true);
    expect(await EmailSend.count({})).toBe(2);
  });

  it('Stops sending once the daily cap is reached', async () => {
    const { email } = await withVerifiedEmail('firstUser', 'a@example.com');
    const second = await withVerifiedEmail('secondUser', 'b@example.com');

    await withCap(1, async () => {
      expect((await requestUsername(email)).statusCode).toBe(200);
      await settle();

      const capped = await requestUsername(second.email);
      expect(capped.statusCode).toBe(503);
      expect(capped.body.message).toBe('forgotUsername.error.sendingPaused');
    });
  });

  it('Answers the same for known and unknown addresses once sending is paused', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');

    await withCap(1, async () => {
      // Fill the shared cap, which a caller can do through accounts they control
      expect((await requestUsername(email)).statusCode).toBe(200);
      await settle();

      // With the quota full, a registered address must not be distinguishable from an unknown
      // one. Checking the cap only on the path that sends would make the registered address 503
      // and the unknown one 200
      const known = await requestUsername(email);
      const unknown = await requestUsername('nobody@example.com');
      expect(known.statusCode).toBe(unknown.statusCode);
      expect(known.body).toEqual(unknown.body);
      expect(known.statusCode).toBe(503);
    });
  });

  it('Shares the daily cap with the password reset flow', async () => {
    const { email } = await withVerifiedEmail('recoveringUser', 'me@example.com');
    // A different account, so the cap is what stops the second send, not anything per user
    await withVerifiedEmail('resettingUser', 'other@example.com');

    await withCap(1, async () => {
      expect((await requestUsername(email)).statusCode).toBe(200);
      await settle();

      const capped = await requestPasswordCode('other@example.com');
      expect(capped.statusCode).toBe(503);
    });
  });

  it('Does not make a registered address wait for delivery, which would time it apart', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    const SEND_MS = 1500;
    sendSpy.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, SEND_MS)));

    const knownStarted = Date.now();
    const known = await requestUsername(email);
    const knownMs = Date.now() - knownStarted;

    const unknownStarted = Date.now();
    const unknown = await requestUsername('nobody@example.com');
    const unknownMs = Date.now() - unknownStarted;

    expect(known.statusCode).toBe(200);
    expect(unknown.statusCode).toBe(200);
    // The registered address must not carry the cost of the send. A wide margin keeps this
    // from flaking: the point is that delivery is off the response path, not an exact time
    expect(knownMs).toBeLessThan(SEND_MS / 2);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    sails.log.info(`known ${knownMs}ms vs unknown ${unknownMs}ms, send stubbed at ${SEND_MS}ms`);
  });

  it('Does not count a reminder that failed to send against the cap', async () => {
    const { email } = await withVerifiedEmail('myUser', 'me@example.com');
    sendSpy.mockRejectedValueOnce(new Error('smtp is down'));

    await requestUsername(email);

    expect(await until(async () => (await EmailSend.count({})) === 0)).toBe(true);
  });
});
