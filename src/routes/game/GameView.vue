<template>
  <ThreePlayerGameView v-if="gameStore.seatCount === 3" />
  <TwoPlayerGameView v-else />
</template>

<script setup>
import { onBeforeRouteUpdate } from 'vue-router';
import { useGameStore } from '@/stores/game';
import { useAuthStore } from '@/stores/auth';
import { ROUTE_NAME_SPECTATE, setupSpectate } from '@/router';
import TwoPlayerGameView from '@/routes/game/two-player/TwoPlayerGameView.vue';
import ThreePlayerGameView from '@/routes/game/three-player/ThreePlayerGameView.vue';

// The route component for /game, /ai and /spectate. It picks a board by the game's seat count and
// holds what every board needs from the route, since in-component route guards only run here
const gameStore = useGameStore();
const authStore = useAuthStore();

if (!authStore.authenticated) {
  authStore.mustReauthenticate = true;
}

onBeforeRouteUpdate((to, from) => {
  // Switching games keeps us on the same route, so beforeEnter doesn't re-run.
  // Without this the previous game stays on the board under the new URL --
  // browser back/forward between games of a match hits exactly that.
  const isNewSpectatedGame = to.name === ROUTE_NAME_SPECTATE &&
    to.params.gameId !== from.params.gameId &&
    Number(to.params.gameId) !== gameStore.id;

  return isNewSpectatedGame ? setupSpectate(to) : undefined;
});
</script>
