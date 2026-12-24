<template>
  <div id="lobby-wrapper">
    <div class="language-selector">
      <TheLanguageSelector variant="light" />
    </div>
    <v-container>
      <div class="d-flex align-center">
        <h1>{{ t('lobby.lobbyFor') }}</h1>
      </div>
      <h5>{{ gameName }}</h5>
      <div v-if="isCutthroat" class="mb-6">
        <CutthroatChip
          :rule-set="gameStore.ruleSet"
          color="base-light"
          data-cy="lobby-cutthroat"
        />
      </div>
      <!-- Seats stay side by side at every width so that the buttons below stay on screen -->
      <v-row dense>
        <v-col cols="4">
          <PlayerReadyIndicator
            :player-username="authStore.username"
            :player-ready="iAmReady"
            :game-started="gameStarted"
            data-cy="my-indicator"
          />
        </v-col>
        <v-col
          v-if="!isCutthroat"
          cols="4"
          class="d-flex align-center justify-center"
        >
          <img src="/img/logo-stalemate.svg" class="vs-logo" alt="stalemate logo">
        </v-col>
        <v-col
          v-for="(seat, index) in opponentSeats"
          :key="index"
          cols="4"
        >
          <PlayerReadyIndicator
            :player-username="seat.username"
            :player-ready="seat.isReady"
            :game-started="gameStarted"
            invite-clickable
            :invite-copied="inviteCopied"
            :data-cy="isCutthroat ? `opponent-indicator-${index}` : 'opponent-indicator'"
            @invite="copyInviteLink"
          />
        </v-col>
      </v-row>
      <v-row>
        <v-spacer />
        <v-col class="home-card-games" :cols="$vuetify.display.mdAndUp ? 8 : 12">
          <div class="mx-auto my-4 my-xl-2 homeContent">
            <v-btn
              class="px-16 w-100"
              color="primary"
              size="x-large"
              text-color="white"
              data-cy="ready-button"
              @click="ready"
            >
              {{ readyButtonText }}
              <v-icon
                class="ml-1"
                size="small"
                :icon="`mdi-${rankedIcon}`"
                :data-cy="`ready-button-${rankedIcon}-icon`"
              />
            </v-btn>
            <div class="d-flex flex-row justify-md-space-between justify-space-evenly align-center flex-wrap my-4">
              <!-- Only two-player games can be ranked, so three-player lobbies have no switch -->
              <div v-if="canBeRanked" class="rank-switch">
                <v-switch
                  v-model="gameStore.isRanked"
                  variant="outlined"
                  class="flex-shrink-0"
                  :label="gameStore.isRanked ? t('global.ranked') : t('global.casual')"
                  data-cy="edit-game-ranked-switch"
                  color="primary"
                  hide-details
                  @update:model-value="setIsRanked"
                  @keydown.enter.stop="(e) => e.target.click()"
                />
                <v-icon
                  class="ml-2"
                  size="medium"
                  :icon="`mdi-${rankedIcon}`"
                  aria-hidden="true"
                />
              </div>
              <v-btn
                :disabled="readying"
                variant="text"
                class="w-50 px-16 py-2"
                :class="{ 'mx-auto': !canBeRanked }"
                color="base-light"
                data-cy="exit-button"
                size="x-large"
                @click="leave"
              >
                {{ t('lobby.exit') }}
              </v-btn>
            </div>
          </div>
        </v-col>
        <v-spacer />
      </v-row>
    </v-container>

    <PlayTimeDialog @leave="leave" />
  </div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref, computed, watch } from 'vue';
import { useRouter, onBeforeRouteLeave } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useAuthStore } from '@/stores/auth';
import { useSnackbarStore } from '@/stores/snackbar';
import { playAudio } from '@/util/audio.js';
import PlayerReadyIndicator from '@/components/PlayerReadyIndicator.vue';
import CutthroatChip from '@/components/CutthroatChip.vue';
import TheLanguageSelector from '@/components/TheLanguageSelector.vue';
import { ROUTE_NAME_GAME } from '_/src/router';
import PlayTimeDialog from '@/routes/lobby/components/PlayTimeDialog.vue';

// Deps
const { t } = useI18n();
const router = useRouter();

// Audio
const joinAudio = new Audio('/sounds/lobby/enter-lobby.mp3');
const leaveAudio = new Audio('/sounds/lobby/leave-lobby.mp3');

// Stores
const authStore = useAuthStore();
const gameStore = useGameStore();
const snackbarStore = useSnackbarStore();

// Refs
const readying = ref(false);
const gameStarted = ref(false);
const inviteCopied = ref(false);

// Computed Props
const gameName = computed(() => gameStore.name);

const iAmReady = computed(() => gameStore.isReady(gameStore.myPNum));

const readyButtonText = computed(() => t(iAmReady.value ? 'lobby.unready' : 'lobby.ready'));

const rankedIcon = computed(() => (gameStore.isRanked ? 'sword-cross' : 'coffee'));

const isCutthroat = computed(() => gameStore.seatCount > 2);

