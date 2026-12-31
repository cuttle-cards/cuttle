<template>
  <section
    class="opponent-strip"
    :class="[`size-${size}`, { 'valid-player-target': validPlayerTarget }]"
    :style="{ borderLeftColor: color }"
    :data-opponent-seat="opponent.pNum"
    :data-valid-player-target="validPlayerTarget || null"
    :role="validPlayerTarget ? 'button' : null"
    :tabindex="validPlayerTarget ? 0 : null"
    :aria-label="validPlayerTarget ? t('game.board.fourTarget', { username: opponent.username }) : null"
    @click="targetPlayer"
    @keydown.enter.self.prevent="targetPlayer"
    @keydown.space.self.prevent="targetPlayer"
  >
    <SeatIdentity
      class="strip-identity"
      :name="opponent.username"
      :color="color"
      :turn-status="turnStatus"
      :point-total="gameStore.pointTotalOf(opponent.pNum)"
      :points-to-win="gameStore.pointsToWinFor(opponent.pNum)"
      :king-count="kings"
      :compact="isPhone"
      data-cy-prefix="opponent"
    >
      <template #before-score>
        <HandSizeBadge
          :count="opponent.hand.length"
          variant="light"
          class="strip-hand-size"
          data-cy="opponent-hand-size"
        />
      </template>
    </SeatIdentity>
    <div v-if="!isPhone" class="strip-divider" />

    <!-- Hand: card backs, and revealed cards face up. handKey keeps a card on the same node when revealed.
         Draws come up from the deck below; discards head down to the scrap -->
    <div class="strip-section strip-hand">
      <div v-if="!isPhone" class="strip-label">
        {{ t('game.board.hand') }}
        <HandSizeBadge
          :count="opponent.hand.length"
          variant="light"
          class="strip-hand-size"
          data-cy="opponent-hand-size"
        />
      </div>
      <CardArea :empty="opponent.hand.length === 0" :label="isPhone ? t('game.board.hand') : ''">
        <TransitionGroup
          tag="div"
          :name="Transitions.SEAT_MOVE"
          class="card-row"
          v-bind="handHooks"
        >
          <GameCard
            v-for="card in opponent.hand"
            :key="card.handKey"
            :suit="card.suit ?? undefined"
            :rank="card.rank ?? undefined"
            :is-revealed="card.isRevealed"
            :known-by="markFor(card)"
            :data-card-id="card.id"
            :data-opponent-hand-card="card.isHidden ? '' : `${card.rank}-${card.suit}`"
            class="hand-card"
            animate-flip
          />
        </TransitionGroup>
      </CardArea>
    </div>
    <div v-if="!isPhone" class="strip-divider" />

    <div class="strip-field">
      <div class="strip-section strip-points" :class="`room-for-${pointsRoom}`">
        <span v-if="!isPhone" class="strip-label">{{ t('game.score.points') }}</span>
        <CardArea :empty="opponent.points.length === 0" :label="isPhone ? t('game.score.points') : ''">
          <TransitionGroup
            tag="div"
            :name="Transitions.SEAT_MOVE"
            class="card-row"
            v-bind="fieldHooks"
          >
            <CardStack
              v-for="card in opponent.points"
              :key="card.id"
              :card="card"
              side="opponent"
              column="points"
              :valid-target-ids="validTargetIds"
              :can-inspect="canInspectStacks"
              :scuttled-from="scuttledFrom(card, opponent.pNum)"
              :transition-hooks="fieldHooks"
              @target-base="$emit('target-point-card', $event)"
              @target-stealer="$emit('target-face-card', $event)"
            />
          </TransitionGroup>
        </CardArea>
      </div>
      <div class="strip-divider" />
      <div class="strip-section strip-royals" :class="{ 'no-royals': opponent.faceCards.length === 0 }">
        <span v-if="!isPhone" class="strip-label">{{ t('game.board.royals') }}</span>
        <CardArea :empty="opponent.faceCards.length === 0" :label="isPhone ? t('game.board.royals') : ''">
          <TransitionGroup
            tag="div"
            :name="Transitions.SEAT_MOVE"
            class="card-row"
            v-bind="fieldHooks"
          >
            <CardStack
              v-for="card in opponent.faceCards"
              :key="card.id"
              :card="card"
              side="opponent"
              column="royals"
              :valid-target-ids="validTargetIds"
              :can-inspect="canInspectStacks"
              :transition-hooks="fieldHooks"
              @target-base="$emit('target-face-card', $event)"
              @target-stealer="$emit('target-face-card', $event)"
            />
          </TransitionGroup>
        </CardArea>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Transitions from '_/utils/Transitions.json';
