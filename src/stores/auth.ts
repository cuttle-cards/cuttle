import { defineStore } from 'pinia';
import { ref } from 'vue';
import { io, reconnectSockets } from '@/plugins/sails';
import { getLocalStorage, setLocalStorage, LS_IS_RETURNING_USER_NAME } from '_/utils/local-storage-utils.js';

// The user's profile at an OAuth provider, see api/models/Identity.js
export interface Identity {
  id: number;
  user: number;
  provider: string;
  providerId: string;
  providerUsername: string;
}

export interface Credentials {
  username: string;
  password: string;
}

export interface ResetPasswordOptions {
  email: string;
  resetToken: string;
  password: string;
}

// Seconds until another code can be requested
export interface CodeCooldown {
  retryAfter: number;
}

// Only `authenticated` is sent when the user is logged out, and none of these when the lookup fails
interface StatusResponse {
  authenticated?: boolean;
  id?: number;
  username?: string;
  identities?: Identity[];
  email?: string | null;
  promotional?: boolean;
}

// Every failed request answers with the i18n key of its error
interface ErrorResponse {
  message?: string;
}

interface SocketResponse {
  statusCode?: number;
}

export const useAuthStore = defineStore('auth', () => {
  // null means not yet determined, which is only the case until the first status response or while
  // the session is being rechecked. false means the user is known to be logged out
  const authenticated = ref<boolean | null>(null);
  const userId = ref<number | null>(null);
  const username = ref<string | null>(null);
  const mustReauthenticate = ref(false);
  // null means not yet determined, i.e. local storage hasn't been read
  const isReturningUser = ref<boolean | null>(null);
  const identities = ref<Identity[]>([]);
  // Verified preferred email, null if the user hasn't added one
  const email = ref<string | null>(null);
  const promotional = ref(false);
  // Login and signup don't return the email, so it's only known after requestStatus()
  const hasLoadedEmail = ref(false);
  // Changes whenever the signed-in account changes (login, logout, account switch) so a
  // requestStatus() response that arrives afterward can be ignored
  const authVersion = ref(0);

  function authSuccess(newUsername: string, newUserId: number | null): void {
    // Don't keep the previous account's email when switching accounts. Logging back in after a
    // logout counts too, since clearAuth() keeps userId
    if (!authenticated.value || newUserId !== userId.value) {
      email.value = null;
      promotional.value = false;
      hasLoadedEmail.value = false;
      authVersion.value++;
    }
    authenticated.value = true;
    username.value = newUsername;
    userId.value = newUserId;
  }

  function clearAuth(): void {
    authVersion.value++;
    authenticated.value = false;
    username.value = null;
    identities.value = [];
    email.value = null;
    promotional.value = false;
    hasLoadedEmail.value = false;
  }

  async function requestLogin({ username, password }: Credentials): Promise<void> {
    return handleLogin(username, password);
  }

  async function requestSignup({ username, password }: Credentials): Promise<void> {
    return handleLogin(username, password, true);
  }

  async function requestLogout(): Promise<void> {
    try {
      await fetch('/api/user/logout', {
        credentials: 'include',
      });
    } catch (err) {
      // We never want to stop a logout request from resolving
      // so we just capture the error and allow it to clearAuth anyway
      console.warn('Logout request failed:', err);
    }
    clearAuth();
    return;
  }

  function requestReauthenticate({ username, password }: Credentials): Promise<{ username: string }> {
    return new Promise((resolve, reject) => {
      // Assume successful login - cancel upon error
      authSuccess(username, null);
      io.socket.get(
        '/api/user/reLogin',
        {
          username,
          password,
        },
        (res: { username: string } & ErrorResponse, jwres: SocketResponse) => {
          if (jwres.statusCode === 200) {
            mustReauthenticate.value = false;
            // reLogin only answers with the username, so the id stays unknown until requestStatus()
            authSuccess(username, null);
            return resolve(res);
          }
          clearAuth();
          return reject(res.message);
        },
      );
    });
  }

  async function requestStatus(force = false): Promise<void> {
    // If we've authenticated before, fast fail
    if (authenticated.value !== null && !force) {
      return;
    }

    const versionAtRequest = authVersion.value;
    try {
      const response = await fetch('/api/user/status', {
        credentials: 'include',
      });
      const status: StatusResponse = await response.json();
      // The user logged in, out, or switched accounts while this was pending
      if (versionAtRequest !== authVersion.value) {
        return;
      }
      // If the user is not authenticated, we're done here
      if (!status.authenticated) {
        clearAuth();
        return;
      }
      // If the user is authenticated and has a username, add it to the store
      if (status.username) {
        authSuccess(status.username, status.id ?? null);
      }
      if (status.identities) {
        identities.value = status.identities;
      }
      // The email fields are missing if the server couldn't look them up
      if (status.email !== undefined) {
        email.value = status.email;
        promotional.value = status.promotional ?? false;
        hasLoadedEmail.value = true;
      }

      return;
    } catch (err) {
      if (versionAtRequest === authVersion.value) {
        clearAuth();
      }
    }
  }

  function disconnectSocket(): void {
    io.socket.disconnect();
  }

  function reconnectSocket(): void {
    io.socket.reconnect();
  }

  function getIsReturningUser(): boolean {
    if (!isReturningUser.value) {
      // Local storage only holds strings
      isReturningUser.value = getLocalStorage(LS_IS_RETURNING_USER_NAME) === 'true';
    }
    return isReturningUser.value;
  }

  function setIsReturningUser(): void {
    if (!isReturningUser.value) {
      setLocalStorage(LS_IS_RETURNING_USER_NAME, true);
      isReturningUser.value = true;
    }
  }

  async function handleLogin(username: string, password: string, signup = false): Promise<void> {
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
      setIsReturningUser();
      authSuccess(username, data);
      return;
    } catch (err) {
      clearAuth();
      throw new Error(err as string);
    }
  }

  async function requestEmailCode(email: string, promotional: boolean): Promise<CodeCooldown> {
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
      const error: Error & Partial<CodeCooldown> = new Error(data.message ?? 'emailPreference.error.sendFailed');
      // Seconds left in the cooldown when the server rejects the request for it
      error.retryAfter = data.retryAfter;
      throw error;
    }
    // Seconds until another code can be requested
    return { retryAfter: data.retryAfter };
  }

  async function verifyEmailCode(code: string): Promise<boolean> {
    const versionAtRequest = authVersion.value;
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
    if (versionAtRequest !== authVersion.value) {
      return false;
    }
    email.value = data.email;
    promotional.value = data.promotional;
    return true;
  }

  // Asks for a reset code. Always resolves: the server answers the same way whether or not the
  // address has an account, so the client can't be used to probe for one either
  async function requestPasswordReset(email: string): Promise<CodeCooldown> {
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
  }

  // Returns the token that authorizes the reset. Short lived, single use, and only ever held
  // in the dialog's local state
  async function verifyPasswordResetCode(email: string, code: string): Promise<string> {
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
  }

  // Resolves with the id of the user, who is now signed in
  async function resetPassword({ email, resetToken, password }: ResetPasswordOptions): Promise<number> {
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
    setIsReturningUser();
    try {
      await reconnectSockets();
    } catch (err) {
      console.warn('Socket reconnect after password reset failed:', err);
    }
    try {
      // The reset is keyed on an email rather than a username, so the account's identity comes
      // from the status call rather than from the form
      await requestStatus(true);
    } catch (err) {
      console.warn('Loading status after password reset failed:', err);
    }
    return data;
  }

  // Resolves with nothing: whether the address has an account, and so whether an email went
  // out, is deliberately not knowable from the response
  async function requestUsernameReminder(email: string): Promise<void> {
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
  }

  async function oAuth(provider: string): Promise<void> {
    const url = `${import.meta.env.VITE_API_URL}/api/user/${provider}/redirect`;
    window.location.href = url;
  }

  async function completeOAuth(provider: string, credentials: Credentials): Promise<void> {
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
      requestStatus(true);
    } catch (e) {
      clearAuth();
      throw new Error(e as string);
    }
  }

  return {
    authenticated,
    userId,
    username,
    mustReauthenticate,
    isReturningUser,
    identities,
    email,
    promotional,
    hasLoadedEmail,
    authVersion,
    authSuccess,
    clearAuth,
    requestLogin,
    requestSignup,
    requestLogout,
    requestReauthenticate,
    requestStatus,
    disconnectSocket,
    reconnectSocket,
    getIsReturningUser,
    setIsReturningUser,
    handleLogin,
    requestEmailCode,
    verifyEmailCode,
    requestPasswordReset,
    verifyPasswordResetCode,
    resetPassword,
    requestUsernameReminder,
    oAuth,
    completeOAuth,
  };
});
