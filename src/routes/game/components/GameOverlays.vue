<template>
  <div class="game-overlays">
    <BaseOverlay
      id="waiting-for-game-to-start-scrim"
      v-model="waitingForGameToStart"
      persistent
    >
      <template #header>
        {{ t('game.overlays.waitingForGameToStart') }}
      </template>
      <v-btn
        color="secondary"
        class="mt-4"
        data-cy="leave-unstarted-game-button"
        :loading="leavingGame"
        @click="goHome"
      >
        {{ t('game.overlays.leaveGame') }}
      </v-btn>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-counter-scrim"
      v-model="showCounter"
      persistent
      scrim="base-dark"
    >
      <template #header>
        {{ showWaitingForOpponentToCounterMessage }}
      </template>
      <div id="counter-scrim-cards">
        <GameCard
          v-if="gameStore.oneOff"
          :rank="gameStore.oneOff.rank"
          :suit="gameStore.oneOff.suit"
          :data-overlay-one-off="`${gameStore.oneOff.rank}-${gameStore.oneOff.suit}`"
          :jacks="gameStore.twos"
          class="overlay-card"
        />
        <div>
          <GameCard
            v-for="(two, index) in gameStore.twos"
            :key="`overlay-two-${two.id}`"
            :rank="two.rank"
            :suit="two.suit"
            :data-overlay-counter="`${two.rank}-${two.suit}`"
            :class="`overlay-card overlay-two overlay-two-${index}`"
            :high-elevation="true"
          />
        </div>
      </div>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-discard-scrim"
      v-model="showDiscard"
      persistent
    >
      <template #header>
        {{ opponentDiscardingText }}
      </template>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-reveal-four-scrim"
      v-model="showRevealForFour"
      persistent
    >
      <template #header>
        {{ t('game.overlays.isRevealingForFour', { opponentUsername: actingUsername }) }}
      </template>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-choose-four-discards-scrim"
      v-model="showChooseFourDiscards"
      persistent
    >
      <template #header>
        {{ choosingFourDiscardsMessage }}
      </template>
      <div id="four-revealed-scrim-cards">
        <GameCard
          v-for="card in gameStore.fourRevealedCards"
          :key="`overlay-revealed-${card.id}`"
          :rank="card.rank"
          :suit="card.suit"
          :data-overlay-revealed-card="`${card.rank}-${card.suit}`"
        />
      </div>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-resolve-three-scrim"
      v-model="showPickFromScrap"
      persistent
    >
      <template #header>
        {{ choosingFromScrapMessage }}
      </template>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-play-from-deck-scrim"
      v-model="showWaitingForOpponentToPlayFromDeck"
    >
      <template #header>
        {{ t('game.overlays.playingFromDeck', { opponentUsername: actingUsername }) }}
      </template>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-to-discard-jack-from-deck"
      v-model="showWaitingForOpponentToDiscardJackFromDeck"
      persistent
    >
      <template #header>
        {{ t('game.overlays.mustDiscardJack', { opponentUsername: actingUsername }) }}
      </template>
    </BaseOverlay>

    <BaseOverlay
      id="waiting-for-opponent-stalemate-scrim"
      v-model="showStalemate"
    >
      <template #header>
        {{ t('game.overlays.consideringStalemate', { opponentUsername: actingUsername }) }}
      </template>
    </BaseOverlay>

    <MoveChoiceOverlay
      v-if="selectedCard || cardSelectedFromDeck"
      :model-value="!targeting && (!!selectedCard || !!cardSelectedFromDeck)"
      :selected-card="selectedCard || cardSelectedFromDeck"
      :card-selected-from-deck="cardSelectedFromDeck"
      :is-players-turn="gameStore.isPlayersTurn"
      :frozen-id="gameStore.player.frozenId"
      :playing-from-deck="gameStore.playingFromDeck"
      @points="$emit('points')"
      @face-card="$emit('face-card')"
      @scuttle="handleTargeting"
      @jack="handleTargeting"
      @joker="handleTargeting"
      @one-off="$emit('one-off')"
      @targeted-one-off="handleTargeting"
      @cancel="$emit('clear-selection')"
    />
  </div>
</template>

<script>
import { mapStores } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';

import BaseOverlay from '@/components/BaseOverlay.vue';
import MoveChoiceOverlay from '@/routes/game/components/MoveChoiceOverlay.vue';
import GameCard from '@/routes/game/components/GameCard.vue';

