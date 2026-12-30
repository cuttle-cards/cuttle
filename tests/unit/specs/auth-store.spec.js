import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

const socket = vi.hoisted(() => ({ get: vi.fn(), disconnect: vi.fn(), reconnect: vi.fn() }));
const reconnectSockets = vi.hoisted(() => vi.fn());

vi.mock('@/plugins/sails', () => ({ io: { socket }, reconnectSockets }));

const { useAuthStore } = await import('@/stores/auth');

const identity = { id: 1, user: 7, provider: 'discord', providerId: '123', providerUsername: 'alice#1' };

const status = (overrides = {}) => ({
  authenticated: true,
  id: 7,
  username: 'alice',
  identities: [ identity ],
  email: 'alice@example.com',
  promotional: true,
  ...overrides,
});

const response = (body, statusCode = 200) => ({
  ok: statusCode === 200,
  status: statusCode,
  json: async () => body,
});

// Makes the next fetch wait until the returned function is called with its response
const deferFetch = () => {
  let respond;
  fetch.mockReturnValueOnce(new Promise((resolve) => {
    respond = resolve;
  }));
  return respond;
};

const answerReLogin = (body, statusCode = 200) => {
  socket.get.mockImplementationOnce((_url, _data, callback) => callback(body, { statusCode }));
};

