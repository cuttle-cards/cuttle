<template>
  <div class="outer-container">
    <div class="inner-container" :class="isRanked ? 'ranked' : 'casual'" data-cy="match-score-counter">
      <template v-if="playerScores.length">
        <span
          v-for="(playerScore, index) in playerScores"
          :key="index"
          class="individual-score player-score"
          :class="{'selected': playerScore.wonLatestGame}"
          :data-cy="`match-score-counter-player-${index}`"
          :title="playerScore.label"
        >
          <span class="player-score-label">{{ playerScore.label }}</span><span
            class="player-score-wins"
            data-cy="match-score-counter-player-wins"
          >: {{ playerScore.wins }}</span>
        </span>
      </template>
      <template v-else>
        <span
          class="individual-score"
          :class="{'selected': latestResult === 'Won'}"
          data-cy="match-score-counter-wins"
        >
          {{ winsLabel }}: {{ wins }}
        </span>
        <span
          class="individual-score"
          :class="{'selected': latestResult === 'Lost'}"
          data-cy="match-score-counter-losses"
        >
          {{ lossesLabel }}: {{ losses }}
        </span>
      </template>
      <span
        class="individual-score"
        :class="{'selected': latestResult === 'Stalemate'}"
        data-cy="match-score-counter-stalemates"
      >
        T: {{ stalemates }}
      </span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  wins: {
    type: Number,
    default: 0,
  },
  losses: {
    type: Number,
    default: 0,
  },
  stalemates: {
    type: Number,
    default: 0,
  },
  latestResult: {
    type: String,
    required: true,
    validator: (val) => [ 'Won', 'Lost', 'Stalemate' ].includes(val),
  },
  isRanked: {
    type: Boolean,
    required: true,
  },
  isSpectating: {
    type: Boolean,
    default: false,
  },
  /**
   * One score per player, in the first game's seating: { label, wins, wonLatestGame }. Replaces the
   * W/L scores when given, for games with more than one opponent
   */
  playerScores: {
    type: Array,
    default: () => [],
  },
});

const winsLabel = computed(() => props.isSpectating ? 'P1' : 'W');
const lossesLabel = computed(() => props.isSpectating ? 'P2' : 'L');
</script>

<style scoped lang="scss">
.outer-container {
  display: flex;
  justify-content: center;
}

.inner-container {
  display: flex;
  // Lets the scores shrink to the dialog's width rather than overflow it
  min-width: 0;
  max-width: 100%;
  padding: 4px 8px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 8px;
  font-size: 18px;
  font-weight: 800;
  background-color: rgba(var(--v-theme-base-light));
  color: rgba(var(--v-theme-base-dark));
}

// Usernames can be long, so each player's name shrinks to its share of the dialog and is cut off
// with an ellipsis, while their win count always shows in full
.player-score {
  display: flex;
  min-width: 0;
  white-space: nowrap;
}

.player-score-label {
  min-width: 0;
  max-width: 8em;
  overflow: hidden;
  text-overflow: ellipsis;
}

.player-score-wins {
  flex-shrink: 0;
}

.individual-score {
  border-radius: 8px;
  margin: 8px;
  padding: 8px;

  .ranked &.selected {
    background-color: rgba(var(--v-theme-primary));
    color: rgba(var(--v-theme-base-light));
  }

  .casual &.selected {
    background-color: rgba(var(--v-theme-casual));
    color: rgba(var(--v-theme-base-light));
  }
}
</style>