import { useGameStore } from '@/stores/game';
import GameCard from '@/routes/game/components/GameCard.vue';
import HandSizeBadge from '@/routes/game/components/HandSizeBadge.vue';
import CardArea from '@/routes/game/three-player/components/CardArea.vue';
import CardStack from '@/routes/game/three-player/components/CardStack.vue';
import SeatIdentity from '@/routes/game/three-player/components/SeatIdentity.vue';
import { useKnownByMark } from '@/routes/game/composables/useKnownByMark';
import { kingCount, turnStatusOf } from '@/routes/game/three-player/seats';
import { Pile } from '@/routes/game/three-player/seatMoves';
import {
  Direction,
  useScuttledFrom,
  useSeatTransitionHooks,
} from '@/routes/game/three-player/composables/useSeatTransitions';

/**
 * One opponent's seat: who they are and their score, then their hand, points and Royals. Cards
 * shrink to fit the strip down to a floor, past which the strip scrolls sideways; on phone the field
 * keeps its size and scrolls
 */
const props = defineProps({
  opponent: {
    type: Object,
    required: true,
  },
  color: {
    type: String,
    required: true,
  },
  // 'desktop', 'tablet' or 'phone'
  size: {
    type: String,
    default: 'desktop',
  },
  validTargetIds: {
    type: Array,
    default: () => [],
  },
  // Whether this opponent is a valid target as a player, as for a Four: the whole strip picks them
  validPlayerTarget: {
    type: Boolean,
    default: false,
  },
  // Whether clicking a stack lists who owns its cards
  canInspectStacks: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits([ 'target-point-card', 'target-face-card', 'target-player' ]);

const { t } = useI18n();
const gameStore = useGameStore();
const scuttledFrom = useScuttledFrom();
// Only a spectator's payload says who knows an opponent's cards, so only a spectator sees marks here
const { markFor } = useKnownByMark();
// A card with no move to another seat or pile: a draw comes up from the deck below and a played card
// leaves upward, as at two players; a field card comes in from the hand and leaves downward.
// Every draw comes straight up, a revealed one included: the deck sits below the hand, and to its
// right on desktop, so the deck's offset left of the scrap would point the wrong way
const handHooks = useSeatTransitionHooks(
  { enter: Direction.DOWN, leave: Direction.UP },
  { ignoreFrom: [ Pile.DECK ] },
);
const fieldHooks = useSeatTransitionHooks({ enter: Direction.UP, leave: Direction.DOWN });

const isPhone = computed(() => props.size === 'phone');
const turnStatus = computed(() => turnStatusOf(props.opponent.pNum, gameStore.whoseTurn, gameStore.seatCount));
const kings = computed(() => kingCount(props.opponent));
// Points keep room for two cards, so the first ones played don't widen the section and shift the strip
const pointsRoom = computed(() => Math.max(0, 2 - props.opponent.points.length));

/**
 * A click or key press on the strip picks this player, wherever on the strip it lands, cards
 * included. Controls inside the strip, such as the scoring-help button, keep their own clicks: a
 * click that starts inside a button between the target and the strip picks no one
 */
function targetPlayer(event) {
  if (!props.validPlayerTarget) {
    return;
  }
  const control = event.target.closest('button');
  if (control && event.currentTarget.contains(control)) {
    return;
  }
  emit('target-player', props.opponent.pNum);
}
</script>

<style lang="scss" scoped>
// Card sizes come from the board (--opp-hand-w, --opp-field-w and their floors): each card starts at
// its full width and shrinks to its floor as the strip fills
.opponent-strip {
  // Empty slots: fainter than yours, and never too narrow for the names they carry on phone
  --slot-opacity: 0.55;
  --slot-min: 0px;
  --slot-card-w: var(--opp-field-w);
  --slot-w: max(var(--slot-card-w), var(--slot-min));
  // Field cards, which CardStack sizes
  --stack-w: var(--opp-field-w);
  --stack-min: var(--opp-field-min);

  display: flex;
  align-items: stretch;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.4);
  border-left: 5px solid;
  overflow-x: auto;
  overflow-y: hidden;

  &.size-tablet {
    padding: 10px 12px;
  }

  // The field scrolls sideways within the strip, rather than the strip itself
  &.size-phone {
    --slot-min: 42px;

    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 12px;
    border-left-width: 4px;
    overflow-x: hidden;
  }
}

// A Four can hit this player: the whole strip takes the valid-target green the board's cards use,
// since the target is the player rather than a card. Drawn inside the strip, where the board column's
// overflow can't clip it, as a ring and a tint that deepens on hover or focus
.opponent-strip.valid-player-target {
  cursor: pointer;
  background: rgba(var(--v-theme-accent-lighten1), 0.22);
  box-shadow:
    inset 0 0 0 3px rgb(var(--v-theme-accent-lighten1)),
    inset 0 0 24px rgba(var(--v-theme-accent-lighten1), 0.5);

  &:hover,
  &:focus-visible {
    outline: none;
    background: rgba(var(--v-theme-accent-lighten1), 0.38);
  }
}

.strip-identity {
  flex: none;
  width: 170px;
}

.size-tablet .strip-identity {
  width: 140px;
}

.size-phone .strip-identity {
  width: 100%;
}

// The opponent's hand size: a slimmer chip than yours (20px tall), which fits the hand's label row on
// desktop and tablet, leaving the strip's whole height to its cards
.opponent-strip .strip-hand-size {
  position: static;
  padding: 0 6px;
  border-width: 1px;
  font-size: 13px;
  line-height: 18px;

  & :deep(.v-icon) {
    font-size: 16px;
    width: 16px;
    height: 16px;
  }
}

// As a normal-case chip at full strength, rather than part of the label
.strip-label .strip-hand-size {
  letter-spacing: normal;
  text-transform: none;
}

// On phone it sits beside the score in the header row, as yours does
.strip-identity .strip-hand-size {
  margin-right: 6px;
  // As a normal-case chip, rather than the strip's uppercase identity
  text-transform: none;
}

.strip-divider {
  flex: none;
  width: 1px;
  margin: 0 16px;
  background: rgba(255, 255, 255, 0.2);
}

.size-tablet .strip-divider {
  margin: 0 10px;
}

.strip-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
}

