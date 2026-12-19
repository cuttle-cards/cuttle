<template>
  <div class="game-dialogs">
    <CounterDialog
      :model-value="showCounterDialog"
      :one-off="gameStore.oneOff"
      :target="gameStore.oneOffTarget"
      :twos-in-hand="twosInHand"
      :twos-played="twosPlayed"
      :three-player="threePlayer"
      :declines="declinesCounter"
      @resolve="resolve"
      @counter="counter($event)"
    />
    <CannotCounterDialog
      :model-value="showCannotCounterDialog"
      :one-off="gameStore.oneOff"
      :opponent-queen-count="stackTopQueenCount"
      :twos-played="twosPlayed"
      :target="gameStore.oneOffTarget"
      :three-player="threePlayer"
      :stack-top-username="stackTopUsername"
      :declines="declinesCounter"
      @resolve="resolve"
    />

    <FourDialog :model-value="gameStore.showResolveFour" @discard="discard" />
    <FourRevealDialog :model-value="gameStore.revealingForFour" @reveal="revealFour" />
    <FourDiscardDialog :model-value="gameStore.choosingFourDiscards" @discard="discardFour" />
    <FiveDialog v-if="gameStore.showResolveFive" @resolve-five="resolveFive" />
    <DiscardToHandLimitDialog
      :model-value="gameStore.showDiscardToHandLimit"
      @discard="discardToHandLimit"
    />

    <ThreeDialog
      :model-value="pickingFromScrap"
      :one-off="gameStore.oneOff"
      :scrap="scrap"
      @resolve-three="resolveThree($event)"
    />
    <SevenDoubleJacksDialog
      :model-value="showSevenDoubleJacksDialog"
      :top-card="topCard"
      :second-card="secondCard"
      @resolve-seven-double-jacks="resolveSevenDoubleJacks($event)"
    />
    <GameOverDialog
      v-if="gameIsOver"
      :model-value="gameIsOver"
      :player-wins-game="gameStore.playerWins"
      :stalemate="stalemate"
    />
    <ReauthenticateDialog :model-value="mustReauthenticate" />
    <OpponentRequestedStalemateDialog :model-value="consideringOpponentStalemateRequest" />
  </div>
</template>

<script>
import { mapStores } from 'pinia';
import { useGameStore } from '@/stores/game';
import { useAuthStore } from '@/stores/auth';
import CannotCounterDialog from './components/CannotCounterDialog.vue';
import CounterDialog from './components/CounterDialog.vue';
import FourDialog from './components/FourDialog.vue';
import FourRevealDialog from './components/FourRevealDialog.vue';
import FourDiscardDialog from './components/FourDiscardDialog.vue';
import DiscardToHandLimitDialog from './components/DiscardToHandLimitDialog.vue';
import GameOverDialog from './components/gameOver/GameOverDialog.vue';
import ReauthenticateDialog from './components/ReauthenticateDialog.vue';
import SevenDoubleJacksDialog from './components/SevenDoubleJacksDialog.vue';
import ThreeDialog from './components/ThreeDialog.vue';
import OpponentRequestedStalemateDialog from './components/OpponentRequestedStalemateDialog.vue';
import FiveDialog from './components/FiveDialog.vue';


