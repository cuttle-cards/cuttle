<template>
  <!-- Marks a three-player game; its rules are a hover or tap away -->
  <v-tooltip location="end" open-on-click>
    <template #activator="{ props: tooltipProps }">
      <v-chip
        v-bind="tooltipProps"
        :color="color"
        variant="outlined"
        size="small"
        prepend-icon="mdi-account-group"
        tabindex="0"
        :aria-label="t('global.cutthroat.ariaLabel', { count: ruleSet.playerCount })"
        :data-cy="dataCy"
      >
        <!-- "3P" is a widely recognized gaming abbreviation, so it isn't translated -->
        {{ xs ? `${ruleSet.playerCount}P` : t('global.cutthroat.label') }}
      </v-chip>
    </template>
    <div :data-cy="`${dataCy}-rules`">
      <p class="font-weight-bold">
        {{ t('global.cutthroat.title', { count: ruleSet.playerCount }) }}
      </p>
      <p>{{ t('global.cutthroat.pointsToWin', { thresholds: ruleSet.winThresholds.join(' / ') }) }}</p>
      <p>{{ t('global.cutthroat.handLimit', { limit: ruleSet.handLimit }) }}</p>
      <p v-if="ruleSet.jokers">
        {{ t('global.cutthroat.jokers') }}
      </p>
    </div>
  </v-tooltip>
</template>

<script setup>
import { useI18n } from 'vue-i18n';
import { useDisplay } from 'vuetify';

defineProps({
  // The game's resolved rule set, as the server sends it
  ruleSet: {
    type: Object,
    required: true,
  },
  // The chip's data-cy; its rules tooltip gets the same with -rules appended
  dataCy: {
    type: String,
    default: 'cutthroat-chip',
  },
  // The chip's theme color; pass a light one on a dark background
  color: {
    type: String,
    default: 'base-dark',
  },
});

const { t } = useI18n();
const { xs } = useDisplay();
</script>
