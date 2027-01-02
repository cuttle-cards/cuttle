<template>
  <div>
    <v-row class="list-item" :data-cy="rootDataCy">
      <v-col lg="6" class="list-item__inner-text">
        <p class="game-name text-base-dark" :data-cy="`${rootDataCy}-name`">
          {{ name }}
        </p>
        <div class="list-item__details">
          <p v-if="isCurrent && opponents.length > 0" class="text-base-dark" data-cy="current-game-list-item-opponent">
            {{ t('home.versus') }} {{ opponentNames }}
          </p>
          <p v-else-if="!isCurrent" class="text-base-dark" data-cy="game-list-item-players">
            {{ playersText }}
          </p>
          <!-- In every mode, after the players or opponents -->
          <CutthroatChip v-if="isCutthroat" :rule-set="ruleSet" :data-cy="`${rootDataCy}-cutthroat`" />
        </div>
      </v-col>
      <v-col lg="6" class="list-item__button pr-md-0">
        <!-- Join Button -->
        <v-btn
          v-if="isJoinable"
          class="w-100"
          v-bind="buttonAttrs"
          :disabled="gameIsFull"
          :data-cy-join-game="gameId"
          @click="subscribeToGame"
        >
          <v-icon
            class="mr-4"
            size="medium"
            :icon="modeIcon"
            aria-hidden="true"
          />
          {{ joinButtonText }}
        </v-btn>
        <!-- Spectate Button -->
        <v-btn
          v-else-if="isSpectatable"
          class="w-100"
          v-bind="buttonAttrs"
          :data-cy-spectate-game="gameId"
          :data-cy-join-game="gameId"
          :disabled="disableSpectate"
          @click="spectateGame"
        >
          <v-icon class="mr-4" size="medium" icon="mdi-eye" />
          {{ t('home.spectate') }}
        </v-btn>
        <!-- Continue Button -->
        <!-- Filled rather than outlined: with no section headings, this is what separates your
             own games from the joinable ones below, and resuming outranks browsing -->
        <v-btn
          v-else
          v-bind="buttonAttrs"
          variant="flat"
          :data-cy-continue-game="gameId"
          @click="continueGame"
        >
          <v-icon
            class="mr-4"
            size="medium"
            :icon="modeIcon"
            aria-hidden="true"
          />
          {{ t('home.continue') }}
        </v-btn>
        <!-- Archive Button: icon only, so the tooltip carries the label in both states.
             The directive binds to the span, not the button: a disabled v-btn renders as
             <button disabled> with pointer-events:none, so a real hover never reaches it and the
             blocked-state tooltip would silently never appear. -->
        <span v-if="isCurrent" v-tooltip:top="archiveTooltipText">
          <v-btn
            class="ml-2"
            color="base-dark"
            variant="text"
            icon="mdi-close"
            size="small"
            :disabled="!canArchive"
            :loading="archiving"
            :aria-label="t('home.archive')"
            :data-cy-archive-game="gameId"
            @click="archive"
          />
        </span>
      </v-col>
    </v-row>
    <v-divider color="base-dark" class="mb-4 mx-2 border-opacity-100 px-5" />
  </div>
</template>

<script>
/**
 * One row of the home page game lists. Three mutually exclusive modes:
 *  - join     an open lobby waiting for players          -> /lobby/:id
 *  - spectate a game in progress between others          -> /spectate/:id
 *  - current  a game you are in yourself                 -> /game/:id, plus Archive
 *
 * Each mode uses its own subset of the props below; the shared ones are gameId, name and isRanked.
 * Lives in a companion block because <script setup> cannot carry named exports.
 */
export const GAME_LIST_ITEM_MODE = {
  JOIN: 'join',
  SPECTATE: 'spectate',
  CURRENT: 'current',
};
</script>

<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import dayjs from 'dayjs';
import GameStatus from '_/utils/GameStatus.json';
import gameActivity from '_/utils/gameActivity.json';
import { useGameListStore } from '@/stores/gameList';
import CutthroatChip from '@/components/CutthroatChip.vue';

