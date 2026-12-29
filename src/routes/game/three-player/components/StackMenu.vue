<template>
  <!-- Opened by the stack rather than an activator, which would keep its clicks from the board -->
  <v-menu
    v-model="show"
    :target="target"
    :location="location"
    max-width="320"
    @after-enter="focusList"
  >
    <v-card color="base-dark" class="stack-menu" data-cy="stack-menu">
      <v-card-title class="stack-menu-title">
        {{ t('game.board.stack.title') }}
      </v-card-title>
      <ol
        ref="list"
        class="stack-rows"
        tabindex="-1"
        :aria-label="t('game.board.stack.title')"
      >
        <li
          v-for="{ card: stacked, ownership, owner } in order"
          :key="stacked.id"
          class="stack-row"
          :data-stack-row="stacked.id"
          :data-stack-ownership="ownership"
        >
          <GameCard :suit="stacked.suit" :rank="stacked.rank" class="row-card" />
          <span class="row-initial" :style="{ background: owner.color }" aria-hidden="true">{{ owner.initial }}</span>
          <span class="row-text">
            <b class="row-owner">{{ nameOf(owner) }}</b>
            <span>{{ t(`game.board.stack.${ownership}`) }}</span>
          </span>
        </li>
      </ol>
    </v-card>
  </v-menu>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';
import GameCard from '@/routes/game/components/GameCard.vue';
import { stackOrder } from '@/routes/game/three-player/seats';

/**
 * Lists a stack's cards from the top down, with who owns each and when they'd get the stack: the owner
 * tabs in words, for stacks too tall or too small to read at a glance
 */
const props = defineProps({
  // The base, with its stealers in attachments, bottom to top
  card: {
    type: Object,
    required: true,
  },
  isPoints: {
    type: Boolean,
    required: true,
  },
  // The stack's element, which the menu opens beside
  target: {
    type: Object,
    default: null,
  },
  location: {
    type: String,
    default: 'bottom',
  },
  // Whether the list takes focus on opening, so a screen reader reads it: when opened from the keyboard
  takesFocus: {
    type: Boolean,
    default: false,
  },
});

const show = defineModel({ type: Boolean, required: true });

const { t } = useI18n();
const gameStore = useGameStore();
const gameHistoryStore = useGameHistoryStore();
const list = ref(null);

const order = computed(() =>
  stackOrder(
    props.card,
    props.isPoints,
    gameStore.myPNum,
    gameStore.seatCount,
    (pNum) => gameStore.playerAt(pNum)?.username,
  ),
);

function nameOf({ pNum, name }) {
  return pNum === gameStore.myPNum && !gameHistoryStore.isSpectating ? t('game.board.you') : name;
}

// The list can't take focus until the menu has finished opening
function focusList() {
  if (props.takesFocus) {
    list.value?.focus();
  }
}
</script>

<style lang="scss" scoped>
// Dark, so the cream cards stand out and the menu reads as separate from the stack it opens beside
.stack-menu {
  border: 2px solid rgba(var(--v-theme-base-light));
  // Stuck using important because vuetify applies it to these styles for cards
  color: rgba(var(--v-theme-base-light)) !important;
}

.stack-menu-title {
  padding-bottom: 4px;
  font-size: 16px;
  font-weight: 700;
}

.stack-rows {
  margin: 0;
  padding: 0 16px 12px;
  list-style: none;
  outline: none;
}

.stack-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;

  & + & {
    border-top: 1px solid rgba(var(--v-theme-base-light), 0.25);
  }
}

.stack-row .row-card {
  // GameCard sizes itself to the viewport
  flex: none;
  width: 34px;
  max-width: none;
  max-height: none;
  // GameCard's mx-1 utility class sets its margins with !important
  margin: 0 !important;
}

// Matches the tab on the card
.row-initial {
  flex: none;
  width: 22px;
  height: 19px;
  border-radius: 3px;
  color: #2a1a10;
  font-size: 14px;
  font-weight: 700;
  line-height: 19px;
  text-align: center;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
}

.row-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  font-size: 14px;
  line-height: 1.3;
}

.row-owner {
  overflow-wrap: anywhere;
}
</style>
