<template>
  <!-- No v-slide-group-item: it renders no element, so the cards couldn't animate -->
  <v-slide-group v-if="$vuetify.display.xs" :show-arrows="true" :class="{ 'fit-hidden-hand': !showOpponentHand }">
    <slot />
  </v-slide-group>
  <slot v-else />
</template>

<script setup>
// Scrolls the opponent's hand on phones, and adds nothing around the cards on larger screens
defineProps({
  showOpponentHand: {
    type: Boolean,
    default: false,
  },
});
</script>
