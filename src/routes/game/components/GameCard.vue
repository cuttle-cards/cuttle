<template>
  <v-card
    class="mx-1 player-card"
    :class="{
      selected: isSelected,
      glasses: isGlasses,
      jack: isJack,
      frozen: isFrozen,
    }"
    :elevation="elevation"
  >
    <v-icon
      v-if="isFrozen"
      class="player-card-icon mr-1 mt-1"
      color="frozen"
      icon="mdi-snowflake"
      :aria-label="$t('game.frozenIcon')"
      aria-hidden="false"
      role="img"
    />
    <Transition name="revealed-icon">
      <v-icon
        v-if="isRevealed"
        class="player-card-icon revealed-icon mr-1 mt-1"
        color="base-dark"
        icon="mdi-eye"
        :aria-label="$t('game.revealedIcon')"
        aria-hidden="false"
        role="img"
        data-revealed-icon
      />
    </Transition>
    <!-- A card only some players know: a disc in their seat colour with their initial, where the eye
         would be. The eye takes precedence, since everyone knowing it says more -->
    <v-tooltip
      v-if="knownBy && !isRevealed"
      location="top"
      open-on-click
      :text="$t('game.knownByIcon', { name: knownBy.name })"
    >
      <template #activator="{ props: tooltipProps }">
        <span
          v-bind="tooltipProps"
          class="player-card-icon known-by-icon mr-1 mt-1"
          :style="{ background: knownBy.color }"
          :aria-label="$t('game.knownByIcon', { name: knownBy.name })"
          role="img"
          tabindex="0"
          :data-known-by="knownBy.pNum"
        >{{ knownBy.initial }}</span>
      </template>
    </v-tooltip>
    <v-overlay
      :model-value="isValidTarget"
      contained
      class="valid-move target-overlay"
    />
    <slot name="overlay" />
    <Transition :name="scuttledByTransition">
      <template v-if="scuttledBy">
        <img
          :class="scuttledByClass"
          :src="`/img/cards/card-${scuttledBy.suit}-${scuttledBy.rank}.svg`"
          :data-scuttled-by="`${scuttledBy.rank}-${scuttledBy.suit}`"
        >
      </template>
    </Transition>
    <div class="card-face" :class="{ 'opponent-card-surface': animateFlip }">
      <Transition
        :name="animateFlip ? 'opponent-card-flip' : Transitions.CARD_FLIP"
        :mode="animateFlip ? 'out-in' : undefined"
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
  </v-card>
</template>

<script>
import Transitions from '_/utils/Transitions.json';

export default {
  name: 'GameCard',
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
    return { Transitions };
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
        default:
          return 'Invalid Suit Error';
      }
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

  & .scuttled-by-card {
    height: 95%;
    left: 16px;
    transition: opacity var(--duration-slow) ease, transform var(--duration-slow) ease;
    position: absolute;
    z-index: 1;
    &.scuttled-by-opponent {
      top: -42px;
    }
    &.scuttled-by-player {
      bottom: -32px;
    }
  }
}
.player-card-icon {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 1;
}
/* Sits top right, clear of the rank. The disc matches the card face exactly, so it only shows on a
   card that is frozen as well as revealed -- one a nine bounced back to hand -- where it masks the
   frozen tint behind the glyph. 50% keeps that mask a circle instead of a cream square */
.revealed-icon {
  background: rgb(var(--v-theme-base-light));
  border-radius: 50%;
  transition: opacity var(--duration-fast) ease;
}
// The eye's size (24px), so a known card's disc sits exactly where an everyone-knows eye would
.known-by-icon {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #2a1a10;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  text-shadow: none;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35);
  cursor: default;
}
.revealed-icon-enter-from {
  opacity: 0;
}
// Wait for both halves of this card's flip before fading in its eye.
.player-card:has(.opponent-card-flip-leave-active, .opponent-card-flip-enter-active) .revealed-icon,
.revealed-icon-leave-active {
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