export default {
  name: 'GameDialogs',
  components: {
    CannotCounterDialog,
    CounterDialog,
    DiscardToHandLimitDialog,
    FourDialog,
    FourRevealDialog,
    FourDiscardDialog,
    GameOverDialog,
    ReauthenticateDialog,
    SevenDoubleJacksDialog,
    ThreeDialog,
    OpponentRequestedStalemateDialog,
    FiveDialog
  },
  emits: [ 'clear-selection', 'handle-error' ],
  computed: {
    ...mapStores(useGameStore, useAuthStore),
    gameIsOver() {
      return this.gameStore.gameIsOver;
    },
    hasTwoInHand() {
      return this.twosInHand.length > 0;
    },
    myTurnToCounter() {
      return this.gameStore.myTurnToCounter;
    },
    // TODO: Refactor and combine usage in GameView.vue
    mustReauthenticate: {
      get() {
        return this.authStore.mustReauthenticate;
      },
      set(val) {
        this.authStore.mustReauthenticate = val;
      },
    },
    pickingFromScrap() {
      return this.gameStore.pickingFromScrap;
    },
    // The counter dialogs name each player at three players; two-player wording is unchanged (#1571)
    threePlayer() {
      return this.gameStore.seatCount > 2;
    },
    // Someone after you may still counter, so passing declines to them; the last in line resolves.
    // At two players the one opponent is always last in line
    declinesCounter() {
      return this.threePlayer && !this.gameStore.lastInLineToCounter;
    },
    stackTopUsername() {
      return this.gameStore.playerAt(this.gameStore.stackTopPNum)?.username ?? '';
    },
    scrap() {
      return this.gameStore.scrap;
    },
    secondCard() {
      return this.gameStore.secondCard;
    },
    // A Queen belonging to whoever played the top of the stack blocks every counter, as the server checks
    stackTopQueenCount() {
      return this.gameStore.queenCountOf(this.gameStore.stackTopPNum);
    },
    showCannotCounterDialog() {
      return (
        (this.myTurnToCounter && !this.hasTwoInHand) ||
        (this.myTurnToCounter && this.hasTwoInHand && this.stackTopQueenCount > 0)
      );
    },
    showCounterDialog() {
      return this.myTurnToCounter && this.hasTwoInHand && this.stackTopQueenCount === 0;
    },
    showSevenDoubleJacksDialog() {
      return (
        this.gameStore.playingFromDeck &&
        this.topCard.rank === 11 &&
        (!this.secondCard || this.secondCard.rank === 11) &&
        !this.gameStore.hasJackTargets(this.gameStore.myPNum)
      );
    },
    stalemate() {
      return this.gameStore.gameIsOver && this.gameStore.winnerPNum === null;
    },
    consideringOpponentStalemateRequest() {
      return this.gameStore.consideringOpponentStalemateRequest;
    },
    topCard() {
      return this.gameStore.topCard;
    },
    twosInHand() {
      return this.gameStore.player.hand.filter((card) => card.rank === 2);
    },
    twosPlayed() {
      return this.gameStore.twos;
    },
  },
  methods: {
    clearSelection() {
      this.$emit('clear-selection');
    },
    counter(twoId) {
      this.gameStore.requestCounter(twoId).then(this.clearSelection)
        .catch(this.handleError);
    },
    // Legacy: no live game can enter the four-discard phase as of rules 3.0.0, but the dialog
    // is still rendered when replaying a stored game that did, so the handler stays wired.
    discard(cardIds) {
      const [ cardId1 ] = cardIds;
      const cardId2 = cardIds.length > 1 ? cardIds[1] : null;
      this.gameStore
        .requestDiscard({
          cardId1,
          cardId2,
        })
        .catch(this.handleError);
    },
    revealFour(cardIds) {
      this.gameStore.requestRevealFour(cardIds).catch(this.handleError);
    },
    discardFour(cardIds) {
      this.gameStore.requestDiscardFour(cardIds).catch(this.handleError);
    },
    discardToHandLimit(cardIds) {
      this.gameStore.requestDiscardToHandLimit(cardIds);
    },
    handleError() {
      this.$emit('handle-error');
    },
    // Passing on a counter: only the last in line may resolve, and anyone before them declines (3c)
    resolve() {
      const request = this.declinesCounter
        ? this.gameStore.requestDeclineCounter()
        : this.gameStore.requestResolve();
      request.then(this.clearSelection)
        .catch(this.handleError);
    },
    resolveThree(cardId) {
      this.gameStore.requestResolveThree(cardId).then(this.clearSelection)
        .catch(this.handleError);
    },
    resolveFive(cardId) {
      this.gameStore.requestResolveFive(cardId);
    },
    resolveSevenDoubleJacks({ cardId, index }) {
      this.gameStore.requestResolveSevenDoubleJacks({ cardId, index })
        .then(this.clearSelection)
        .catch(this.handleError);
    },
  },
};
</script>
