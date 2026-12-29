<template>
  <div
    id="three-player-game-view"
    data-cy="three-player-game-view"
    :class="[
      `size-${size}`,
      {
        'is-landscape': isLandscape,
        'has-history-rail': showHistoryRail,
        'has-playback-controls': gameHistoryStore.showPlaybackControls,
      },
    ]"
  >
    <header class="top-bar" :class="{ 'is-spectating': isSpectating }">
      <v-btn
        v-if="!showHistoryRail"
        icon
        variant="text"
        data-cy="history-drawer-button"
        :aria-label="t('game.board.showHistory')"
        @click.stop="showHistoryDrawer = !showHistoryDrawer"
      >
        <v-icon color="white" icon="mdi-account-clock" aria-hidden="true" />
      </v-btn>
      <SpectatorListMenu :spectating-users="gameStore.spectatingUsers" />
      <GameMenu :is-spectating="isSpectating" @handle-error="handleError" />
    </header>

    <HistoryDrawer v-if="!showHistoryRail" v-model="showHistoryDrawer" />

    <main class="board-column" data-cy="board-column">
      <!-- The next seat clockwise first -->
      <OpponentStrip
        v-for="opponent in gameStore.opponents"
        :key="opponent.pNum"
        :opponent="opponent"
        :color="seatColor(opponent.pNum, gameStore.myPNum, gameStore.seatCount)"
        :size="size"
        :valid-target-ids="validTargetIdsOn(opponent.pNum)"
        :valid-player-target="validTargetPNums.includes(opponent.pNum)"
        :can-inspect-stacks="canInspectStacks"
        @target-point-card="targetPointCard"
        @target-face-card="targetFaceCard"
        @target-player="targetPlayer"
      />

      <div class="piles">
        <DeckPile
          :top-card-is-selected="topCardIsSelected"
          :second-card-is-selected="secondCardIsSelected"
          @draw="drawCard"
          @select-top-card="selectTopCard"
          @select-second-card="selectSecondCard"
        />
        <ScrapPile :scrap="gameStore.scrap" />
      </div>

      <PlayerPanel
        :color="seatColor(gameStore.myPNum, gameStore.myPNum, gameStore.seatCount)"
        :size="size"
        :landscape="isLandscape"
        :is-spectating="isSpectating"
        :selected-card="selectedCard"
        :card-selected-from-deck="cardSelectedFromDeck"
        :targeting="targeting"
        :targeting-move-display-name="targetingMoveDisplayName ?? ''"
        :can-inspect-stacks="canInspectStacks"
        @select-card="selectCard"
        @cancel-targeting="clearSelection"
      />
    </main>

    <aside v-if="showHistoryRail" id="history" class="history-rail">
      <h3 class="history-title">
        {{ t('game.history.title') }}
      </h3>
      <HistoryLog class="rail-history-logs" />
    </aside>

    <GameOverlays
      :targeting="targeting"
      :selected-card="selectedCard"
      :card-selected-from-deck="cardSelectedFromDeck"
      @clear-selection="clearSelection"
      @face-card="playFaceCard"
      @one-off="oneOff"
      @points="playPoints"
      @target="beginTargeting"
    />
    <GameDialogs @clear-selection="clearSelection" @handle-error="handleError" />
    <PlaybackControls v-if="gameHistoryStore.showPlaybackControls" />
  </div>
</template>

<script setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDisplay } from 'vuetify';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';
import { useMoveLogic } from '@/routes/game/composables/useMoveLogic';
import DeckPile from '@/routes/game/components/DeckPile.vue';
import GameDialogs from '@/routes/game/components/dialogs/GameDialogs.vue';
import GameMenu from '@/routes/game/components/GameMenu.vue';
import GameOverlays from '@/routes/game/components/GameOverlays.vue';
import HistoryDrawer from '@/routes/game/components/HistoryDrawer.vue';
import HistoryLog from '@/routes/game/components/HistoryLog.vue';
import PlaybackControls from '@/routes/game/components/PlaybackControls.vue';
import ScrapPile from '@/routes/game/components/ScrapPile.vue';
import SpectatorListMenu from '@/routes/game/components/SpectatorListMenu.vue';
import OpponentStrip from '@/routes/game/three-player/components/OpponentStrip.vue';
import PlayerPanel from '@/routes/game/three-player/components/PlayerPanel.vue';
import { seatColor } from '@/routes/game/three-player/seats';
import { provideSeatTransitions } from '@/routes/game/three-player/composables/useSeatTransitions';

