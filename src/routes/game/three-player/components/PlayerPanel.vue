<template>
  <section
    id="player-panel"
    class="player-panel"
    :class="[`size-${size}`, { 'is-landscape': landscape, 'my-turn': gameStore.isPlayersTurn }]"
    :style="{ '--seat-color': color }"
  >
    <div class="panel-top">
      <SeatIdentity
        class="panel-identity"
        :name="name"
        :color="color"
        :turn-status="turnStatus"
        :point-total="gameStore.playerPointTotal"
        :points-to-win="gameStore.pointsToWinFor(gameStore.myPNum)"
        :king-count="kings"
        :is-you="true"
        :is-spectating="isSpectating"
        :compact="isPhone"
        data-cy-prefix="player"
      >
        <template #before-score>
          <HandSizeBadge v-if="!isSpectating" class="panel-hand-size" />
        </template>
        <template #after-score>
          <GlassesWatchers :compact="isPhone" :is-spectating="isSpectating" />
        </template>
      </SeatIdentity>
      <div v-if="!isPhone" class="panel-divider" />
      <div class="panel-field">
        <div class="panel-section">
          <span v-if="!isPhone" class="panel-label">{{ t('game.score.points') }}</span>
          <CardArea :empty="player.points.length === 0" :label="isPhone ? t('game.score.points') : ''">
            <TransitionGroup
              tag="div"
              :name="Transitions.SEAT_MOVE"
              class="card-row"
              v-bind="fieldHooks"
            >
              <div
                v-for="card in player.points"
                :key="card.id"
                class="point-slot"
                :data-card-id="card.id"
              >
                <GameCard
                  :suit="faceDownWhenTopdecked(card).suit"
                  :rank="faceDownWhenTopdecked(card).rank"
                  :data-player-point-card="`${card.rank}-${card.suit}`"
                  :scuttled-by="card.scuttledBy"
                  :scuttled-from="scuttledFrom(card, gameStore.myPNum)"
                  controlled-by="player"
                />
                <TransitionGroup
                  tag="div"
                  :name="Transitions.SEAT_MOVE"
                  class="jacks-container"
                  v-bind="fieldHooks"
                >
                  <GameCard
                    v-for="jack in card.attachments"
                    :key="jack.id"
                    :suit="faceDownWhenTopdecked(jack).suit"
                    :rank="faceDownWhenTopdecked(jack).rank"
                    :is-jack="true"
                    :data-card-id="jack.id"
                    :data-player-face-card="`${jack.rank}-${jack.suit}`"
                  />
                </TransitionGroup>
              </div>
            </TransitionGroup>
          </CardArea>
        </div>
        <div class="panel-divider" />
        <div class="panel-section">
          <span v-if="!isPhone" class="panel-label">{{ t('game.board.royals') }}</span>
          <CardArea :empty="player.faceCards.length === 0" :label="isPhone ? t('game.board.royals') : ''">
            <TransitionGroup
              tag="div"
              :name="Transitions.SEAT_MOVE"
              class="card-row"
              v-bind="fieldHooks"
            >
              <div
                v-for="card in player.faceCards"
                :key="card.id"
                class="royal-slot"
                :class="{ 'glasses-slot': isGlassesCard(card) }"
                :data-card-id="card.id"
              >
                <GameCard
                  :suit="faceDownWhenTopdecked(card).suit"
                  :rank="faceDownWhenTopdecked(card).rank"
                  :is-glasses="isGlassesCard(card)"
                  :data-player-face-card="`${card.rank}-${card.suit}`"
                />
                <!-- Jokers that stole this Royal, and any that stole them in turn -->
                <TransitionGroup
                  tag="div"
                  :name="Transitions.SEAT_MOVE"
                  class="jacks-container"
                  v-bind="fieldHooks"
                >
                  <GameCard
                    v-for="stealer in card.attachments"
                    :key="stealer.id"
                    :suit="faceDownWhenTopdecked(stealer).suit"
                    :rank="faceDownWhenTopdecked(stealer).rank"
                    :is-jack="true"
                    :data-card-id="stealer.id"
                    :data-player-face-card="`${stealer.rank}-${stealer.suit}`"
                  />
                </TransitionGroup>
              </div>
            </TransitionGroup>
          </CardArea>
        </div>
      </div>
    </div>

    <!-- Your hand has no label at any size, so its slot always names it -->
    <CardArea
      v-if="!targeting"
      class="hand-area"
      :empty="player.hand.length === 0"
      :label="t('game.board.hand')"
    >
      <TransitionGroup
        id="player-hand-cards"
        tag="div"
        :name="Transitions.SEAT_MOVE"
        class="panel-hand"
        v-bind="handHooks"
      >
        <GameCard
          v-for="(card, index) in player.hand"
          :key="card.id"
          :suit="card.suit"
          :rank="card.rank"
          :data-card-id="card.id"
          :is-selected="selectedCard?.id === card.id"
          :is-frozen="card.isFrozen"
          :is-revealed="card.isRevealed"
          :known-by="markFor(card)"
          :data-player-hand-card="`${card.rank}-${card.suit}`"
          class="hand-card"
          @click="$emit('select-card', index)"
        />
      </TransitionGroup>
    </CardArea>
    <TargetSelectionOverlay
      v-else-if="selectedCard || cardSelectedFromDeck"
      :selected-card="selectedCard || cardSelectedFromDeck"
      :is-players-turn="gameStore.isPlayersTurn"
      :move-display-name="targetingMoveDisplayName"
      @cancel="$emit('cancel-targeting')"
    />
    <!-- On phone, your hand size sits in your identity row instead -->
    <HandSizeBadge v-if="!isSpectating && !isPhone" />
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import Transitions from '_/utils/Transitions.json';
import { useGameStore } from '@/stores/game';
import GameCard from '@/routes/game/components/GameCard.vue';
import HandSizeBadge from '@/routes/game/components/HandSizeBadge.vue';
import TargetSelectionOverlay from '@/routes/game/components/TargetSelectionOverlay.vue';
import CardArea from '@/routes/game/three-player/components/CardArea.vue';
import SeatIdentity from '@/routes/game/three-player/components/SeatIdentity.vue';
import GlassesWatchers from '@/routes/game/three-player/components/GlassesWatchers.vue';
import { useKnownByMark } from '@/routes/game/composables/useKnownByMark';
import { kingCount, turnStatusOf } from '@/routes/game/three-player/seats';
import { Pile } from '@/routes/game/three-player/seatMoves';
import { useTopdeckedCard } from '@/routes/game/three-player/composables/useTopdeckedCard';
import {
  Direction,
  useScuttledFrom,
  useSeatTransitionHooks,
} from '@/routes/game/three-player/composables/useSeatTransitions';

