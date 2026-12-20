<template>
  <v-icon
    v-if="isFrozen"
    class="game-card-icon mr-1 mt-1"
    color="frozen"
    icon="mdi-snowflake"
    :aria-label="t('game.frozenIcon')"
    aria-hidden="false"
    role="img"
  />
  <!-- Who knows the card: the eye when everyone does, or else a disc in the seat colour of the one
       player who privately does, with their initial. The eye takes precedence, since everyone knowing
       it says more. Either fades in, and the one it replaces leaves at once, so they never overlap -->
  <Transition name="card-icon">
    <v-icon
      v-if="isRevealed"
      class="game-card-icon revealed-icon mr-1 mt-1"
      color="base-dark"
      icon="mdi-eye"
      :aria-label="t('game.revealedIcon')"
      aria-hidden="false"
      role="img"
      data-revealed-icon
    />
    <span
      v-else-if="knownBy"
      class="game-card-icon known-by-icon mr-1 mt-1"
      :style="{ background: knownBy.color }"
      :aria-label="knownByLabel"
      role="img"
      tabindex="0"
      :data-known-by="knownBy.pNum"
    >
      <v-tooltip
        activator="parent"
        location="top"
        open-on-click
        :text="knownByLabel"
      />{{ knownBy.initial }}
    </span>
  </Transition>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

/**
 * The icons in a card's top-right corner: the snowflake for a frozen card, the eye for a card everyone
 * knows, and, at three players, a disc naming the one player who privately knows it. Each sits
 * against the card, which positions them
 */
const props = defineProps({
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
});

const { t } = useI18n();

const knownByLabel = computed(() => (props.knownBy ? t('game.knownByIcon', { name: props.knownBy.name }) : ''));
</script>

<style scoped lang="scss">
.game-card-icon {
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
}
// The eye and the disc fade in, and leave at once, so the one replacing the other never overlaps it
.revealed-icon,
.known-by-icon {
  transition: opacity var(--duration-fast) ease;
}
.card-icon-enter-from {
  opacity: 0;
}
.card-icon-leave-active {
  opacity: 0;
  transition: none;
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
</style>
