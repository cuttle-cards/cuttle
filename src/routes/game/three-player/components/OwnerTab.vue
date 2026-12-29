<template>
  <span
    class="owner-tab"
    :style="{ background: owner.color }"
    :aria-label="label"
    role="img"
    :data-owner="owner.pNum"
  >
    <!-- Not open-on-click, which would keep the click from the card this sits on -->
    <v-tooltip
      activator="parent"
      location="top"
      :disabled="tooltipDisabled"
      :text="label"
    />
    <span class="owner-initial" aria-hidden="true">{{ owner.initial }}</span>
  </span>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';

/**
 * Names the owner of a card buried in a stack: a tab in their seat colour with their initial. Squared
 * off, unlike the round disc for a player who can see a card. CardStack places and sizes it. Clicks
 * bubble to the card it sits on, so it never gets in the way of picking a target
 */
const props = defineProps({
  // As { pNum, initial, color, name }
  owner: {
    type: Object,
    required: true,
  },
  // While the stack's menu is open, which says the same and more
  tooltipDisabled: {
    type: Boolean,
    default: false,
  },
});

const { t } = useI18n();
const gameStore = useGameStore();
const gameHistoryStore = useGameHistoryStore();

const label = computed(() => {
  const isYours = props.owner.pNum === gameStore.myPNum && !gameHistoryStore.isSpectating;
  return isYours ? t('game.board.youOwnCard') : t('game.board.ownsCard', { name: props.owner.name });
});
</script>

<style lang="scss" scoped>
.owner-tab {
  position: absolute;
  // Above the green a valid target is covered in, since who gets a card back matters most then
  z-index: var(--z-above-overlays);
  // Its initial scales with it, down to the small cards of a phone
  container-type: size;
  aspect-ratio: 1.2;
  color: #2a1a10;
  text-shadow: none;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.45);
  cursor: inherit;
}

.owner-initial {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: 14px;
  font-size: 85cqh;
  font-weight: 700;
  line-height: 1;
}
</style>
