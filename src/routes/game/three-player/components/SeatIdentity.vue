<template>
  <div class="seat-identity" :class="{ compact }">
    <div class="seat-name-row">
      <span v-if="!compact" class="seat-dot" :style="{ background: color }" />
      <span class="seat-username" :data-cy="`${dataCyPrefix}-username`">{{ name }}</span>
      <span
        v-if="roleLabel"
        class="seat-role"
        :class="{ chip: !compact }"
        :data-cy="`${dataCyPrefix}-turn-order`"
      >
        {{ roleLabel }}
      </span>
      <span
        v-if="turnChip"
        class="seat-turn-chip"
        :class="{ 'your-turn': turnChip !== 'theirs' }"
        :style="turnChip === 'theirs' ? { background: color } : undefined"
        :data-cy="`${dataCyPrefix}-turn`"
      >
        {{ turnText }}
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

/**
 * Who sits in a seat: their colour, name, whether it is their turn or they act next or acted
 * previously, and their score against their own goal. Compact is the phone's single header row, whose before-score slot
 * sits just before the score. The after-score slot follows the score: at the end of the row when
 * compact, and on a line of its own below the score otherwise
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
  // 'next' or 'prev' relative to whose turn it is; null for the seat whose turn it is
  role: {
    type: String,
    default: null,
  },
  /**
   * Shown while it is this seat's turn: 'yours' on your own panel, 'theirs' on an opponent's strip
   * (in their seat colour), and 'watched' on the panel of the seat a spectator watches from, which
   * looks like yours but says whose turn it is as an opponent's does
   */
  turnChip: {
    type: String,
    default: null,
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
  isYou: {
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

const roleLabel = computed(() => (props.role ? t(`game.board.${props.role}`) : null));
const turnText = computed(() => (props.turnChip === 'yours' ? t('game.turn.yourTurn') : t('game.board.theirTurn')));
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

.seat-role {
  flex: none;
  font-size: 12px;
  opacity: 0.85;

  &.chip {
    padding: 0 8px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.35);
  }
}

.seat-turn-chip {
  flex: none;
  padding: 1px 10px;
  border-radius: 999px;
  color: #2a1a10;
  font-size: 12px;
  font-weight: 600;
  text-shadow: none;
  text-transform: uppercase;
  white-space: nowrap;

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

  .seat-role {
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
