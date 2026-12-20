<template>
  <v-card
    id="deck"
    :class="{ 'reveal-top-two': gameStore.resolvingSeven, 'has-count-badge': countAsBadge }"
    elevation="0"
    @click="$emit('draw')"
  >
    <template v-if="!gameStore.resolvingSeven">
      <GameCard
        v-if="topCard?.isRevealed"
        :suit="topCard.suit"
        :rank="topCard.rank"
        :is-revealed="true"
        :data-revealed-top-card="`${topCard.rank}-${topCard.suit}`"
        class="revealed-top-card"
      />
      <template v-if="countAsBadge">
        <!-- An empty deck says Pass instead -->
        <v-badge
          v-if="deckLength > 0"
          :content="deckLength"
          inline
          color="primary"
          class="deck-count-badge"
          data-cy="deck-count-badge"
        />
      </template>
      <v-card-actions v-else class="c-deck-count">
        ({{ deckLength }})
      </v-card-actions>
      <h1 v-if="deckLength === 0" id="empty-deck-text">
        {{ t('game.pass') }}
      </h1>
    </template>

    <div
      v-if="gameStore.resolvingSeven"
      class="seven-reveal-outer"
      :class="{ 'seven-animating': gameStore.showingSevenReveal }"
    >
      <div
        id="seven-reveal-inner"
        class="d-flex"
      >
        <div
          class="seven-card-wrapper"
          :class="{
            'seven-card-offset': !gameStore.firstCardRevealed,
            'seven-card-revealing': gameStore.firstCardRevealed,
          }"
        >
          <GameCard
            v-if="topCard"
            :suit="gameStore.firstCardRevealed ? topCard?.suit : undefined"
            :rank="gameStore.firstCardRevealed ? topCard?.rank : undefined"
            :data-top-card="(gameStore.firstCardRevealed && topCard)
              ? `${topCard.rank}-${topCard.suit}` : undefined"
            :is-selected="topCardIsSelected"
            class="mb-4 resolving-seven-card"
            @click="$emit('select-top-card')"
          />
        </div>
        <div
          v-if="secondCard"
          class="seven-card-wrapper"
          :class="{
            'seven-card-offset': !gameStore.secondCardRevealed,
            'seven-card-revealing': gameStore.secondCardRevealed,
          }"
        >
          <GameCard
            :suit="gameStore.secondCardRevealed ? secondCard?.suit : undefined"
            :rank="gameStore.secondCardRevealed ? secondCard?.rank : undefined"
            :data-second-card="(gameStore.secondCardRevealed && secondCard)
              ? `${secondCard.rank}-${secondCard.suit}` : undefined"
            :is-selected="secondCardIsSelected"
            class="mb-4 resolving-seven-card"
            @click="$emit('select-second-card')"
          />
        </div>
      </div>
      <p class="seven-reveal-label mt-2">
        {{ t('game.playFromDeck') }}
      </p>
    </div>
  </v-card>
</template>

<script setup>
import { computed, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useSnackbarStore } from '@/stores/snackbar';
import GameCard from '@/routes/game/components/GameCard.vue';

/**
 * The deck, shared by both boards: its count, Pass once it is empty, a revealed top card, and the top
 * two cards a Seven plays from. Each board sizes it with --deck-height and --deck-width, and the
 * Seven's cards with --seven-card-width; unset, it keeps the two-player board's sizes
 */
defineProps({
  topCardIsSelected: {
    type: Boolean,
    default: false,
  },
  secondCardIsSelected: {
    type: Boolean,
    default: false,
  },
  // Shows the count as a badge on the deck's corner, rather than a label across its foot
  countAsBadge: {
    type: Boolean,
    default: false,
  },
});

defineEmits([ 'draw', 'select-top-card', 'select-second-card' ]);

const { t } = useI18n();
const gameStore = useGameStore();
const snackbarStore = useSnackbarStore();

const topCard = computed(() => gameStore.topCard);
const secondCard = computed(() => gameStore.secondCard);
const deckLength = computed(() => gameStore.deck.length);