const props = defineProps({
  mode: {
    type: String,
    default: GAME_LIST_ITEM_MODE.JOIN,
    validator: (value) => Object.values(GAME_LIST_ITEM_MODE).includes(value),
  },
  gameId: {
    type: Number,
    required: true,
  },
  name: {
    type: String,
    default: '',
  },
  isRanked: {
    type: Boolean,
    default: false,
  },
  // The rule set the game is played under
  ruleSet: {
    type: Object,
    required: true,
  },
  // join
  status: {
    type: Number,
    default: GameStatus.CREATED,
  },
  // join and spectate: every seated player, in seat order
  players: {
    type: Array,
    default: () => [],
  },
  // spectate
  disableSpectate: {
    type: Boolean,
    default: false,
  },
  // current
  canArchive: {
    type: Boolean,
    default: false,
  },
  updatedAt: {
    type: String,
    default: null,
  },
  // Every other player in the game, in seat order
  opponents: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits([ 'error' ]);

const { t, te } = useI18n();
const router = useRouter();
const gameListStore = useGameListStore();

const navigating = ref(false);
const archiving = ref(false);

const isJoinable = computed(() => props.mode === GAME_LIST_ITEM_MODE.JOIN);
const isSpectatable = computed(() => props.mode === GAME_LIST_ITEM_MODE.SPECTATE);
const isCurrent = computed(() => props.mode === GAME_LIST_ITEM_MODE.CURRENT);

// Join and spectate rows share a data-cy; current games need their own so tests counting one list
// don't pick up the other.
const rootDataCy = computed(() => (isCurrent.value ? 'current-game-list-item' : 'game-list-item'));

const modeIcon = computed(() => (props.isRanked ? 'mdi-sword-cross' : 'mdi-coffee-outline'));
const seatCount = computed(() => props.ruleSet.playerCount);
const isCutthroat = computed(() => seatCount.value === 3);
// "Empty", "vs Alice", "Alice vs Bob", "Alice vs Bob vs Carol"
const playersText = computed(() => {
  const names = props.players.map(({ username }) => username);
  if (names.length === 0) {
    return t('home.empty');
  }
  if (names.length === 1) {
    return `${t('home.versus')} ${names[0]}`;
  }
  return names.join(` ${t('home.versus')} `);
});
const joinButtonText = computed(
  () => `${t('home.join')} ${props.isRanked ? t('global.ranked') : t('global.casual')}`,
);
const gameIsFull = computed(() => props.players.length >= seatCount.value || props.status !== GameStatus.CREATED);

// "Alice", "Alice and Bob", "Alice, Bob and Carol"
const opponentNames = computed(() => {
  const names = props.opponents.map(({ username }) => username);
  if (names.length <= 1) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(', ')} ${t('home.and')} ${names.at(-1)}`;
});

const buttonAttrs = computed(() => ({
  color: 'base-dark',
  variant: 'outlined',
  minWidth: '200',
  loading: navigating.value,
}));

/**
 * With no text label on the archive button, the tooltip names the action when archiving is
 * available and explains the block when it isn't.
 *
 * The backend is the authority on whether a game can be archived, but it doesn't say why.
 * Staleness is the half we can recompute client-side, so check it first -- otherwise a
 * ranked game from a PREVIOUS week that is merely too recent would claim the wrong reason.
 */
const archiveTooltipText = computed(() => {
  if (props.canArchive) {
    return t('home.archive');
  }
  const isDormant = dayjs(props.updatedAt).isBefore(dayjs().subtract(gameActivity.RECENT_ACTIVITY_MINUTES, 'minute'));
  return isDormant ? t('home.archiveBlockedRanked') : t('home.archiveBlockedActive');
});

function subscribeToGame() {
  navigating.value = true;
  router.push(`/lobby/${props.gameId}`)
    .then(() => {
      navigating.value = false;
    })
    .catch(() => {
      navigating.value = false;
    });
}

function spectateGame() {
  navigating.value = true;
  router.push(`/spectate/${props.gameId}?gameStateIndex=-1`);
}

function continueGame() {
  navigating.value = true;
  router.push(`/game/${props.gameId}`).catch(() => {
    navigating.value = false;
  });
}

async function archive() {
  archiving.value = true;
  try {
    await gameListStore.requestArchiveGame(props.gameId);
  } catch (err) {
    // The API rejects with an i18n key (eg home.error.forbidden) so the message can be localized
    const key = err?.message ?? err;
    emit('error', te(key) ? t(key) : t('home.failedToArchiveGame'));
  } finally {
    archiving.value = false;
  }
}
</script>
<style scoped lang="scss">
.list-item {
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 0.5rem;
  overflow-wrap: anywhere;
  & .game-name {
    font-weight: 600;
    font-size: 1.5em;
    text-align: left;
    padding-right: 1rem;
  }
  & p {
    line-height: 1;
    margin: 3px auto;
  }
  // The players or opponents, then the cutthroat chip, wrapping under them when narrow. After
  // the rule above, whose auto margins would center the text in the row
  &__details {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 0.75rem;
    row-gap: 4px;
    & p {
      margin: 3px 0;
    }
  }
  &__inner-text {
    align-items: center;
    padding-bottom: 1rem;
    padding-top: 0.25rem;
  }
  &__button {
    display: flex;
    align-items: center;
    justify-content: end;
    margin-top: 0;
    padding-top: 0.5rem;
  }
}

@media (min-width: 1264px) {
  .list-item {
    max-width: 100%;
    flex-direction: row;
    padding: 10px 10px;
    & .game-name {
      font-size: 1.5rem;
      margin-bottom: 1rem;
      width: 100%;
    }
    &__inner-text {
      display: block;
      padding: 0;
    }
  }
}
</style>