describe('auth store', () => {
  let store;
  let storage;

  beforeEach(() => {
    vi.resetAllMocks();
    storage = {};
    vi.stubGlobal('fetch', vi.fn());
    // Like the real one, only holds strings
    vi.stubGlobal('localStorage', {
      getItem: (key) => storage[key] ?? null,
      setItem: (key, value) => {
        storage[key] = String(value);
      },
    });
    setActivePinia(createPinia());
    store = useAuthStore();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Starts out not knowing whether the user is logged in or returning', () => {
    expect(store.authenticated).toBe(null);
    expect(store.isReturningUser).toBe(null);
    expect(store.mustReauthenticate).toBe(false);
  });

  describe('requestStatus', () => {
    it('Loads the logged in user', async () => {
      fetch.mockResolvedValueOnce(response(status()));
      await store.requestStatus();

      expect(store.authenticated).toBe(true);
      expect(store.userId).toBe(7);
      expect(store.username).toBe('alice');
      expect(store.identities).toEqual([ identity ]);
      expect(store.email).toBe('alice@example.com');
      expect(store.promotional).toBe(true);
      expect(store.hasLoadedEmail).toBe(true);
    });

    it('Knows the user is logged out afterward, and only asks again when forced', async () => {
      fetch.mockResolvedValue(response({ authenticated: false }));
      await store.requestStatus();
      expect(store.authenticated).toBe(false);

      await store.requestStatus();
      expect(fetch).toHaveBeenCalledTimes(1);

      await store.requestStatus(true);
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('Asks again once authenticated is reset to null', async () => {
      store.authSuccess('alice', 7);
      store.authenticated = null;
      fetch.mockResolvedValueOnce(response(status()));
      await store.requestStatus();

      expect(store.authenticated).toBe(true);
    });

    it('Tells a user without an email apart from an email that was not sent', async () => {
      const { email: _email, promotional: _promotional, ...withoutEmail } = status();
      fetch.mockResolvedValueOnce(response(withoutEmail));
      await store.requestStatus();
      expect(store.hasLoadedEmail).toBe(false);

      fetch.mockResolvedValueOnce(response(status({ email: null, promotional: false })));
      await store.requestStatus(true);
      expect(store.hasLoadedEmail).toBe(true);
      expect(store.email).toBe(null);
    });

    it('Logs out when the request fails', async () => {
      store.authSuccess('alice', 7);
      fetch.mockRejectedValueOnce(new Error('offline'));
      await store.requestStatus(true);

      expect(store.authenticated).toBe(false);
      expect(store.username).toBe(null);
    });

    it('Ignores a response that arrives after the account changed', async () => {
      const respond = deferFetch();
      const pending = store.requestStatus();
      store.authSuccess('bob', 8);
      respond(response(status()));
      await pending;

      expect(store.username).toBe('bob');
      expect(store.userId).toBe(8);
      expect(store.hasLoadedEmail).toBe(false);
    });
  });

  describe('Logging in and out', () => {
    it.each([
      [ 'requestLogin', '/api/user/login' ],
      [ 'requestSignup', '/api/user/signup' ],
    ])('%s logs the user in, also when called detached from the store', async (action, url) => {
      const { [action]: request } = store;
      fetch.mockResolvedValueOnce(response(7));
      await request({ username: 'alice', password: 'secret123' });

      expect(fetch.mock.calls[0][0]).toBe(url);
      expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ username: 'alice', password: 'secret123' });
      expect(reconnectSockets).toHaveBeenCalled();
      expect(store.authenticated).toBe(true);
      expect(store.userId).toBe(7);
      expect(store.getIsReturningUser()).toBe(true);
    });

    it('Rejects with the message of a failed login', async () => {
      fetch.mockResolvedValueOnce(response({ message: 'login.snackbar.userNotFound' }, 400));

      await expect(store.requestLogin({ username: 'alice', password: 'secret123' }))
        .rejects.toThrow('login.snackbar.userNotFound');
      expect(store.authenticated).toBe(false);
      expect(store.getIsReturningUser()).toBe(false);
    });

    it('Clears the account on logout, even when the request fails', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      fetch.mockResolvedValueOnce(response(status()));
      await store.requestStatus();
      fetch.mockRejectedValueOnce(new Error('offline'));
      await store.requestLogout();

      expect(store.authenticated).toBe(false);
      expect(store.username).toBe(null);
      expect(store.identities).toEqual([]);
      expect(store.email).toBe(null);
      expect(store.hasLoadedEmail).toBe(false);
    });
  });

  describe('requestReauthenticate', () => {
    beforeEach(() => {
      store.mustReauthenticate = true;
    });

    it('Logs the user in without an id, since reLogin only answers with the username', async () => {
      store.authSuccess('alice', 7);
      answerReLogin({ username: 'alice' });
      await store.requestReauthenticate({ username: 'alice', password: 'secret123' });

      expect(store.mustReauthenticate).toBe(false);
      expect(store.authenticated).toBe(true);
      expect(store.username).toBe('alice');
      expect(store.userId).toBe(null);
    });

    it('Keeps asking to reauthenticate after a wrong password', async () => {
      answerReLogin({ message: 'login.snackbar.incorrectPassword' }, 400);

      await expect(store.requestReauthenticate({ username: 'alice', password: 'wrong' }))
        .rejects.toBe('login.snackbar.incorrectPassword');
      expect(store.mustReauthenticate).toBe(true);
      expect(store.authenticated).toBe(false);
    });
  });

  describe('getIsReturningUser', () => {
    it('Is false for a new visitor and true once they have logged in', () => {
      expect(store.getIsReturningUser()).toBe(false);

      store.setIsReturningUser();
      expect(storage).toEqual({ isReturningUser: 'true' });
      expect(store.getIsReturningUser()).toBe(true);
    });

    it('Reads a boolean from local storage', () => {
      storage.isReturningUser = 'true';
      expect(store.getIsReturningUser()).toBe(true);
    });
  });

  describe('Email and password', () => {
    it('Passes on the cooldown when an email code is refused', async () => {
      fetch.mockResolvedValueOnce(response({ message: 'emailPreference.error.tooManyRequests', retryAfter: 30 }, 429));

      await expect(store.requestEmailCode('alice@example.com', true))
        .rejects.toMatchObject({ message: 'emailPreference.error.tooManyRequests', retryAfter: 30 });
    });

    it('Stores a verified email', async () => {
      store.authSuccess('alice', 7);
      fetch.mockResolvedValueOnce(response({ email: 'alice@example.com', promotional: true }));

      expect(await store.verifyEmailCode('123456')).toBe(true);
      expect(store.email).toBe('alice@example.com');
      expect(store.promotional).toBe(true);
    });

    it('Does not apply a verified email to another account', async () => {
      store.authSuccess('alice', 7);
      const respond = deferFetch();
      const pending = store.verifyEmailCode('123456');
      store.authSuccess('bob', 8);
      respond(response({ email: 'alice@example.com', promotional: true }));

      expect(await pending).toBe(false);
      expect(store.email).toBe(null);
    });

    it('Still resolves a password reset when the socket does not reconnect', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      reconnectSockets.mockRejectedValueOnce(new Error('no socket'));
      fetch.mockResolvedValueOnce(response(7));
      fetch.mockResolvedValueOnce(response(status()));
      await store.resetPassword({ email: 'alice@example.com', resetToken: 'token', password: 'secret123' });

      expect(store.authenticated).toBe(true);
      expect(store.username).toBe('alice');
    });
  });
});
