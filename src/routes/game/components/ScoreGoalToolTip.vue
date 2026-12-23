<template>
  <span class="d-inline-flex align-center">
    <span v-if="!hideGoal" class="ml-4" :data-cy="dataCyName"> {{ $t('game.score.goal') }}: {{ pointsToWin }} </span>
    <BaseMenu v-model="show" :location="isPlayer ? 'top' : 'bottom'">
      <template #activator="{ props }">
        <v-btn
          size="small"
          icon
          v-bind="{ ...props }"
          variant="text"
          :aria-label="`Open scoring goal menu for ${isPlayer ? 'your score' : 'your opponents score'}`"
        >
          <v-icon
            color="white"
            icon="mdi-information-slab-circle"
            size="default"
            aria-hidden="true"
          />
        </v-btn>
      </template>
      <template #body="{ listProps }">
        <v-list class="score-goal-explanation" v-bind="listProps">
          <v-list-item 
            v-for="(explanation, index) in kingsPoints" 
            :key="index" 
            :class="{ 'current-goal': currentGoalIndex === index }"
          >
            {{ explanation }}
          </v-list-item>
        </v-list>
      </template>
    </BaseMenu>
  </span>
</template>

<script>
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import BaseMenu from '@/components/BaseMenu.vue';
import { useGameStore } from '@/stores/game';

export default {
  name: 'ScoreGoalTooltip',
  components: {
    BaseMenu,
  },
  props: {
    kingCount: {
      required: true,
      type: Number,
    },
    pointsToWin: {
      required: true,
      type: Number,
    },
    isPlayer: {
      default: true,
      type: Boolean,
    },
    // For a board that shows the goal itself, beside the score: only the info button remains
    hideGoal: {
      default: false,
      type: Boolean,
    },
  },
  setup() {
    const { t } = useI18n();
    const show = ref(false);
    const gameStore = useGameStore();
    return { t, show, gameStore };
  },
  computed: {
    dataCyName() {
      return this.isPlayer ? 'player-player-points-to-win' : 'opponent-points-to-win';
    },
    winThresholds() {
      return this.gameStore.ruleSet.winThresholds;
    },
    kingsPoints() {
      return this.winThresholds.map((points, kings) => `${this.t('game.score.kings', kings)}: ${points}pts`);
    },
    // More Kings than the win table covers fall in its last row
    currentGoalIndex() {
      return Math.min(this.kingCount, this.winThresholds.length - 1);
    },
  },
};
</script>

<style lang="scss" scoped>
.score-goal-explanation .current-goal {
  background-color: rgba(var(--v-theme-accent));
  color: rgba(var(--v-theme-base-light));
}
</style>