/**
 * The seat-based board for three-player games: one full-width strip per opponent, next seat
 * clockwise on top, then the deck and scrap, then your own panel. History is a rail from 1280px
 * and a drawer below that; on phone each strip stacks its hand above its field. On a phone held
 * sideways the strips sit side by side instead, with the deck and scrap between them
 */
const { t } = useI18n();
const gameStore = useGameStore();
const gameHistoryStore = useGameHistoryStore();
const display = useDisplay();

const {
  selectedCard,
  cardSelectedFromDeck,
  topCardIsSelected,
  secondCardIsSelected,
  targeting,
  targetingMoveDisplayName,
  clearSelection,
  selectCard,
  selectTopCard,
  selectSecondCard,
  beginTargeting,
  beginTargetingPlayer,
  validTargetIdsOn,
  validTargetPNums,
  handleError,
  drawCard,
  playPoints,
  playFaceCard,
  playOneOff,
  targetPointCard,
  targetFaceCard,
  targetPlayer,
} = useMoveLogic();

// With a card selected, a click on a stack picks it as a target rather than listing its owners
const canInspectStacks = computed(() => !selectedCard.value && !cardSelectedFromDeck.value);

/**
 * The one-off move was chosen. A Four, from your hand or from a Seven, needs a victim first, so it
 * targets a player: each opponent's strip becomes a target, and clicking one plays it (targetPlayer).
 * Any other one-off has no target player and plays straight away
 */
function oneOff() {
  const card = selectedCard.value ?? cardSelectedFromDeck.value;
  if (card?.rank === 4) {
    beginTargetingPlayer();
    return;
  }
  playOneOff();
}

// Cards enter from and leave toward the seat or pile at the other end of their move
provideSeatTransitions();

const isSpectating = computed(() => gameHistoryStore.isSpectating);
// A window too short to stack every seat, such as a phone held sideways
const LANDSCAPE_MAX_HEIGHT = 600;
const isLandscape = computed(
  () => display.height.value < LANDSCAPE_MAX_HEIGHT && display.width.value > display.height.value,
);
const showHistoryRail = computed(() => display.lgAndUp.value && !isLandscape.value);
const showHistoryDrawer = ref(false);

// Phone below 600px wide or in landscape; desktop with the History rail from 1280px; tablet, with
// smaller cards, between
const size = computed(() => {
  if (display.xs.value || isLandscape.value) {
    return 'phone';
  }
  return showHistoryRail.value ? 'desktop' : 'tablet';
});
</script>