export default {
  name: 'GameOverlays',
  components: {
    BaseOverlay,
    MoveChoiceOverlay,
    GameCard,
  },
  props: {
    targeting: {
      type: Boolean,
      required: true,
    },
    selectedCard: {
      type: Object,
      default: null,
    },
    cardSelectedFromDeck: {
      type: Object,
      default: null,
    },
  },
  emits: [ 'points', 'face-card', 'one-off', 'clear-selection', 'target' ],
  setup() {
    const { t } = useI18n();
    return { t };
  },
  data() {
    return {
      leavingGame: false,
    };
  },
  computed: {
    ...mapStores(useGameStore, useGameHistoryStore),
    // The waitingForOpponent flags are false while the watched seat is the one choosing. A spectator
    // has no choice to make, so they get the waiting overlay then too
    isSpectating() {
      return this.gameHistoryStore.isSpectating;
    },
    showCounter() {
      return this.gameStore.waitingForOpponentToCounter || (this.isSpectating && this.gameStore.myTurnToCounter);
    },
    showDiscard() {
      const { waitingForOpponentToDiscard, showResolveFour, showResolveFive, showDiscardToHandLimit } =
        this.gameStore;
      return (
        waitingForOpponentToDiscard ||
        (this.isSpectating && (showResolveFour || showResolveFive || showDiscardToHandLimit))
      );
    },
    showRevealForFour() {
      return (
        this.gameStore.waitingForOpponentToRevealForFour || (this.isSpectating && this.gameStore.revealingForFour)
      );
    },
    showChooseFourDiscards() {
      return (
        this.gameStore.waitingForOpponentToChooseFourDiscards ||
        (this.isSpectating && this.gameStore.choosingFourDiscards)
      );
    },
    showPickFromScrap() {
      return this.gameStore.waitingForOpponentToPickFromScrap || (this.isSpectating && this.gameStore.pickingFromScrap);
    },
    showStalemate() {
      return (
        this.gameStore.waitingForOpponentToStalemate ||
        (this.isSpectating && this.gameStore.consideringOpponentStalemateRequest)
      );
    },
    showPlayFromDeck() {
      return this.gameStore.waitingForOpponentToPlayFromDeck || (this.isSpectating && this.gameStore.playingFromDeck);
    },
    choosingFourDiscardsMessage() {
      // "For you to discard" would be wrong for someone watching
      const key = this.isSpectating ? 'isChoosingDiscards' : 'isChoosingFourDiscards';
      return this.t(`game.overlays.${key}`, { opponentUsername: this.actingUsername });
    },
    waitingForGameToStart() {
      return !this.gameStore.allPlayersReady;
    },
    // Every waiting overlay names whoever the server says moves next
    actingUsername() {
      return this.gameStore.activePlayer?.username ?? null;
    },
    choosingFromScrapMessage(){
      return this.t('game.overlays.choosingFromScrap', { opponentUsername: this.actingUsername });
    },
    showWaitingForOpponentToCounterMessage() {
      const mayCounter = this.t('game.overlays.mayCounter', { opponentUsername: this.actingUsername });
      const mustResolve = this.t('game.overlays.mustResolve', { opponentUsername: this.actingUsername });
      const counterHolderHasTwo = this.gameStore.activePlayer?.hand.some((card) => card.rank === 2);
      // No counter is allowed against a stack whose top player has a Queen
      const topPlayerHasQueen = this.gameStore.queenCountOf(this.gameStore.stackTopPNum) > 0;
      if (topPlayerHasQueen || (this.gameStore.hasGlassesEight && !counterHolderHasTwo)) {
        return mustResolve;
      }
      return mayCounter;
    },
    // The seven's player must discard a jack or joker when neither revealed card has anything to steal
    showWaitingForOpponentToDiscardJackFromDeck() {
      return (
        this.showPlayFromDeck && this.gameStore.mustDiscardFromSeven(this.gameStore.whoseTurn)
      );
    },
    showWaitingForOpponentToPlayFromDeck() {
      return (
        this.showPlayFromDeck && !this.showWaitingForOpponentToDiscardJackFromDeck
      );
    },
    opponentDiscardingText() {
      return this.gameStore.activePlayer?.hand.length === 0
        ? this.t('game.overlays.skipsDiscarding', { opponentUsername: this.actingUsername })
        : this.t('game.overlays.isDiscarding', { opponentUsername: this.actingUsername });
    },
  },
  methods: {
    handleTargeting(event) {
      this.$emit('target', event);
    },
    async goHome() {
      this.leavingGame = true;
      this.leavingGame = false;
      this.$router.push('/');
      this.gameStore.setGameOver({
        gameOver: false,
        conceded: false,
        winner: null,
      });
    },
  },
};
</script>

<style scoped lang="scss">
.game-overlays {
  contain: var(--contain-isolated);
}

#four-revealed-scrim-cards {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 16px;
}

#counter-scrim-cards {
  position: absolute;
  display: flex;
  justify-content: center;
  width: 100%;
  margin-top: 16px;
}
.overlay-card {
  position: relative;
  display: inline-block;
  margin-right: -48px !important;
  min-width: 90px;
}
.overlay-two-0 {
  transform: rotate(-5deg);
}
.overlay-two-1 {
  transform: rotate(3deg);
}
.overlay-two-2 {
  transform: rotate(-10deg);
}
.overlay-two-3 {
  transform: rotate(-4deg);
}
</style>