/**
 * Your own seat, docked at the bottom of the board: who you are and your score, your points and
 * Royals, then your hand. While you pick a target, the hand gives way to the targeting prompt. A
 * spectator sees the seat they watch from, named by its username
 */
const props = defineProps({
  color: {
    type: String,
    required: true,
  },
  // 'desktop', 'tablet' or 'phone'
  size: {
    type: String,
    default: 'desktop',
  },
  // A phone held sideways: your field and hand share a row
  landscape: {
    type: Boolean,
    default: false,
  },
  isSpectating: {
    type: Boolean,
    default: false,
  },
  selectedCard: {
    type: Object,
    default: null,
  },
  cardSelectedFromDeck: {
    type: Object,
    default: null,
  },
  targeting: {
    type: Boolean,
    default: false,
  },
  targetingMoveDisplayName: {
    type: String,
    default: '',
  },
});

defineEmits([ 'select-card', 'cancel-targeting' ]);

const { t } = useI18n();
const gameStore = useGameStore();
const { isTopdeckedCard, faceDownWhenTopdecked } = useTopdeckedCard();
// Glasses lie sideways, except while a Nine flips them face down on their way to the deck
const isGlassesCard = (card) => card.rank === 8 && !isTopdeckedCard(card);
const scuttledFrom = useScuttledFrom();
const { markFor } = useKnownByMark();
// A card with no move to another seat or pile: a draw comes down from the deck above and a played card
// leaves upward, as at two players; a field card comes up from the hand and leaves left.
// Every draw comes straight down, a revealed one included: the deck sits roughly above your centred
// hand, so the deck's offset left of the scrap would only skew it
const handHooks = useSeatTransitionHooks(
  { enter: Direction.UP, leave: Direction.UP },
  { ignoreFrom: [ Pile.DECK ] },
);
const fieldHooks = useSeatTransitionHooks({ enter: Direction.DOWN, leave: Direction.LEFT });

const player = computed(() => gameStore.player);
const isPhone = computed(() => props.size === 'phone');
const kings = computed(() => kingCount(player.value));
const name = computed(() => (props.isSpectating ? gameStore.playerUsername : t('game.board.you')));
const turnStatus = computed(() => turnStatusOf(gameStore.myPNum, gameStore.whoseTurn, gameStore.seatCount));
</script>