// Only two-player games can be ranked. Mirrors canBeRanked in utils/variants; the server enforces it
const canBeRanked = computed(() => gameStore.seatCount === 2);

// One entry per seat besides mine: the seated opponents clockwise from me, then the empty seats.
// An empty seat has no username and null readiness
const opponentSeats = computed(() => {
  const seated = gameStore.opponents.map(({ username, pNum }) => ({
    username,
    isReady: gameStore.isReady(pNum),
  }));
  const emptyCount = Math.max(gameStore.seatCount - 1 - seated.length, 0);
  const empty = Array.from({ length: emptyCount }, () => ({ username: null, isReady: null }));
  return [ ...seated, ...empty ];
});

const opponentCount = computed(() => gameStore.opponents.length);

// Methods

let inviteCopiedTimeout;
async function copyInviteLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    inviteCopied.value = true;
    clearTimeout(inviteCopiedTimeout);
    inviteCopiedTimeout = setTimeout(() => {
      inviteCopied.value = false;
    }, 2000);
  } catch (err) {
    snackbarStore.alert(t('lobby.inviteCopyFailed'));
  }
}

async function ready() {
  readying.value = true;
  try {
    await gameStore.requestReady();
  } catch (err) {
    // If game has already started; navigate to GameView
    if (err?.code === 'CONFLICT') {
      router.push({
        name: ROUTE_NAME_GAME,
        params: {
          gameId: err.gameId,
        },
      });
    } else {
      const key = err?.message;
      snackbarStore.alert(t(key));
    }
  }
  readying.value = false;
}

async function setIsRanked() {
  await gameStore.requestSetIsRanked({
    isRanked: gameStore.isRanked,
  });
}

async function leave() {
  await gameStore.requestLeaveLobby();
  snackbarStore.clear();
  router.push('/');
}

// Watchers
// Any seat filling or emptying plays its sound
watch(opponentCount, (newCount, oldCount) => {
  if (newCount > oldCount) {
    playAudio(joinAudio);
  } else if (newCount < oldCount) {
    playAudio(leaveAudio);
  }
});



// Lifecycle
onMounted(() => {
  playAudio(joinAudio);
});

onBeforeUnmount(() => {
  joinAudio.pause();
  joinAudio.src = '';
  leaveAudio.pause();
  leaveAudio.src = '';
});

// Router
onBeforeRouteLeave((to, from, next) => {
  if (to.name === 'Game') {
    gameStarted.value = true;
    playAudio(joinAudio);
    setTimeout(() => {
      next();
    }, 2000);
  } else {
    playAudio(leaveAudio);
    next();
  }
});
</script>

<style scoped lang="scss">
.language-selector {
  position: absolute;
  right: 8px;
  top: 20px;
  width: max-content;

  // Vuetify's default 32px gap between a list item's icon and title leaves the globe stranded
  // far from the locale text; the icon's own mr-2 is enough spacing on its own. The title's
  // 40px min-width would otherwise center the short locale code with extra slack around it.
  :deep(.v-list-item) {
    --v-list-prepend-gap: 0px;
    padding-inline: 8px;
  }

  :deep(.v-list-item__content) {
    min-width: 0;
  }
}

.rank-switch {
  border: 1px solid;
  display: flex;
  color: rgba(var(--v-theme-base-light));
  border-radius: 5px;
  justify-content: center;
  align-items: center;
  padding: 0 64px;
  width: 50%;
}

.vs-logo {
  width: 200px;
  height: 200px;
}

h1 {
  font-size: 5rem;
  color: rgba(var(--v-theme-base-light));
  font-family: var(--font-heading) !important;
  font-weight: 400;
  line-height: 5rem;
  margin: auto auto 16px auto;
}

#lobby-wrapper {
  color: rgba(var(--v-theme-base-light));
  min-width: 100vw;
  min-height: 100vh;
  text-align: center;
  background: rgba(var(--v-theme-base-dark));
  box-shadow: inset 0 0 700px -1px rgb(var(--v-theme-shadow));
}

h5 {
  font-size: 3rem;
  color: rgba(var(--v-theme-base-light));
  font-family: var(--font-heading) !important;
  font-weight: 400;
  line-height: 5rem;
  margin: auto auto 16px auto;
}

@media (min-width: 980px) {
  .rank-switch {
    padding: 0;
  }
}

@media (max-width: 660px) {
  .rank-switch {
    padding: 0 3vw;
  }

  h1 {
    font-size: 2rem;
    margin: 0 auto 0 auto;
  }

  h5 {
    font-size: 2rem;
    line-height: 2rem;
    margin: 0 auto 16px auto;
  }

  .vs-logo {
    width: 100px;
    height: 100px;
  }
}

@media (max-width: 350px) {
  .rank-switch {
    width: 100%;
  }
}

#logo {
  height: 10vh;
  min-height: 64px;
  margin: 0 auto;
}

.lobby-ranked-text {
  color: var(--v-neutral-darken2);
}
</style>
