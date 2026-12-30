<template>
  <v-card
    id="deck"
    :class="{ 'reveal-top-two': gameStore.resolvingSeven }"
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
      <PileCountBadge
        v-if="deckLength > 0"
        :count="deckLength"
        class="deck-count-badge"
        data-cy="deck-count-badge"
      />
      <h1 v-else id="empty-deck-text" :style="{ '--label-length': t('game.pass').length }">
        <span>{{ t('game.pass') }}</span>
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
import PileCountBadge from '@/routes/game/components/PileCountBadge.vue';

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
  // The top card of bg-deck.png is anchored top-left, and 149 of the image's 171px wide
  --top-card-width: 87%;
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
  // The count badge pokes out above the deck
  overflow: visible;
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
    border-radius: inherit;
    padding-top: 50%;
    width: 100%;
    height: 100%;
    text-align: center;
    color: white;
    position: absolute;
    overflow: hidden;
    // Lets the text shrink to fit a narrow deck, however long its translation
    container-type: size;

    // Leaves room for wide fallback fonts, as Changa has no Cyrillic
    & span {
      font-size: min(1em, calc(105cqw / var(--label-length)));
    }
  }
  // Sits exactly on the top card of bg-deck.png
  & .revealed-top-card {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--top-card-width);
    max-width: none;
    max-height: none;
    // GameCard's mx-1 utility class sets its margins with !important
    margin: 0 !important;
  }
  // On the top card's corner, as the image is transparent in the deck's own corner
  .deck-count-badge {
    position: absolute;
    top: calc(var(--badge-size) * -0.4);
    right: calc(100% - var(--top-card-width) - var(--badge-size) * 0.4);
    z-index: 1;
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
