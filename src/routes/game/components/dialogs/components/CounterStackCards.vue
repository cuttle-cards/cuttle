<template>
  <div class="counter-stack">
    <div class="counter-stack-cards" data-cy="counter-stack-cards">
      <div v-if="target" class="stack-item stack-target">
        <GameCard
          :suit="target.suit"
          :rank="target.rank"
          :data-counter-stack-target="`${target.rank}-${target.suit}`"
          class="stack-card"
        />
        <v-icon
          class="stack-target-icon"
          size="x-large"
          color="red"
          icon="mdi-target"
          aria-hidden="true"
        />
      </div>
      <div class="stack-item stack-one-off">
        <GameCard
          :suit="oneOff.suit"
          :rank="oneOff.rank"
          :data-counter-stack-one-off="`${oneOff.rank}-${oneOff.suit}`"
          class="stack-card"
          high-elevation
        />
      </div>
      <div
        v-for="(two, index) in gameStore.twos"
        :key="`counter-stack-two-${two.id}`"
        :class="`stack-item stack-two-${index}`"
      >
        <GameCard
          :suit="two.suit"
          :rank="two.rank"
          :data-counter-stack-two="`${two.rank}-${two.suit}`"
          class="stack-card"
          high-elevation
        />
      </div>
    </div>
    <div class="counter-stack-text">
      <p class="counter-stack-effect">
        {{ t(`game.moves.effects[${oneOff.rank}]`) }}
      </p>
      <p>
        <slot />
      </p>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import GameCard from '@/routes/game/components/GameCard.vue';

/**
 * The stack the counter dialogs are asking about, bottom to top: the one-off's target (if any), the
 * one-off, then each Two in the order played. Styled after the waiting-for-opponent-counter overlay.
 * The one-off's effect and the dialog's own prompt (the slot) go below the cards, or beside them on
 * short screens
 */
defineProps({
  oneOff: {
    type: Object,
    required: true,
  },
  target: {
    type: Object,
    default: null,
  },
});

const { t } = useI18n();
const gameStore = useGameStore();
</script>

<style lang="scss" scoped>
.counter-stack {
  --stack-card-width: clamp(90px, calc(20vh / 1.45), 130px);
  margin-top: 32px;
}

.counter-stack-cards {
  display: flex;
  justify-content: center;
}

.counter-stack-effect {
  margin: 32px 0 16px;
  text-align: center;
}

// Each item is only as wide as the strip its card leaves uncovered, so the next card overlaps the
// rest. Strips shrink when the stack is too long for the dialog; the top card always shows in full
.stack-item {
  position: relative;
  z-index: 0;
  flex: 0 1 calc(var(--stack-card-width) * 0.5);
  min-width: 0;

  &:last-child {
    flex: 0 0 var(--stack-card-width);
  }

  & .stack-card {
    width: var(--stack-card-width);
    max-width: none;
    max-height: none;
    margin: 0 !important;
  }
}

// Centered on the uncovered strip of the target, so the one-off on top doesn't hide it
.stack-target-icon {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 1;
  transform: translate(-50%, -50%);
}

.stack-target .stack-card {
  transform: rotate(-4deg);
}
.stack-one-off .stack-card {
  transform: rotate(2deg);
}
.stack-two-0 .stack-card {
  transform: rotate(-5deg);
}
.stack-two-1 .stack-card {
  transform: rotate(3deg);
}
.stack-two-2 .stack-card {
  transform: rotate(-10deg);
}
.stack-two-3 .stack-card {
  transform: rotate(-4deg);
}

// Phones in portrait
@media (max-width: 600px) {
  .counter-stack {
    margin-top: 20px;
  }

  .counter-stack-effect {
    margin: 20px 0 8px;
  }
}

// Phones in landscape: small cards with the text beside them, so the dialog's buttons are reachable
// without scrolling. The negative margin reclaims spacing from the summary above and dialog below
@media (max-height: 480px) and (orientation: landscape) {
  .counter-stack {
    --stack-card-width: 52px;
    display: flex;
    align-items: center;
    gap: 24px;
    margin-block: -8px;
  }

  .counter-stack-cards {
    flex: none;
  }

  .counter-stack-effect {
    margin: 0;
    text-align: start;
  }

  .stack-target-icon {
    font-size: 24px;
  }
}
</style>
