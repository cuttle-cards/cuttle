<template>
  <v-navigation-drawer
    v-model="show"
    class="c-history-drawer"
    data-cy="history-drawer"
    location="right"
    :width="300"
    temporary
  >
    <template #prepend>
      <v-list-item>
        <h3 class="history-title">
          {{ t('game.history.title') }}
        </h3>
        <template #append>
          <v-btn
            icon
            variant="text"
            data-cy="close-history-drawer"
            :aria-label="t('global.close')"
            @click.stop="show = false"
          >
            <v-icon color="text-dark" icon="mdi-window-close" aria-hidden="true" />
          </v-btn>
        </template>
      </v-list-item>
    </template>
    <HistoryLog class="drawer-history-logs" />
  </v-navigation-drawer>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import HistoryLog from '@/routes/game/components/HistoryLog.vue';

// The game's history on screens too narrow for a board to show it alongside
const show = defineModel({ type: Boolean, default: false });
const { t } = useI18n();
</script>

<style lang="scss" scoped>
// Styled like the boards' History panels: their tint over the board's wood, since the drawer covers the board
.c-history-drawer {
  background:
    linear-gradient(rgba(var(--v-theme-history-panel), 0.65), rgba(var(--v-theme-history-panel), 0.65)),
    url('/img/game/board-background.webp') center / cover;
  color: rgb(var(--v-theme-text-dark));
  text-shadow: none;
}

.history-title {
  font-family: var(--font-heading-serif);
  font-size: 48px;
  font-weight: 700;
  text-align: center;
}

// Fills the drawer's content, so the log scrolls itself (to its newest entry) rather than the drawer scrolling it
.drawer-history-logs {
  height: 100%;
  padding: 0 16px;
}
</style>
