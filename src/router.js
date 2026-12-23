import { createRouter, createWebHistory } from 'vue-router';
import { useGameStore } from '@/stores/game';
import { useAuthStore } from '@/stores/auth';
import GameStatus from '_/utils/GameStatus.json';

export const ROUTE_NAME_GAME = 'Game';
export const ROUTE_NAME_VS_AI = 'VsAi';
export const ROUTE_NAME_SPECTATE_LIST = 'SpectateList';
export const ROUTE_NAME_SPECTATE = 'Spectate';
export const ROUTE_NAME_HOME = 'Home';
export const ROUTE_NAME_LOBBY = 'Lobby';
export const ROUTE_NAME_LOGIN = 'Login';
export const ROUTE_NAME_LOGOUT = 'Logout';
export const ROUTE_NAME_RULES = 'Rules';
export const ROUTE_NAME_SIGNUP = 'Signup';
export const ROUTE_NAME_STATS = 'Stats';

const mustBeAuthenticated = async (to, from, next) => {
  if ([ 'discord', 'google' ].includes(to.query.oauthsignup)){
    return next();
  }
  const authStore = useAuthStore();
  if (authStore.authenticated) {
    return next();
  }
  const isReturningUser = await authStore.getIsReturningUser();
  if (isReturningUser === 'true') {
    return next('/login');
  }
  return next('/signup');
};

const logoutAndRedirect = async (to, from, next) => {
  const authStore = useAuthStore();
  await authStore.requestLogout();
  return next('/login');
};

const checkAndSubscribeToLobby = async (to) => {
  const gameStore = useGameStore();
  const authStore = useAuthStore();
  const gameId = parseInt(to.params.gameId);
  try {
    if (Number.isNaN(gameId) || !Number.isFinite(gameId)) {
      throw new Error('home.snackbar.invalidLobbyNumber');
    }

    if (!authStore.authenticated) {
      return { path: `/login/${gameId}` };
    }

    if (
      gameStore.id === gameId &&
      gameStore.players.some(({ username }) => username === authStore.username)
    ) {
      return true;
    }

    const { game } = await gameStore.requestSubscribe(gameId);
    if (game.status === GameStatus.STARTED) {
      return { path: `/game/${gameId}` };
    }
    return true;
  } catch (err) {
    return {
      name: 'Home',
      query: { gameId: gameId, error: err?.message ?? `Could not load game ${gameId}` },
    };
  }
};

const getGameState = async (to) => {
  const gameStore = useGameStore();
  const authStore = useAuthStore();
  const gameId = parseInt(to.params.gameId);
  gameStore.id = gameId;

  let gameStateIndex = Number(to.query.gameStateIndex);
  const isValidGameStateIndex = Number.isInteger(gameStateIndex) && gameStateIndex >= -1;
  gameStateIndex = isValidGameStateIndex ? gameStateIndex : -1;
  try {
    const response = await gameStore.requestGameState(gameId, gameStateIndex, to);
    // A 401 resolves without a game state; in that case mustReauthenticate
    // is set and GameView shows the ReauthenticateDialog
    const gamePlayers = response?.game?.players;
    if (gamePlayers && !gamePlayers.some(({ username }) => username === authStore.username)) {
      return { name: ROUTE_NAME_SPECTATE, params: { gameId } };
    }
    if (response?.victory?.gameOver && response.game.rematchGame) {
      await gameStore.requestGameState(response.game.rematchGame);
      return { name: to.name, params: { gameId: response.game.rematchGame } };
    }
  } catch (err) {
    return {
      name: 'Home',
      query: { gameId: gameId, error: err?.message ?? `Could not load game ${gameId}` },
    };
  }
  return;
};

/**
 * A spectate query with any missing or invalid gameStateIndex and pNum filled in from the loaded
 * game, or null if the query needs nothing. Needs the game loaded: the state index defaults from
 * its status, and which seats are valid depends on its seat count. Exported for the
 * ReauthenticateDialog, which loads the game after setupSpectate has had to skip this
 */
export const spectateQueryDefaults = (query) => {
  const gameStore = useGameStore();
  const authStore = useAuthStore();
  const gameStateIndex = Number(query.gameStateIndex);
  const isValidGameStateIndex = Number.isInteger(gameStateIndex) && gameStateIndex >= -1;
  const isValidPNum = gameStore.isValidSeat(Number(query.pNum));

  if (isValidGameStateIndex && isValidPNum) {
    return null;
  }

  const updatedQuery = { ...query };
  if (!isValidGameStateIndex) {
    // Default to latest gameState if game is ongoing, and to the first state otherwise
    updatedQuery.gameStateIndex = gameStore.status === GameStatus.STARTED ? -1 : 0;
  }

  if (!isValidPNum) {
    // Check if user was a player in this game
    const userPNum = gameStore.players.findIndex(({ username }) => username === authStore.username);
    const userWasPlayer = userPNum !== -1;
    const gameIsComplete = [ GameStatus.FINISHED, GameStatus.ARCHIVED ].includes(gameStore.status);

    updatedQuery.pNum = userWasPlayer && gameIsComplete ? userPNum : 0;
  }

  return updatedQuery;
};

