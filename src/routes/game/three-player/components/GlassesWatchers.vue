<template>
  <!-- Desktop and tablet: one line per opponent whose Glasses see the hand, each naming them -->
  <div v-if="watchers.length && !compact" class="glasses-watchers" data-cy="glasses-watchers">
    <span
      v-for="watcher in watchers"
      :key="watcher.pNum"
      class="glasses-watcher"
      :data-glasses-watcher="watcher.pNum"
    >
      <span class="watcher-disc" :style="{ background: watcher.color }">{{ watcher.initial }}</span>
      <span class="watcher-text">{{ lineFor(watcher) }}</span>
    </span>
  </div>
  <!-- Phone: their discs, then one "sees your hand" -->
  <span
    v-else-if="watchers.length"
    class="glasses-watchers compact"
    data-cy="glasses-watchers"
    :aria-label="watchers.map(lineFor).join('. ')"
    :title="watchers.map(lineFor).join('. ')"
  >
    <span
      v-for="watcher in watchers"
      :key="watcher.pNum"
      class="watcher-disc"
      :style="{ background: watcher.color }"
      :data-glasses-watcher="watcher.pNum"
    >{{ watcher.initial }}</span>
    <span class="watcher-text" aria-hidden="true">{{ compactText }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { hasGlasses, initialOf, seatColor } from '@/routes/game/three-player/seats';

/**
 * Names the opponents whose Glasses see the hand in your panel: those with an Eight among their
 * Royals that isn't being topdecked. Read from the board, not from knownBy, so it says who sees the
 * hand now. A spectator's panel names the seat they watch from rather than "your"
 */
const props = defineProps({
  compact: {
    type: Boolean,
    default: false,
  },
  isSpectating: {
    type: Boolean,
    default: false,
  },
});

const { t } = useI18n();
const gameStore = useGameStore();

const watchers = computed(() => {
  const topdeckedCardId = gameStore.topdeckedCard?.id ?? null;
  return gameStore.opponents
    .filter((opponent) => hasGlasses(opponent, topdeckedCardId))
    .map(({ pNum, username }) => ({
      pNum,
      name: username,
      initial: initialOf(username),
      color: seatColor(pNum, gameStore.myPNum, gameStore.seatCount),
    }));
});

function lineFor({ name }) {
  return props.isSpectating
    ? t('game.board.glassesSeeTheirHand', { name, owner: gameStore.playerUsername })
    : t('game.board.glassesSeeYourHand', { name });
}

const compactText = computed(() =>
  t(props.isSpectating ? 'game.board.seesTheirHand' : 'game.board.seesYourHand', watchers.value.length),
);
</script>

<style lang="scss" scoped>
.glasses-watchers {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  // Ends a crowded row, so it gives way first: its text shrinks to an ellipsis, down to its discs,
  // before your name gives up any room
  &.compact {
    flex: 0 1000 auto;
    flex-direction: row;
    align-items: center;
    gap: 4px;
    min-width: 14px;
    margin-left: 6px;
    overflow: hidden;
    font-size: 11px;
    white-space: nowrap;

    .watcher-text {
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
}

.glasses-watcher {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  min-width: 0;
}

// Wraps within the identity column, which is narrower than the line with a long username
.watcher-text {
  min-width: 0;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

// Matches the disc on a known card, at the design's 14px
.watcher-disc {
  flex: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  color: #2a1a10;
  font-size: 9px;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
  text-shadow: none;
}
</style>
