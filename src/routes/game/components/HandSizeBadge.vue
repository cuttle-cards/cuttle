<template>
  <div
    class="hand-size-badge"
    :class="[ `variant-${variant}`, { 'at-limit': isAtLimit } ]"
    role="status"
    data-cy="hand-size-badge"
    :aria-label="t('game.handSize', { handSize, handLimit })"
  >
    <v-icon :icon="isAtLimit ? 'mdi-alert-outline' : 'mdi-cards-outline'" size="small" aria-hidden="true" />
    <span aria-hidden="true">{{ handSize }}/{{ handLimit }}</span>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';

const props = defineProps({
  // Whose hand to count: yours unless given, as on an opponent's strip
  count: {
    type: Number,
    default: null,
  },
  // 'dark' for your own hand; 'light' stands out on the darker background of an opponent's strip
  variant: {
    type: String,
    default: 'dark',
  },
});

const { t } = useI18n();
const gameStore = useGameStore();

const handSize = computed(() => props.count ?? gameStore.player.hand.length);
const handLimit = computed(() => gameStore.handLimit);
const isAtLimit = computed(() => handSize.value >= handLimit.value);
</script>

<style lang="scss" scoped>
.hand-size-badge {
  position: absolute;
  right: 8px;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 2px solid rgba(var(--v-theme-base-light));
  border-radius: 12px;
  background: rgba(74, 36, 22, 0.92);
  color: rgba(var(--v-theme-base-light));
  font-weight: bold;
  // A chip, not text on the board: no shadow inherited from the board's lettering
  text-shadow: none;
  pointer-events: none;
  z-index: 1;

  &.variant-light {
    border-color: rgb(var(--v-theme-base-light));
    background: rgb(var(--v-theme-base-light));
    color: rgb(var(--v-theme-base-dark));
  }

  &.at-limit {
    background: rgb(var(--v-theme-forfeit));
    border-color: rgb(var(--v-theme-base-dark));
    color: rgb(var(--v-theme-base-dark));
  }
}
</style>