<style lang="scss" scoped>
// Card sizes come from the board (--own-field-w, --own-hand-w and their floors)
.player-panel {
  // Empty slots, never too narrow for the names they carry on phone
  --slot-opacity: 0.8;
  --slot-min: 0px;
  --slot-card-w: var(--own-field-w);
  --slot-w: max(var(--slot-card-w), var(--slot-min));

  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 14px;
  background: rgba(0, 0, 0, 0.4);
  border: 3px solid transparent;
  border-left: 5px solid var(--seat-color);
  transition:
    border-color var(--duration-slow),
    box-shadow var(--duration-slow),
    background var(--duration-slow);

  // Today's 1v1 turn treatment, on your panel only
  &.my-turn {
    background: linear-gradient(180deg, #f6a35a 0%, #ec5a34 100%);
    border: 3px solid rgb(var(--v-theme-accent-lighten1));
    box-shadow: 0 0 14px 2px rgba(67, 177, 108, 0.6);
  }

  // Docks to the bottom edge at full width with rounded top corners
  &.size-phone {
    --slot-min: 42px;

    gap: 8px;
    margin: 0 -12px;
    padding: 10px 12px 10px;
    border-radius: 16px 16px 0 0;
    border-bottom: 0;

    &.my-turn {
      border-bottom: 0;
    }
  }
}

.panel-top {
  // Your identity, then the divider after it: 1px wide, with 16px either side
  --identity-w: 170px;
  --divider-w: 33px;

  display: flex;
  align-items: stretch;
  min-width: 0;
}

.size-tablet .panel-top {
  --identity-w: 140px;
}

.panel-identity {
  flex: none;
  width: var(--identity-w);
}

// An empty space as wide as your identity and its divider balances them on the right, so your field is
// centred on the panel, over your hand, as on phone. It gives way before a long field has to scroll
.player-panel:not(.size-phone) .panel-top::after {
  content: '';
  // Shrinks far faster than the field, so it's all but gone before the field gives anything
  flex: 0 1000 calc(var(--identity-w) + var(--divider-w));
  min-width: 0;
}

.panel-divider {
  flex: none;
  width: 1px;
  margin: 0 16px;
  background: rgba(255, 255, 255, 0.2);
}

// A field too long for the panel, once its cards reach their floors, scrolls sideways
.panel-field {
  display: flex;
  // Fills the panel's width, leaving the space on the right to shrink first: only once that's gone
  // does the field shrink and scroll
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  // Room for a jack, which sits 4px past its point card's corner, and as much on the left so the
  // field stays centred
  padding: 0 4px;

  // Centred while it fits; a field too long scrolls from its first card
  & > :first-child {
    margin-left: auto;
  }
  & > :last-child {
    margin-right: auto;
  }
}

.panel-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  // Shrinks only as far as its cards' floors, so a crowded field scrolls rather than overlapping
  min-width: min-content;
}

.panel-label {
  font-size: 11px;
  letter-spacing: 0.08em;
  opacity: 0.7;
  text-transform: uppercase;
}

.card-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.point-slot > .player-card,
.royal-slot > .player-card,
.panel-hand .hand-card {
  // GameCard sizes itself to the viewport; on this board the panel sizes it
  max-width: none;
  max-height: none;
  width: auto;
  flex-grow: 0;
  // GameCard's mx-1 utility class sets its margins with !important
  margin: 0 !important;
}

// A field card with its stack: a point card and its jacks, or a Royal and its jokers
.point-slot,
.royal-slot {
  position: relative;
  flex: 0 1 var(--own-field-w);
  min-width: min(var(--own-field-min), var(--own-field-w));

  & > .player-card {
    width: 100%;
  }

  // Glasses lie sideways
  &.glasses-slot {
    flex-basis: calc(var(--own-field-w) * 1.45);
    min-width: calc(min(var(--own-field-min), var(--own-field-w)) * 1.45);

    & > .player-card {
      height: auto;
    }
  }

  // Stealers (jacks and jokers) sit half-size on the card's top-right corner, stacking downward
  .jacks-container {
    position: absolute;
    right: -4px;
    top: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    // GameCard sizes a stealer to the viewport on phones; here it stays half the card it sits on
    & .jack {
      width: 50%;
      margin-bottom: -50%;
    }
  }
}

.hand-area {
  --slot-card-w: var(--own-hand-w);
  --slot-w: max(var(--slot-card-w), var(--slot-min));
  // Room for the hand size badge
  --slot-room: 20px;

  // Centred, as your hand is
  & > :deep(.empty-card-slot) {
    margin-inline: auto;
  }
}

.panel-hand {
  display: flex;
  gap: 12px;
  min-width: 0;
  overflow-x: auto;
  padding-bottom: var(--slot-room);

  & .hand-card {
    flex: 0 1 var(--own-hand-w);
    min-width: min(var(--own-hand-min), var(--own-hand-w));
  }

  // Centre the hand while it fits; a hand too long for its floors scrolls from its first card
  & .hand-card:first-child {
    margin-left: auto !important;
  }
  & .hand-card:last-child {
    margin-right: auto !important;
  }
}

.size-phone {
  // Your identity line, with your hand size, then your points and Royals, then your hand
  .panel-top {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .panel-identity {
    width: 100%;

    // In the row beside your score, not in the panel's corner
    .panel-hand-size {
      position: static;
      margin-right: 6px;
    }
  }

  .panel-divider {
    align-self: stretch;
    margin: 0 10px;
    background: rgba(255, 255, 255, 0.25);
  }

  .hand-area {
    --slot-room: 4px;
  }

  .panel-hand {
    gap: 6px;
  }
}

// Your identity line, then your field beside your hand
.player-panel.is-landscape {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  gap: 6px 12px;
  padding: 6px 12px;

  .panel-top {
    display: contents;
  }

  .panel-identity {
    grid-column: 1 / -1;
  }

  // A full hand shrinks its cards; keep each no taller than its image
  .panel-hand {
    align-items: flex-start;
  }

  // The targeting prompt takes the hand's place, so it has only the hand's height: its close button
  // cancels, without the second button below the heading
  :deep(#player-hand-targeting) {
    align-items: center;
    padding: 0 12px;

    [data-cy='cancel-target'] {
      display: none;
    }
  }
}
</style>