watch(topCard, (newTopCard, oldTopCard) => {
  if (gameStore.id && oldTopCard && !newTopCard) {
    snackbarStore.alert(t('game.snackbar.draw.exhaustedDeck'), 'base-dark');
  }
});
</script>

<style lang="scss" scoped>
#deck {
  cursor: pointer;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  background-color: transparent;
  margin: 10px;
  height: var(--deck-height, min(29vh, calc((25vw - 20px) * 1.3)));
  width: var(--deck-width, min(calc(29vh / 1.3), calc(25vw - 20px)));
  isolation: isolate;
  transition: width var(--duration-fast) ease-in-out;
  contain: var(--contain-isolated);
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: url('/img/game/bg-deck.png');
    background-size: cover;
    border-radius: inherit;
    filter: brightness(1);
    transition: filter var(--duration-normal);
    pointer-events: none;
    z-index: -1;
  }
  &.reveal-top-two {
    z-index: 1;
    overflow: visible;
    contain: none;
    &::before {
      filter: brightness(0.68);
    }

    & .seven-reveal-outer {
      flex: 1;
      align-self: stretch;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      overflow: visible;
    }

    & .seven-reveal-label {
      position: absolute;
      top: -48px;
      left: 50%;
      transform: translateX(-50%);
      width: max-content;
      max-width: 25vw;
      text-align: center;
      color: rgba(var(--v-theme-base-light));
      font-size: min(32px, 2.3vw);
      font-weight: bold;
      font-family: Changa;
    }

    & .seven-card-wrapper {
      margin-top: 32px;
      transition: translate var(--duration-medium-slow);

      &.seven-card-offset {
        translate: 72px 0;
      }
    }

    & .resolving-seven-card {
      width: var(--seven-card-width, min(9.5rem, 12vw));
    }

    // Rotation builds up in sync with each card's slide-in
    & .seven-animating .seven-card-wrapper {
      animation: sevenWrapperRotateIn var(--duration-normal) ease-out both;
    }

    & .seven-animating .seven-card-wrapper:nth-child(2) {
      animation-delay: var(--duration-normal);
    }

    // On reveal, rotation returns to neutral (higher specificity overrides RotateIn)
    & .seven-animating .seven-card-wrapper.seven-card-revealing {
      animation: sevenWrapperRotateOut var(--duration-medium-slow) ease-out both;
    }

    // Speed up card-flip for the seven reveal; higher specificity overrides the base rule
    & .card-flip-enter-active {
      transition-duration: var(--duration-medium-slow);
    }

    & .seven-animating .resolving-seven-card {
      animation: sevenCardSlideIn var(--duration-normal) ease-out both;
    }

    & .seven-animating .seven-card-wrapper:nth-child(2) .resolving-seven-card {
      animation-delay: var(--duration-normal);
    }
  }
  & #empty-deck-text {
    background-color: rgba(0, 0, 0, 0.8);
    padding-top: 50%;
    width: 100%;
    height: 100%;
    text-align: center;
    color: white;
    position: absolute;
  }
  // Sits exactly on the top card of bg-deck.png, which is anchored top-left and 149 of its 171px wide
  & .revealed-top-card {
    position: absolute;
    top: 0;
    left: 0;
    width: 87%;
    max-width: none;
    max-height: none;
    // GameCard's mx-1 utility class sets its margins with !important
    margin: 0 !important;
  }
  // The badge sits half off the deck's corner
  &.has-count-badge {
    overflow: visible;
  }
  .deck-count-badge {
    position: absolute;
    top: -8px;
    right: -8px;
    z-index: 1;
  }
  .c-deck-count {
    margin: 8px;
    padding: 4px;
    position: absolute;
    bottom: 0;
    background-color: rgba(0, 0, 0, 0.8);
    color: white;
  }
}

@media (max-width: 600px) {
  #deck {
    height: var(--deck-height, 13vh);
    width: var(--deck-width, calc(13vh / 1.3));

    &.reveal-top-two .resolving-seven-card {
      width: var(--seven-card-width, calc(13vh / 1.7));
    }

    &.reveal-top-two .seven-reveal-label {
      font-size: 18px;
      width: max-content;
      left: 50%;
      transform: translate(-50%, 24px);
    }
  }
}
</style>
