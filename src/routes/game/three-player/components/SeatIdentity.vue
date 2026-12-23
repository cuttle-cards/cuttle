<template>
  <div class="seat-identity" :class="{ compact }">
    <div class="seat-name-row">
      <span v-if="!compact" class="seat-dot" :style="{ background: color }" />
      <span class="seat-username" :data-cy="`${dataCyPrefix}-username`">{{ name }}</span>
      <span
        class="seat-turn-status"
        :class="{ 'current-turn': isCurrentTurn, 'your-turn': isCurrentTurn && isYou }"
        :style="isCurrentTurn && !isYou ? { background: color } : undefined"
        :data-cy="`${dataCyPrefix}-turn-status`"
      >
        {{ turnStatusText }}
      </span>
      <span v-if="compact" class="flex-grow-1" />
      <slot v-if="compact" name="before-score" />
      <span v-if="compact" class="seat-score" :data-cy="`${dataCyPrefix}-score`">
        <b data-cy="point-total">{{ pointTotal }}</b><span class="seat-goal" data-cy="goal">/{{ pointsToWin }}</span>
        <ScoreGoalToolTip
          :king-count="kingCount"
          :points-to-win="pointsToWin"
          :is-player="isYou"
          hide-goal
        />
      </span>
      <slot v-if="compact" name="after-score" />
    </div>
    <div v-if="!compact" class="seat-score" :data-cy="`${dataCyPrefix}-score`">
      <b data-cy="point-total">{{ pointTotal }}</b>
      <span class="seat-goal" data-cy="goal">{{ t('game.board.ofGoal', { goal: pointsToWin }) }}</span>
      <ScoreGoalToolTip
        :king-count="kingCount"
        :points-to-win="pointsToWin"
        :is-player="isYou"
        hide-goal
      />
    </div>
    <slot v-if="!compact" name="after-score" />
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreGoalToolTip from '@/routes/game/components/ScoreGoalToolTip.vue';
import { TurnStatus } from '@/routes/game/three-player/seats';

/**
 * Who sits in a seat: their colour, name, whether it is their turn or they act next or acted
 * previously, and their score against their own goal. Compact is the phone's single header row, whose
 * before-score slot sits just before the score. The after-score slot follows the score: at the end of
 * the row when compact, and on a line of its own below the score otherwise
 */
const props = defineProps({
  name: {
    type: String,
    default: '',
  },
  color: {
    type: String,
    required: true,
  },
  // A TurnStatus
  turnStatus: {
    type: String,
    required: true,
  },
  pointTotal: {
    type: Number,
    required: true,
  },
  pointsToWin: {
    type: Number,
    required: true,
  },
  kingCount: {
    type: Number,
    required: true,
  },
  // Whether this is the bottom panel: your own seat, or the one a spectator watches from
  isYou: {
    type: Boolean,
    default: false,
  },
  // The seat a spectator watches from looks like yours, but its turn is theirs
  isSpectating: {
    type: Boolean,
    default: false,
  },
  compact: {
    type: Boolean,
    default: false,
  },
  dataCyPrefix: {
    type: String,
    required: true,
  },
});

const { t } = useI18n();

const isCurrentTurn = computed(() => props.turnStatus === TurnStatus.CURRENT);
const turnStatusText = computed(() => {
  if (!isCurrentTurn.value) {
    return t(`game.board.${props.turnStatus}`);
  }
  return props.isYou && !props.isSpectating ? t('game.turn.yourTurn') : t('game.board.theirTurn');
});
</script>

<style lang="scss" scoped>
.seat-identity {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  min-width: 0;
}

// The chips drop below the name when the column is too narrow for both
.seat-name-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.compact .seat-name-row {
  flex-wrap: nowrap;
}

.seat-dot {
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
}

.seat-username {
  font-size: 20px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

// An outlined chip, filled in while it's this seat's turn
.seat-turn-status {
  flex: none;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  font-size: 12px;
  opacity: 0.85;
  white-space: nowrap;

  &.current-turn {
    padding: 1px 10px;
    border: 0;
    color: #2a1a10;
    font-weight: 600;
    opacity: 1;
    text-shadow: none;
    text-transform: uppercase;
  }

  &.your-turn {
    background: #1f7a43;
    color: #fff;
  }
}

.seat-score {
  display: flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;

  // The goal's info button, no taller than the score beside it
  & :deep(.v-btn) {
    width: 28px;
    height: 28px;
  }

  b {
    font-size: 30px;
    line-height: 1;
  }

  .seat-goal {
    font-size: 14px;
    opacity: 0.75;
  }
}

.compact {
  .seat-username {
    font-size: 15px;
  }

  // Plain text, to save room in the row
  .seat-turn-status:not(.current-turn) {
    padding: 0;
    border: 0;
    font-size: 11px;
    opacity: 0.7;
  }

  .seat-score {
    flex: none;
    gap: 2px;

    & :deep(.v-btn) {
      width: 24px;
      height: 24px;
    }

    b {
      font-size: 18px;
    }

    .seat-goal {
      font-size: 12px;
      opacity: 0.7;
    }
  }
}
</style>
