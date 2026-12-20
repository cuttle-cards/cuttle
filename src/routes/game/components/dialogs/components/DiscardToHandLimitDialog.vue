<template>
  <BaseDialog
    id="discard-to-hand-limit-dialog"
    v-model="show"
    :title="t('game.dialogs.discardToHandLimit.title')"
    minimizable
  >
    <template #body>
      <p class="mb-4">
        {{ t('game.dialogs.discardToHandLimit.body', {handLimit: gameStore.handLimit}) }}
      </p>
      <!-- Cards in hand -->
      <div class="d-flex flex-wrap card-container">
        <GameCard
          v-for="card in hand"
          :key="card.id"
          :suit="card.suit"
          :rank="card.rank"
          :is-revealed="card.isRevealed"
          :known-by="markFor(card)"
          :data-discard-hand-limit-card="`${card.rank}-${card.suit}`"
          :class="{ 'is-selected': isSelected(card.id) }"
          @click="selectCard(card.id)"
        />
      </div>
    </template>
    <template #actions>
      <v-btn
        color="base-dark"
        variant="flat"
        data-cy="submit-discard-to-hand-limit-dialog"
        :disabled="!readyToDiscard"
        @click="discard"
      >
        {{ t('game.dialogs.discardToHandLimit.discard') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { computed } from 'vue';
import { useGameStore } from '@/stores/game.js';
import { useI18n } from 'vue-i18n';
import BaseDialog from '@/components/BaseDialog.vue';
import GameCard from '@/routes/game/components/GameCard.vue';
import { useSelectCards } from '@/composables/useSelectCards';
import { useKnownByMark } from '@/routes/game/composables/useKnownByMark';

const props = defineProps({
  modelValue: {
    required: true,
    type: Boolean,
  },
});

const emit = defineEmits([ 'discard' ]);

const { t } = useI18n();
const gameStore = useGameStore();
const { markFor } = useKnownByMark();

const show = computed({
  get: () => props.modelValue,
  set: () => {},
});

const hand = computed(() => gameStore.player.hand);
const discardCount = computed(() => Math.max(0, hand.value.length - gameStore.handLimit));
const {
  selectedIds,
  isSelected,
  ready: readyToDiscard,
  selectCard,
  clear,
} = useSelectCards(discardCount);

function discard() {
  if (readyToDiscard.value) {
    emit('discard', [ ...selectedIds.value ]);
    clear();
  }
}
</script>

<style lang="scss" scoped>
.is-selected {
  border: 3px solid rgba(var(--v-theme-error));
}

.card-container {
  row-gap: 0.5rem;
}
</style>
