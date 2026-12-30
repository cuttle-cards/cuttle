<template>
  <v-badge
    :content="count"
    inline
    color="primary"
    class="pile-count-badge"
  />
</template>

<script setup>
/**
 * How many cards the deck or scrap holds. Its pile positions it, offset in proportion to --badge-size.
 * A board with large piles sizes it with --pile-badge-size; unset, it keeps Vuetify's 20px
 */
defineProps({
  count: {
    type: Number,
    required: true,
  },
});
</script>

<style lang="scss" scoped>
// Vuetify's own badge proportions, scaled to --badge-size
.pile-count-badge {
  --badge-size: var(--pile-badge-size, 20px);

  & :deep(.v-badge__wrapper) {
    margin: 0 calc(var(--badge-size) * 0.2);
  }

  & :deep(.v-badge__badge) {
    height: var(--badge-size);
    min-width: var(--badge-size);
    padding: 0 calc(var(--badge-size) * 0.3);
    border-radius: calc(var(--badge-size) / 2);
    font-size: calc(var(--badge-size) * 0.6);
  }
}
</style>
