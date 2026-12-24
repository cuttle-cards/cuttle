<template>
  <div class="card-area" :class="{ 'is-empty': empty }" data-cy="card-area">
    <Transition name="empty-slot">
      <div v-if="empty" class="empty-card-slot" data-cy="empty-card-slot">
        <span class="slot-label">{{ label }}</span>
      </div>
    </Transition>
    <slot />
  </div>
</template>

<script setup>
/**
 * One of a seat's rows of cards (hand, points or Royals), which shows a dashed, card-sized slot while
 * it's empty, so the row keeps its height and the board doesn't move when its first card arrives or its
 * last one leaves. The slot takes no room of its own: cards arrive on top of it as it fades.
 *
 * The seat sets --slot-card-w, the width of the row's cards, and optionally --slot-w, a wider slot,
 * --slot-aspect, its cards' height over their width, --slot-room, the room its card row keeps below the
 * cards, and --slot-opacity
 */
defineProps({
  empty: {
    type: Boolean,
    required: true,
  },
  // The area's name, for a row with no label of its own
  label: {
    type: String,
    default: '',
  },
});
</script>

<style lang="scss" scoped>
.card-area {
  // A face-up card's proportions, unless the seat says otherwise
  --slot-height: calc(var(--slot-card-w) * var(--slot-aspect, 1.4));

  min-width: 0;

  &.is-empty {
    min-height: calc(var(--slot-height) + var(--slot-room, 0px));
  }
}

.empty-card-slot {
  container-type: inline-size;
  box-sizing: border-box;
  width: var(--slot-w, var(--slot-card-w));
  max-width: 100%;
  height: var(--slot-height);
  // The card row starts where the slot does
  margin-bottom: calc(var(--slot-height) * -1);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  overflow-wrap: anywhere;
  text-align: center;
  text-transform: uppercase;
  font-size: 10px;
  line-height: 1.2;
  border-radius: 8px;
  border: 1px dashed currentColor;
  opacity: var(--slot-opacity, 0.5);
  // Never a target itself: a click goes to the seat it's on
  pointer-events: none;
}

// A crowded seat can squeeze a slot too narrow for its name, leaving just the outline
@container (max-width: 29px) {
  .slot-label {
    display: none;
  }
}

.empty-slot-enter-active,
.empty-slot-leave-active {
  transition: opacity var(--duration-slow);
}

.empty-slot-enter-from,
.empty-slot-leave-to {
  opacity: 0;
}
</style>
