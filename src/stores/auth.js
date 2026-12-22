import { defineStore } from 'pinia';
import { io, reconnectSockets } from '@/plugins/sails.js';
import { getLocalStorage, setLocalStorage, LS_IS_RETURNING_USER_NAME } from '_/utils/local-storage-utils.js';

export const useAuthStore = defineStore('auth', {
  state: () => ({
    // This value will ONLY be null on the initial load
    authenticated: null,
    userId: null,
    username: null,
    mustReauthenticate: false,
    isReturningUser: null,
    identities: [],
    // Verified preferred email, null if the user hasn't added one
    email: null,
    promotional: false,
    // Login and signup don't return the email, so it's only known after requestStatus()
    hasLoadedEmail: false,
    // Changes whenever the signed-in account changes (login, logout, account switch) so a
    // requestStatus() response that arrives afterward can be ignored
    authVersion: 0,
  }),
  actions: {
    authSuccess(username, userId) {
      // Don't keep the previous account's email when switching accounts. Logging back in after a
      // logout counts too, since clearAuth() keeps userId
      if (!this.authenticated || userId !== this.userId) {
        this.email = null;
        this.promotional = false;
        this.hasLoadedEmail = false;
        this.authVersion++;
      }
      this.authenticated = true;
      this.username = username;
      this.userId = userId;
    },
    clearAuth() {
      this.authVersion++;
      this.authenticated = false;
      this.username = null;
      this.identities = [];
      this.email = null;
      this.promotional = false;
      this.hasLoadedEmail = false;
    },
    async requestLogin({ username, password }) {
      return this.handleLogin(username, password);
    },

    async requestSignup({ username, password }) {
      return this.handleLogin(username, password, true);
    },

    async requestLogout() {
      try {
        await fetch('/api/user/logout', {
          credentials: 'include',
        });
      } catch (err) {
        // We never want to stop a logout request from resolving
        // so we just capture the error and allow it to clearAuth anyway
        console.warn('Logout request failed:', err);
      }
      this.clearAuth();
      return;
    },
    requestReauthenticate({ username, password }) {
      return new Promise((resolve, reject) => {
        // Assume successful login - cancel upon error
        this.authSuccess(username, null);
        io.socket.get(
          '/api/user/reLogin',
          {
            username,
            password,
          },
          (res, jwres) => {
            if (jwres.statusCode === 200) {
              this.mustReauthenticate = false;
              this.authSuccess(username, res);
              return resolve(res);
            }
            this.clearAuth();
            return reject(res.message);
          },
        );
      });
    },
    async requestStatus(force = false) {
      // If we've authenticated before, fast fail
      if (this.authenticated !== null && !force) {
        return;
      }

      const { authVersion } = this;
      try {
        const response = await fetch('/api/user/status', {
          credentials: 'include',
        });
        const status = await response.json();
        // The user logged in, out, or switched accounts while this was pending
        if (authVersion !== this.authVersion) {
          return;
        }
        const { authenticated, username, identities, id, email, promotional } = status;
        // If the user is not authenticated, we're done here
        if (!authenticated) {
          this.clearAuth();
          return;
        }
        // If the user is authenticated and has a username, add it to the store
        if (username) {
          this.authSuccess(username, id);
        }
        if (identities) {
          this.identities = identities;
        }
        // The email fields are missing if the server couldn't look them up
        if (email !== undefined) {
          this.email = email;
          this.promotional = promotional;
          this.hasLoadedEmail = true;
        }

        return;
      } catch (err) {
        if (authVersion === this.authVersion) {
          this.clearAuth();
        }
      }
    },
    disconnectSocket() {
      io.socket.disconnect();
    },
    reconnectSocket() {
      io.socket.reconnect();
    },
    getIsReturningUser() {
      if (this.isReturningUser === null) {
        const val = getLocalStorage(LS_IS_RETURNING_USER_NAME);
        this.isReturningUser = val;
      }
      return this.isReturningUser;
    },
    setIsReturningUser() {
      if (!this.isReturningUser) {
        setLocalStorage(LS_IS_RETURNING_USER_NAME, true);
        this.isReturningUser = true;
      }
    },
    async handleLogin(username, password, signup = false) {
      const authType = signup ? 'signup' : 'login';
      try {
        const response = await fetch(`/api/user/${authType}`, {
          method: 'POST',
          headers: new Headers({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            username,
            password,
          }),
          credentials: 'include',
        });
        const data = await response.json();
        if (response.status !== 200) {
          throw data.message;
        }
        await reconnectSockets();
        // If the response was successful, the user is logged in
        this.setIsReturningUser();
        this.authSuccess(username, data);
        return;
      } catch (err) {
        this.clearAuth();
        throw new Error(err);
      }
    },
    async requestEmailCode(email, promotional) {
      const response = await fetch('/api/user/email/request-code', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ email, promotional }),
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.message ?? 'emailPreference.error.sendFailed');
        // Seconds left in the cooldown when the server rejects the request for it
        error.retryAfter = data.retryAfter;
        throw error;
      }
      // Seconds until another code can be requested
      return { retryAfter: data.retryAfter };
    },
    async verifyEmailCode(code) {
      const { authVersion } = this;
      const response = await fetch('/api/user/email/verify', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ code }),
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? 'emailPreference.error.verifyFailed');
      }
      // Don't apply the result to a different account if the user logged out or switched
      // accounts while this was pending. Returns whether the result was applied
      if (authVersion !== this.authVersion) {
        return false;
      }
      this.email = data.email;
      this.promotional = data.promotional;
      return true;
    },
    // Asks for a reset code. Always resolves: the server answers the same way whether or not the
    // address has an account, so the client can't be used to probe for one either
    async requestPasswordReset(email) {
      const response = await fetch('/api/user/password/forgot', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ email }),
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? 'forgotPassword.error.sendFailed');
      }
      // Seconds until another code can be requested
      return { retryAfter: data.retryAfter };
    },
    // Returns the token that authorizes the reset. Short lived, single use, and only ever held
    // in the dialog's local state
    async verifyPasswordResetCode(email, code) {
      const response = await fetch('/api/user/password/verify-code', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ email, code }),
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? 'forgotPassword.error.invalidCode');
      }
      return data.resetToken;
    },
    async resetPassword({ email, resetToken, password }) {
      const response = await fetch('/api/user/password/reset', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ email, resetToken, password }),
        credentials: 'include',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message ?? 'forgotPassword.error.resetFailed');
      }
      // Past this point the password is already changed, the token is spent and the server has
      // signed the user in. None of that can be undone, so a socket or status failure must not
      // be reported as a failed reset -- it is logged and the reset still resolves
      this.setIsReturningUser();
      try {
        await reconnectSockets();
      } catch (err) {
        console.warn('Socket reconnect after password reset failed:', err);
      }
      try {
        // The reset is keyed on an email rather than a username, so the account's identity comes
        // from the status call rather than from the form
        await this.requestStatus(true);
      } catch (err) {
        console.warn('Loading status after password reset failed:', err);
      }
      return data;
    },
    // Resolves with nothing: whether the address has an account, and so whether an email went
    // out, is deliberately not knowable from the response
    async requestUsernameReminder(email) {
      const response = await fetch('/api/user/username/forgot', {
        method: 'POST',
        headers: new Headers({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({ email }),
        credentials: 'include',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message ?? 'forgotUsername.error.sendFailed');
      }
    },
    async oAuth(provider) {
      const url = `${import.meta.env.VITE_API_URL}/api/user/${provider}/redirect`;
      window.location.href = url;
    },
    async completeOAuth(provider, credentials) {
      const { username, password } = credentials;
      try {
        await fetch(`/api/user/${provider}/completeoauthregistration`, {
          method: 'POST',
          headers: new Headers({
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            provider,
            username,
            password
          }),
          credentials: 'include',
        });
        this.requestStatus(true);
      } catch (e) {
        this.clearAuth();
        throw new Error(e);
      }}
  },
});
