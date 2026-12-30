<template>
  <BaseLineChart
    id="usage-stats-chart"
    :title="title"
    :data-sets="dataSets"
    :labels="labels"
  />
</template>

<script>
import { useI18n } from 'vue-i18n';
import BaseLineChart from '@/components/BaseLineChart.vue';

export default {
  name: 'StatsUsageChart',
  components: {
    BaseLineChart,
  },
  props: {
    season: {
      type: Object,
      required: true,
    },
  },
  setup() {
    const { t } = useI18n();
    return { t };
  },
  computed: {
    theme() {
      return this.$vuetify.theme.themes.cuttleTheme.colors;
    },
    labels() {
      return this.season.gameCounts.map((_el, index) => `${this.t('stats.week')} ${index + 1}`);
    },
    title() {
      return this.t('stats.usageChart.title', { season: this.season.name });
    },
    gameCounts() {
      return this.season.gameCounts;
    },
    uniquePlayers() {
      return this.season.uniquePlayersPerWeek;
    },
    dataSets() {
      return [
        {
          label: this.t('stats.usageChart.gamesPlayed'),
          data: this.gameCounts,
          borderColor: this.theme.primary,
        },
        {
          label: this.t('stats.usageChart.uniquePlayers'),
          data: this.uniquePlayers,
          borderColor: this.theme['base-light'],
        },
      ];
    },
  },
};
</script>
