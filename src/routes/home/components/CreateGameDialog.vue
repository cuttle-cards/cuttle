<template>
  <BaseDialog
    :id="`create-game-dialog`"
    v-model="show"
    :title="t('home.submitCreateGame')"
    :opacity="1"
    data-cy="create-game-dialog"
  >
    <template #activator>
      <v-btn
        class="px-16 w-100"
        color="primary"
        size="x-large"
        text-color="white"
        data-cy="create-game-btn"
      >
        {{ t('home.openCreateGame') }}
      </v-btn>
    </template>
    <template #body>
      <h4>
        {{ t('home.playAiContent') }}
        <button
          class="text-cyan-lighten-2"
          @click="submitAiGame"
        >
          {{ t('home.playAiLink') }}
        </button>
        {{ t('home.playAiContent2') }}
      </h4>
      <v-form id="create-game-form" @submit.prevent="submitNewGame">
        <v-text-field
          v-model="gameName"
          name="game-name"
          class="mt-4"
          autofocus
          :disabled="loading"
          :label="t('home.gameName')"
          variant="outlined"
          data-cy="game-name-input"
        />
        <v-radio-group
          v-model="playerCount"
          :label="t('home.playerCount')"
          :disabled="loading"
          inline
          hide-details
          color="primary"
          data-cy="create-game-player-count"
        >
          <v-radio
            :label="t('home.oneVsOne')"
            :value="2"
            data-cy="player-count-2"
          />
          <v-radio
            :label="t('home.cutthroatThreePlayer')"
            :value="3"
            data-cy="player-count-3"
          />
        </v-radio-group>
        <div class="d-flex align-start">
          <div class="ranked-info">
            <StatsScoringDialog :show-button-text="false" />
          </div>
          <v-switch
            :model-value="isRanked"
            :label="isRanked ? t('global.ranked') : t('global.casual')"
            :disabled="!canBeRanked"
            :messages="canBeRanked ? [] : t('global.rankedOnlyOneVsOne')"
            data-cy="create-game-ranked-switch"
            color="primary"
            @update:model-value="setRankedPreference"
          />
        </div>
      </v-form>
    </template>
    <template #actions>
      <v-btn
        class="mr-2"
        data-cy="cancel-create-game"
        :disabled="loading"
        variant="text"
        color="base-dark"
        @click="cancelCreateGame"
      >
        {{ t('global.cancel') }}
      </v-btn>
      <v-btn
        type="submit"
        data-cy="submit-create-game"
        :loading="loading"
        color="base-dark"
        variant="flat"
        form="create-game-form"
      >
        {{ t('home.submitCreateGame') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import { useGameListStore } from '@/stores/gameList';
import BaseDialog from '@/components/BaseDialog.vue';
import StatsScoringDialog from '@/components/StatsScoringDialog.vue';
import { getLocalStorage, setLocalStorage, LS_PREFERS_RANKED_NAME } from '_/utils/local-storage-utils.js';

const DEFAULT_PLAYER_COUNT = 2;

const emit = defineEmits([ 'error' ]);

const { t } = useI18n();
const router = useRouter();
const gameListStore = useGameListStore();

const show = ref(false);
const gameName = ref('');
const loading = ref(false);
const playerCount = ref(DEFAULT_PLAYER_COUNT);
const isRanked = ref(getLocalStorage(LS_PREFERS_RANKED_NAME) === 'true');

// Only two-player games can be ranked. Mirrors canBeRanked in utils/variants; the server enforces it
const canBeRanked = computed(() => playerCount.value === 2);

// Picking more players turns ranked off; going back leaves it off until the player turns it on.
// The saved preference only changes when the player flips the switch themselves
watch(canBeRanked, (rankable) => {
  if (!rankable) {
    isRanked.value = false;
  }
});

function setRankedPreference(prefersRanked) {
  isRanked.value = prefersRanked === true;
  setLocalStorage(LS_PREFERS_RANKED_NAME, isRanked.value);
}

function cancelCreateGame() {
  gameName.value = '';
  playerCount.value = DEFAULT_PLAYER_COUNT;
  loading.value = false;
  show.value = false;
}

function handleError(err) {
  emit('error', err);
  cancelCreateGame();
}

async function submitNewGame() {
  loading.value = true;
  try {
    const { gameId } = await gameListStore.requestCreateGame({
      gameName: gameName.value,
      isRanked: canBeRanked.value && isRanked.value,
      playerCount: playerCount.value,
    });
    router.push(`/lobby/${gameId}`);
  } catch (err) {
    handleError(err);
  }
}

async function submitAiGame() {
  try {
    const gameId = await gameListStore.requestCreateAIGame();
    router.push(`/ai/${gameId}`);
  } catch {
    handleError(t('home.failedToCreateAiGame'));
  }
}
</script>

<style scoped>
/* As tall as the switch's control row (Vuetify's default density), so the info button stays
   centered on the switch rather than on the switch and its message together */
.ranked-info {
  display: flex;
  align-items: center;
  height: 56px;
}
</style>