<style lang="scss" scoped>
/* Keeps the board within the visible window between the url and status bars on mobile */
@function bh($quantity) {
  @return calc(var(--browserHeight, 1vh) * #{$quantity});
}

/**
 * Card sizes. Each is the card's share of the cards' stacked height times the window's height less the
 * board's fixed chrome (--chrome), so the whole board fits without scrolling. The seats' cards grow up
 * to 1.4 times the design's size (on a window about 1150px tall on desktop), filling a tall window; the
 * deck and scrap stop at the design's size (a window about 930px tall), and the room they leave goes
 * around them. A spectator's
 * playback controls, fixed to the bottom of the screen, take --playback-room below the board and
 * --playback-fit out of that height. The strips and your panel read
 * --opp-* and --own-*; DeckPile and ScrapPile read --deck-*, --scrap-* and
 * --seven-card-width. Each *-min is a floor that cards shrink to as a row fills, before it scrolls
 */
#three-player-game-view {
  --chrome: 332px;
  --playback-room: 0px;
  --playback-fit: 0px;
  // Cards never shrink past the sizes this height gives; a shorter window scrolls the board instead
  --fit-floor: 180px;
  // Resolved on this element, so it follows the --chrome a size class sets here
  --fit-height: max(var(--fit-floor), calc(100dvh - var(--chrome) - var(--playback-fit)));
  --opp-hand-w: min(84px, calc(var(--fit-height) * 0.1003));
  --opp-hand-min: 34px;
  --opp-field-w: min(126px, calc(var(--fit-height) * 0.1505));
  --opp-field-min: 48px;
  --own-field-w: min(98px, calc(var(--fit-height) * 0.1171));
  --own-field-min: 44px;
  --own-hand-w: min(118px, calc(var(--fit-height) * 0.1405));
  --own-hand-min: 50px;
  --deck-height: min(130px, calc(var(--fit-height) * 0.2174));
  --deck-width: min(100px, calc(var(--fit-height) * 0.1672));
  --seven-card-width: var(--opp-field-w);
  --scrap-height: min(126px, calc(var(--fit-height) * 0.2107));
  --scrap-width: min(90px, calc(var(--fit-height) * 0.1505));
  --scrap-header-size: 24px;
  --scrap-padding: 8px;
  --scrap-short-view: inline-grid;

  width: 100%;
  // The visible window's height, which tracks mobile browser chrome; --browserHeight where dvh is unsupported
  height: bh(100);
  height: 100dvh;
  box-sizing: border-box;
  padding: 16px;
  padding-bottom: calc(16px + var(--playback-room));
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr);
  gap: 16px;
  overflow: hidden;
  color: rgb(var(--v-theme-text-light));
  font-family: Changa, sans-serif;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.75);
  background-image: url('/img/game/board-background.webp');
  background-size: cover;
  background-position: center;

  &.has-history-rail {
    grid-template-columns: minmax(0, 1fr) 260px;
  }

  // In step with #playback-controls' min-height, as TheSnackbar is
  &.has-playback-controls {
    --playback-room: 56px;
    // A little more than the room, since the watched seat's username can wrap its chips onto a second line
    --playback-fit: 70px;
  }

  &.size-tablet {
    --chrome: 322px;
    --opp-hand-w: min(64px, calc(var(--fit-height) * 0.0970));
    --opp-hand-min: 30px;
    --opp-field-w: min(98px, calc(var(--fit-height) * 0.1477));
    --opp-field-min: 44px;
    --own-field-w: min(78px, calc(var(--fit-height) * 0.1181));
    --own-field-min: 40px;
    --own-hand-w: min(90px, calc(var(--fit-height) * 0.1350));
    --own-hand-min: 44px;
    --deck-height: min(110px, calc(var(--fit-height) * 0.2321));
    --deck-width: min(85px, calc(var(--fit-height) * 0.1793));
    --scrap-height: min(106px, calc(var(--fit-height) * 0.2236));
    --scrap-width: min(76px, calc(var(--fit-height) * 0.1603));
    --scrap-header-size: 20px;
    padding: 12px;
    padding-bottom: calc(12px + var(--playback-room));
    gap: 12px;
  }

  // About the design's sizes on a 844px-tall phone. A long field doesn't shrink sideways: it scrolls within its strip
  &.size-phone {
    --chrome: 336px;
    --opp-hand-w: min(64px, calc(var(--fit-height) * 0.0885));
    --opp-hand-min: 26px;
    --opp-field-w: min(78px, calc(var(--fit-height) * 0.1077));
    --opp-field-min: var(--opp-field-w);
    --own-field-w: min(70px, calc(var(--fit-height) * 0.0962));
    --own-field-min: 40px;
    --own-hand-w: min(70px, calc(var(--fit-height) * 0.0962));
    --own-hand-min: 42px;
    --deck-height: min(96px, calc(var(--fit-height) * 0.1846));
    --deck-width: min(74px, calc(var(--fit-height) * 0.1423));
    --seven-card-width: min(60px, calc(var(--fit-height) * 0.1154));
    --scrap-height: min(90px, calc(var(--fit-height) * 0.1731));
    --scrap-width: min(64px, calc(var(--fit-height) * 0.1231));
    --scrap-header-size: 16px;
    // Your panel docks to the bottom and side edges, so the board's own padding sits on the column
    padding: 12px 0 var(--playback-room);
    gap: 10px;

    .top-bar,
    .board-column {
      padding: 0 12px;
    }
  }

  // The phone's seats in two rows rather than four: the strips either side of the deck and scrap, then
  // your panel, whose field and hand share a row. The top bar sits over the piles' column
  &.is-landscape {
    --chrome: 146px;
    --fit-floor: 110px;
    --piles-column: 168px;
    --opp-hand-w: min(64px, calc(var(--fit-height) * 0.17));
    --opp-field-w: min(84px, calc(var(--fit-height) * 0.25));
    --own-field-w: min(100px, calc(var(--fit-height) * 0.29));
    --own-hand-w: min(100px, calc(var(--fit-height) * 0.29));
    // Capped so the two piles fit side by side in their column
    --deck-height: min(94px, calc(var(--fit-height) * 0.5));
    --deck-width: min(72px, calc(var(--fit-height) * 0.385));
    --seven-card-width: min(74px, calc(var(--fit-height) * 0.29));
    --scrap-height: min(90px, calc(var(--fit-height) * 0.485));
    --scrap-width: min(64px, calc(var(--fit-height) * 0.346));
    --scrap-header-size: 14px;
    position: relative;
    grid-template-rows: minmax(0, 1fr);
    // The board column is the only row, so a gap would only go to the empty rows after it
    gap: 0;
    padding-top: 6px;

    .top-bar {
      position: absolute;
      top: 4px;
      left: 50%;
      transform: translateX(-50%);
      width: var(--piles-column);
      padding: 0;
      gap: 0;
      justify-content: center;
    }

    .board-column {
      display: grid;
      grid-template-columns: minmax(0, 1fr) var(--piles-column) minmax(0, 1fr);
      grid-template-rows: minmax(min-content, 1fr) auto;
      gap: 6px;
    }

    // The next seat clockwise, first in the markup, sits on your left
    .board-column > :nth-child(1) {
      grid-area: 1 / 1;
    }
    .board-column > :nth-child(2) {
      grid-area: 1 / 3;
    }

    .piles {
      grid-area: 1 / 2;
      gap: 20px;
      // Clears the top bar, and the count badges on the piles' corners
      padding-top: 42px;

      // A Seven's label, between the top bar and its cards
      & :deep(#deck.reveal-top-two .seven-reveal-label) {
        top: -24px;
        font-size: 13px;
        line-height: 1.2;
      }
    }

    #player-panel {
      grid-area: 2 / 1 / auto / -1;
    }
  }
}

