<template>
  <v-card
    class="mx-1 player-card"
    :class="{
      selected: isSelected,
      glasses: isGlasses,
      jack: isJack,
      frozen: isFrozen,
      flipping: animateFlip && isFlipping,
    }"
    :elevation="elevation"
  >
    <div class="player-card-contents">
      <GameCardIcons :is-frozen="isFrozen" :is-revealed="isRevealed" :known-by="knownBy" />
      <v-overlay
        :model-value="isValidTarget"
        contained
        class="valid-move target-overlay"
      />
      <slot name="overlay" />
      <div class="card-face" :class="{ 'opponent-card-surface': animateFlip }">
        <Transition
          :name="animateFlip ? 'opponent-card-flip' : Transitions.CARD_FLIP"
          :mode="animateFlip ? 'out-in' : undefined"
          @before-leave="isFlipping = true"
          @after-enter="isFlipping = false"
        >
          <img
            v-if="isGlasses"
            :src="`/img/cards/glasses-${suitName.toLowerCase()}.png`"
            :alt="`Glasses - ${cardName}`"
          >
          <img
            v-else-if="isBack"
            src="/img/cards/card-back.png"
            class="opponent-card-back"
            alt="card back"
          >
          <img
            v-else
            :src="`/img/cards/card-${suit}-${rank}.svg`"
            :alt="cardName"
            class="face-card"
          >
        </Transition>
      </div>
    </div>
    <Transition :name="scuttledByTransition">
      <template v-if="scuttledBy">
        <img
          :class="scuttledByClass"
          :src="`/img/cards/card-${scuttledBy.suit}-${scuttledBy.rank}.svg`"
          :data-scuttled-by="`${scuttledBy.rank}-${scuttledBy.suit}`"
        >
      </template>
    </Transition>
  </v-card>
</template>

<script>
import { ref } from 'vue';
import Transitions from '_/utils/Transitions.json';
import GameCardIcons from '@/routes/game/components/GameCardIcons.vue';