// Keeps a full-size card's height as a crowded strip's cards shrink, so the seats below don't move
.opponent-strip:not(.size-phone) .strip-hand .card-area {
  min-height: calc(var(--opp-hand-w) * 1.45);
}

// --slot-w is worked out where it's declared, so it's set again for the hand's narrower cards
.strip-hand {
  --slot-card-w: var(--opp-hand-w);
  // GameCard's flipping cards are a little taller
  --slot-aspect: 1.45;
  --slot-w: max(var(--slot-card-w), var(--slot-min));
}

// As tall as the hand size in the hand's label row, so every section's cards start level
.strip-label {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 20px;
  font-size: 11px;
  letter-spacing: 0.08em;
  // Not opacity, which would fade the hand size too
  color: rgba(var(--v-theme-text-light), 0.7);
  text-transform: uppercase;
  white-space: nowrap;
}

// Points, the divider and Royals are one row on phone, which scrolls as a whole
.strip-field {
  display: contents;
}

.card-row {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.strip-points .card-row,
.strip-royals .card-row {
  gap: 10px;
}

// Points hold room for two cards. Shrinking 1000 times faster than the hand and Royals, that room gives
// way first; only once it's gone do cards shrink, or the phone's field scroll
.opponent-strip .strip-points.room-for-2,
.opponent-strip .strip-points.room-for-1 {
  flex: 0 1000 calc(var(--opp-field-w) * 2 + 10px);
}

// An empty Royals section gives way as readily as the Points' room
.opponent-strip .strip-royals.no-royals {
  flex: 0 1000 max(var(--opp-field-w), var(--slot-min));
}

// Down to just its label when empty, its slot narrowing with it, and its one card at full size
.opponent-strip .strip-points.room-for-2,
.opponent-strip .strip-royals.no-royals {
  min-width: min-content;

  // Leaves the slot out of the section's min-content width
  & .card-area {
    width: 0;
    min-width: 100%;
  }
}

.opponent-strip .strip-points.room-for-1 {
  min-width: var(--opp-field-w);
}

.card-row .hand-card {
  // GameCard sizes itself to the viewport; on this board the strip sizes it
  max-width: none;
  max-height: none;
  width: auto;
  flex-grow: 0;
  // GameCard's mx-1 utility class sets its margins with !important
  margin: 0 !important;
}

// A face is a little shorter than the back whose slot it fills: at the top of the slot rather than its
// middle, it lines up with the field cards beside it
.card-row .hand-card :deep(.face-card) {
  object-fit: contain;
  object-position: top;
}

.card-row .hand-card {
  flex: 0 1 var(--opp-hand-w);
  min-width: min(var(--opp-hand-min), var(--opp-hand-w));
}

.size-phone {
  .strip-hand {
    flex-direction: row;
    align-items: center;
    gap: 5px;
  }

  .strip-hand .card-area {
    flex: 1 1 auto;
  }

  .strip-hand .card-row {
    gap: 5px;
  }

  .strip-field {
    display: flex;
    align-items: flex-start;
    padding-top: 6px;
    border-top: 1px solid rgba(255, 255, 255, 0.15);
    overflow-x: auto;
  }

  .strip-field .strip-divider {
    align-self: stretch;
    margin: 0 10px;
    background: rgba(255, 255, 255, 0.25);
  }

  .strip-points,
  .strip-royals {
    flex: none;
  }
}
</style>