.top-bar {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  height: 36px;
  position: relative;
  z-index: 3;

  /* The dialogs a spectator sees are the players' own, so the game menu stays reachable under them */
  &.is-spectating {
    z-index: var(--z-above-overlays);
  }
}

.board-column {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  // Only on a window too short for even the smallest cards, so the page itself never scrolls
  overflow: hidden auto;

  // Each seat and the piles keep their height; only the room around the piles gives
  & > * {
    flex-shrink: 0;
  }
}

.size-phone .board-column {
  gap: 10px;
}

// Takes the board's spare height, so the deck and scrap sit centred between the strips and your panel
.piles {
  flex-grow: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 48px;

  & :deep(#deck),
  & :deep(#scrap) {
    margin: 0;
  }
}

.size-phone .piles {
  gap: 36px;
}

.history-rail {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  background-color: rgba(var(--v-theme-history-panel), 0.65);
  color: rgb(var(--v-theme-text-dark));
  text-shadow: none;
}

// Same type as the two-player History panel's title
.history-title {
  font-family: var(--font-heading-serif);
  font-size: 48px;
  font-weight: 700;
  text-align: center;
}

.rail-history-logs {
  flex: 1 1 auto;
  min-height: 0;
}

// The card that scuttles a point card sits over its target, offset right and down, rather than above or
// below it as at two players: the fields scroll sideways, which clips anything outside them
#three-player-game-view :deep(.player-card .scuttled-by-card.scuttled-by-opponent),
#three-player-game-view :deep(.player-card .scuttled-by-card.scuttled-by-player) {
  top: 8%;
  bottom: auto;
  height: 92%;
}

// It slides in a short way from the scuttling seat's side: the full 32px would clip it at the field's
// edge too
#three-player-game-view :deep(.scuttled-by-card.slide-up-enter-from),
#three-player-game-view :deep(.scuttled-by-card.slide-up-leave-to) {
  transform: translateY(-12px);
}

#three-player-game-view :deep(.scuttled-by-card.slide-down-enter-from),
#three-player-game-view :deep(.scuttled-by-card.slide-down-leave-to) {
  transform: translateY(12px);
}
</style>