/**
 * Loads the requested game before entering /spectate/:gameId. Exported so GameView
 * can re-run it on beforeRouteUpdate: route-level guards don't fire when only the
 * gameId param changes, which browser back/forward between games of a match does.
 */
export const setupSpectate = async (to) => {
  const gameStore = useGameStore();
  const authStore = useAuthStore();
  const gameId = Number(to.params.gameId);
  const gameStateIndex = Number(to.query.gameStateIndex);

  try {
    await gameStore.requestSpectate(gameId, gameStateIndex, to);

    // A 401 leaves the store empty and shows the ReauthenticateDialog, which reloads the game in
    // place and fills in the query then. Filling it in from the empty store would lose the link's
    // seat and state
    if (authStore.mustReauthenticate) {
      return;
    }

    const updatedQuery = spectateQueryDefaults(to.query);
    if (updatedQuery) {
      return {
        ...to,
        query: updatedQuery,
        replace: true,
      };
    }

    return;
  } catch (err) {
    // If active player in ongoing game, redirect to /game/:gameId
    if (err?.statusCode === 409) {
      return {
        name: ROUTE_NAME_GAME,
        params: {
          gameId,
        }
      };
    }
    return {
      name: 'Home',
      query: { gameId: gameId, error: err?.message ?? err ?? `Could not spectate game ${gameId}` },
    };
  }
};

const routes = [
  {
    path: '/',
    name: ROUTE_NAME_HOME,
    component: () => import('@/routes/home/HomeView.vue'),
    beforeEnter: mustBeAuthenticated,
  },
  {
    name: ROUTE_NAME_SPECTATE_LIST,
    path: '/spectate-list',
    component: () => import('@/routes/home/HomeView.vue'),
    beforeEnter: mustBeAuthenticated,
  },
  {
    path: '/login/:lobbyRedirectId?',
    name: ROUTE_NAME_LOGIN,
    component: () => import('@/routes/login/LoginView.vue'),
    meta: {
      hideNavigation: true,
    },
  },
  {
    path: '/signup',
    name: ROUTE_NAME_SIGNUP,
    component: () => import('@/routes/login/LoginView.vue'),
    meta: {
      hideNavigation: true,
    },
  },
  // This route is just a passthrough to make sure the user is fully logged out before putting
  // them on the login screen
  {
    path: '/logout',
    name: ROUTE_NAME_LOGOUT,
    beforeEnter: logoutAndRedirect,
    meta: {
      hideNavigation: true,
    },
  },
  {
    path: '/rules',
    name: ROUTE_NAME_RULES,
    component: () => import('@/routes/rules/RulesView.vue'),
  },
  {
    name: ROUTE_NAME_LOBBY,
    path: '/lobby/:gameId?',
    component: () => import('@/routes/lobby/LobbyView.vue'),
    // TODO: Add logic to redirect if a given game does not exist
    beforeEnter: checkAndSubscribeToLobby,
    meta: {
      hideNavigation: true,
    },
  },
  {
    name: ROUTE_NAME_GAME,
    path: '/game/:gameId?',
    component: () => import('@/routes/game/GameView.vue'),
    beforeEnter: getGameState,
    meta: {
      hideNavigation: true,
    },
  },
  {
    name: ROUTE_NAME_VS_AI,
    path: '/ai/:gameId?',
    component: () => import('@/routes/game/GameView.vue'),
    beforeEnter: getGameState,
    meta: {
      hideNavigation: true,
    },
  },
  {
    name: ROUTE_NAME_SPECTATE,
    path: '/spectate/:gameId?',
    component: () => import('@/routes/game/GameView.vue'),
    meta: {
      hideNavigation: true,
    },
    beforeEnter: setupSpectate,
  },
  {
    path: '/stats/:seasonId?',
    name: ROUTE_NAME_STATS,
    component: () => import('@/routes/stats/StatsView.vue'),
    beforeEnter: mustBeAuthenticated,
  },
  // Catch every other unsupported route
  {
    path: '/:pathMatch(.*)*',
    name: 'Not Found',
    component: () => import('@/routes/error/NotFoundView.vue'),
  },
  {
    path: '/my-profile',
    name: 'MyProfile',
    component: () => import('@/routes/profile/ProfileView.vue'),
    meta: { requiresAuth: true }
  },
];

const getInitialPath = () => {
  if (window.location.hash.startsWith('#/')) {
    const path = window.location.hash.replace('#/', '');
    window.location.hash = '';
    return path;
  }
  return null;
};

const initialPath = getInitialPath();
if (initialPath) {
  window.history.replaceState({}, '', initialPath);
}

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (to.hash) {
      return { el: to.hash, behavior: 'smooth' };
    } else if (savedPosition) {
      return savedPosition;
    }
    return { top: 0 };
  },
});

router.beforeEach(async (_to, _from, next) => {
  const authStore = useAuthStore();
  // Make sure we try and reestablish a player's session if one exists
  // We do this before the route resolves to preempt the reauth/logout logic
  await authStore.requestStatus();

  next();
});

export default router;