export default {
  name: 'GameCard',
  components: { GameCardIcons },
  props: {
    suit: {
      type: Number,
      default: undefined,
    },
    rank: {
      type: Number,
      default: undefined,
    },
    animateFlip: {
      type: Boolean,
      default: false,
    },
    isSelected: {
      type: Boolean,
      default: false,
    },
    isValidTarget: {
      type: Boolean,
      default: false,
    },
    isGlasses: {
      type: Boolean,
      default: false,
    },
    isJack: {
      type: Boolean,
      default: false,
    },
    jacks: {
      type: Array,
      default: null,
    },
    isFrozen: {
      type: Boolean,
      default: false,
    },
    isRevealed: {
      type: Boolean,
      default: false,
    },
    // The one player who privately knows this card, as { pNum, initial, color, name }
    knownBy: {
      type: Object,
      default: null,
    },
    scuttledBy: {
      type: Object,
      default: null,
    },
    controlledBy: {
      type: String,
      default: '',
      validator: (val) => [ '', 'player', 'opponent' ].includes(val),
    },
    // Which side a scuttling card slides in from, when the board knows the scuttler's seat. Takes
    // precedence over controlledBy, which assumes one opponent above and the player below
    scuttledFrom: {
      type: String,
      default: '',
      validator: (val) => [ '', 'above', 'below' ].includes(val),
    },
    highElevation: {
      type: Boolean,
      default: false,
    },
    customElevation: {
      type: Number,
      default: null,
    },
  },
  setup() {
    // True from when the old face starts to leave until the new one has finished entering
    const isFlipping = ref(false);
    return { Transitions, isFlipping };
  },
  computed: {
    suitName() {
      switch (this.suit) {
        case 0:
          return 'Clubs';
        case 1:
          return 'Diamonds';
        case 2:
          return 'Hearts';
        case 3:
          return 'Spades';
        // Jokers: XR and XB
        case 4:
          return 'Red';
        case 5:
          return 'Black';
        default:
          return 'Invalid Suit Error';
      }
    },
    isJoker() {
      return this.rank === 14;
    },
    rankName() {
      switch (this.rank) {
        case 1:
          return 'Ace';
        case 2:
          return 'Two';
        case 3:
          return 'Three';
        case 4:
          return 'Four';
        case 5:
          return 'Five';
        case 6:
          return 'Six';
        case 7:
          return 'Seven';
        case 8:
          return 'Eight';
        case 9:
          return 'Nine';
        case 10:
          return 'Ten';
        case 11:
          return 'Jack';
        case 12:
          return 'Queen';
        case 13:
          return 'King';
        default:
          return 'Invalid Rank Error';
      }
    },
    cardName() {
      if (this.isJoker) {
        return `${this.suitName} Joker`;
      }
      return `${this.rankName} of ${this.suitName}`;
    },
    elevation() {
      if (this.customElevation !== null) {
        return this.customElevation;
      }
      if (this.isGlasses) {
        return '0';
      }
      if (this.highElevation) {
        return '7';
      }
      return '1';
    },
    isBack() {
      return !this.suit && !this.rank;
    },
    /**
     * Which side the scuttling card comes from: scuttledFrom when the board names it, and otherwise
     * the two-player board's other half, opposite whoever controls this card
     */
    scuttledFromSide() {
      if (this.scuttledFrom) {
        return this.scuttledFrom;
      }
      switch (this.controlledBy) {
        case 'player':
          return 'above';
        case 'opponent':
          return 'below';
        default:
          return '';
      }
    },
    scuttledByTransition() {
      switch (this.scuttledFromSide) {
        case 'above':
          return Transitions.SLIDE_UP;
        case 'below':
          return Transitions.SLIDE_DOWN;
        default:
          return '';
      }
    },
    scuttledByClass() {
      switch (this.scuttledFromSide) {
        case 'above':
          return 'scuttled-by-card scuttled-by-opponent';
        case 'below':
          return 'scuttled-by-card scuttled-by-player';
        default:
          return '';
      }
    },
  },
};
</script>
<style scoped lang="scss">
.player-card {
  position: relative;
  max-height: 20vh;
  max-width: calc(20vh / 1.45);
  width: 100%;
  background: transparent;
  flex-grow: 1;
  overflow: visible;
  contain: var(--contain-isolated);
  // Transition timing for TransitionGroup animations (opacity and transform only for GPU compositing)
  transition: opacity var(--duration-slow), transform var(--duration-slow);

  & img {
    width: 100%;
    display: block;
    position: relative;
  }

  &.glasses {
    max-width: 20vh;
    height: calc(20vh / 1.45);
  }

  // Layout containment and v-card's z-index make this card a stacking context, trapping the
  // scuttling image below the sibling jacks. While scuttled, drop that context on the root and
  // isolate the rest of the card instead, so the card face stays below the jacks while the
  // scuttling image's z-index paints it above them.
  &:has(.scuttled-by-card) {
    z-index: auto;
    contain: style;

    .player-card-contents {
      isolation: isolate;
    }
  }

  & .scuttled-by-card {
    height: 95%;
    left: 16px;
    transition: opacity var(--duration-slow) ease, transform var(--duration-slow) ease;
    position: absolute;
    z-index: 1;
    // Let clicks through to the target's jacks now that the scuttling card paints over them
    pointer-events: none;
    &.scuttled-by-opponent {
      top: -42px;
    }
    &.scuttled-by-player {
      bottom: -32px;
    }
  }
}
// Wait for both halves of this card's flip before fading in its eye. The eye is GameCardIcons', but
// the flip is this card's, so the rule lives here
.player-card.flipping :deep(.revealed-icon) {
  opacity: 0;
  transition: none;
}
// No box of its own, so cards that don't flip lay out their face exactly as before
.card-face {
  display: contents;
}
// Keep the slot occupied while out-in swaps the face at the edge of the flip.
.opponent-card-surface {
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1.45;
  perspective: 800px;

  & img {
    height: 100%;
    object-fit: fill;
    backface-visibility: hidden;
  }
}
.opponent-card-back {
  border-radius: 5px;
}

.selected {
  img {
    border: 3px solid rgba(var(--v-theme-accent-lighten1));
    border-radius: 10px;
  }
}
.jack {
  height: 50%;
  margin-bottom: -50%;
  width: 50%;
  overflow: visible;
  display: flex;
  position: relative;

  & img {
    height: 100%;
    width: 100%;
    background-size: cover;
    display: block;
    position: relative;
  }
}
.target-overlay {
  cursor: pointer;
  background-color: rgb(var(--v-theme-accent-lighten1));
  opacity: .6;
}

.frozen {
  &:after {
    content: '';
    display: block;
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    right: 0;
    background: rgba(var(--v-theme-frozen), 0.25);
    opacity: 1;
    transition: opacity var(--duration-fast) linear;
  }

  &:hover:after {
    opacity: 0;
  }
}

@media (max-width: 600px) {
  .player-card {
    max-height: 10vh;
    width: calc(10vh / 1.45);
    &.glasses {
      max-width: 10vh;
      height: calc(10vh / 1.45);
    }
  }

  .jack {
    margin-bottom: -60%;
    width: calc(10vh / 1.85);
  }
}
</style>
