<template>
  <GameUnavailableView v-if="isGameUnavailable" />
  <ThreePlayerGameView v-else-if="gameStore.seatCount === 3" />
  <TwoPlayerGameView v-else />
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { onBeforeRouteUpdate } from 'vue-router';
import { useGameStore } from '@/stores/game';
import { useAuthStore } from '@/stores/auth';
import { ROUTE_NAME_SPECTATE, setupSpectate } from '@/router';
import GameUnavailableView from '@/routes/game/components/GameUnavailableView.vue';
import TwoPlayerGameView from '@/routes/game/two-player/TwoPlayerGameView.vue';
import ThreePlayerGameView from '@/routes/game/three-player/ThreePlayerGameView.vue';

// The route component for /game, /ai and /spectate. It picks a board by the game's seat count and
// holds what every board needs from the route, since in-component route guards only run here
const gameStore = useGameStore();
const authStore = useAuthStore();

if (!authStore.authenticated) {
  authStore.mustReauthenticate = true;
}

// Decided before choosing a board: an empty store (a 401, or the moment after leaving as a
// spectator) has no rule set, so its seat count would mount the two-player board for any game
const isGameUnavailable = computed(() => {
  return (
    gameStore.myPNum === null ||
    !gameStore.player ||
    gameStore.opponents.length < gameStore.seatCount - 1
  );
});

onBeforeRouteUpdate((to, from) => {
  // Switching games keeps us on the same route, so beforeEnter doesn't re-run.
  // Without this the previous game stays on the board under the new URL --
  // browser back/forward between games of a match hits exactly that.
  const isNewSpectatedGame = to.name === ROUTE_NAME_SPECTATE &&
    to.params.gameId !== from.params.gameId &&
    Number(to.params.gameId) !== gameStore.id;

  return isNewSpectatedGame ? setupSpectate(to) : undefined;
});

// Boards size themselves in units of the visible window height (--browserHeight), which tracks
// mobile browser chrome where 1vh does not
function setBrowserHeight() {
  document.documentElement.style.setProperty('--browserHeight', `${window.innerHeight / 100}px`);
}

onMounted(() => {
  setBrowserHeight();
  window.addEventListener('resize', setBrowserHeight);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', setBrowserHeight);
});
</script>
