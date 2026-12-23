<template>
  <BaseDialog id="game-over-dialog" v-model="show">
    <template #title>
      <h1 :data-cy="headingDataAttr" :class="isMobilePortrait ? 'text-h4' : 'heading'">
        {{ heading }}
      </h1>
    </template>

    <template #body>
      <MatchScoreCounter
        :wins="leftPlayer.wins"
        :losses="rightPlayer.wins"
        :stalemates="stalemates"
        :latest-result="latestResult"
        :is-ranked="isRanked"
        :is-spectating="gameHistoryStore.isSpectating"
        :player-scores="playerScores"
      />
      <section class="d-flex justify-space-around mt-6 mb-8">
        <!-- Only ranked matches end, and they are two-player only -->
        <template v-if="matchIsOver">
          <MatchWonOrLostIndicator
            :username="leftPlayer.username"
            :won-match="leftPlayer.wonMatch"
            data-cy="player-match-result"
          />
          <MatchWonOrLostIndicator
            :username="rightPlayer.username"
            :won-match="rightPlayer.wonMatch"
            data-cy="opponent-match-result"
          />
        </template>
        <template v-else>
          <PlayerReadyIndicator
            v-for="(dialogPlayer, index) in dialogPlayers"
            :key="dialogPlayer.pNum"
            :player-username="dialogPlayer.username"
            :player-ready="dialogPlayer.rematch === true"
            :player-declined="dialogPlayer.rematch === false"
            card-face-name="rematch"
            small
            :data-cy="rematchIndicatorDataCy(dialogPlayer, index)"
          />
        </template>
      </section>
      <MatchStatusBanner />
    </template>

    <template #actions>
      <div class="d-flex gap-2">
        <v-btn
          class="mr-4"
          color="base-dark"
          variant="outlined"
          data-cy="gameover-go-home"
          :loading="leavingGame"
          @click="goHome"
        >
          {{ t('game.dialogs.gameOverDialog.goHome') }}
        </v-btn>
        <v-btn
          v-if="!matchIsOver"
          :color="rematchButtonColor"
          :disabled="rematchButtonDisabled"
          variant="flat"
          data-cy="gameover-rematch"
          @click="rematch"
        >
          {{ rematchButtonText }}
        </v-btn>
      </div>
    </template>
  </BaseDialog>
</template>

<script>
import { useI18n } from 'vue-i18n';
import { mapStores } from 'pinia';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';
import { useSnackbarStore } from '@/stores/snackbar';
import { useGameListStore } from '@/stores/gameList';
import { useGameOverPlayers } from './composables/playerData';
import BaseDialog from '@/components/BaseDialog.vue';
import GameStatus from '_/utils/GameStatus.json';
import MatchScoreCounter from './components/MatchScoreCounter.vue';
import MatchStatusBanner from './components/MatchStatusBanner.vue';
import MatchWonOrLostIndicator from './components/MatchWonOrLostIndicator.vue';
import PlayerReadyIndicator from '@/components/PlayerReadyIndicator.vue';

export default {
  name: 'GameOverDialog',
  components: {
    BaseDialog,
    MatchScoreCounter,
    MatchStatusBanner,
    MatchWonOrLostIndicator,
    PlayerReadyIndicator,
  },
  props: {
    modelValue: {
      type: Boolean,
      required: true,
    },
    playerWinsGame: {
      type: Boolean,
      required: true,
    },
    stalemate: {
      type: Boolean,
      required: true,
    },
  },
  setup() {
    const { t } = useI18n();
    const gameHistoryStore = useGameHistoryStore();
    const { seriesPlayers, dialogPlayers } = useGameOverPlayers();

    return {
      t,
      gameHistoryStore,
      seriesPlayers,
      dialogPlayers,
    };
  },
  data() {
    return {
      leavingGame: false,
    };
  },
  computed: {
    show: {
      get() {
        return this.modelValue;
      },
      set() {
        // do nothing - parent controls whether dialog is open
      },
    },
    ...mapStores(useGameStore, useSnackbarStore, useGameListStore),
    isTwoPlayer() {
      return this.gameStore.seatCount === 2;
    },
    // The two players a two-player dialog shows, left and right
    leftPlayer() {
      return this.dialogPlayers[0] ?? {};
    },
    rightPlayer() {
      return this.dialogPlayers[1] ?? {};
    },
    winnerId() {
      return this.gameStore.playerAt(this.gameStore.winnerPNum)?.id ?? null;
    },
    // The winner's seat in the first game of the match, which the spectator's P1/P2/P3 labels follow
    winnerSeriesSeat() {
      const seriesSeat = this.seriesPlayers.findIndex(({ id }) => id === this.winnerId);
      return seriesSeat === -1 ? this.gameStore.winnerPNum : seriesSeat;
    },
    /**
     * At three players W/L can't say which opponent won, so the counter shows each player's wins in
     * the first game's seating, the order the series name uses. Empty at two players, which keeps W/L
     */
    playerScores() {
      if (this.isTwoPlayer) {
        return [];
      }
      return this.seriesPlayers.map((seriesPlayer, index) => ({
        label: this.scoreLabel(seriesPlayer, index),
        wins: seriesPlayer.wins,
        wonLatestGame: !this.stalemate && seriesPlayer.id === this.winnerId,
      }));
    },
    heading() {
      if (this.gameHistoryStore.isSpectating) {
        return this.spectatorHeading;
      }
      if (this.matchIsOver) {
        // You win the match / you lose the match
        const messageName = this.leftPlayer.wonMatch
          ? 'game.dialogs.gameOverDialog.youWinTheMatch'
          : 'game.dialogs.gameOverDialog.youLoseTheMatch';
        return this.t(messageName);
      }
      // Draw / You Won / You Lose
      const messageName = this.stalemate
        ? 'game.dialogs.gameOverDialog.draw'
        : this.playerWinsGame
          ? 'game.dialogs.gameOverDialog.youWin'
          : 'game.dialogs.gameOverDialog.youLose';
      return this.t(messageName);
    },
    spectatorHeading() {
      const prefix = 'game.dialogs.gameOverDialog';
      if (this.gameStore.winnerPNum === null) {
        return this.t(`${prefix}.draw`);
      }
      const res = this.t(`${prefix}.p${this.winnerSeriesSeat + 1}Wins`);
      const matchTranslation = this.t(`${prefix}.match`);
      return this.matchIsOver ? `${res} ${matchTranslation}` : res;
    },
    headingDataAttr() {
      if (this.stalemate) {
        return 'stalemate-heading';
      }

      if (this.gameHistoryStore.isSpectating) {
        return `p${this.winnerSeriesSeat + 1}-wins-heading`;
      }

      return this.playerWinsGame ? 'victory-heading' : 'loss-heading';
    },
    latestResult() {
      if (this.stalemate) {
        return 'Stalemate';
      }
      if (this.gameHistoryStore.isSpectating) {
        return this.winnerSeriesSeat === 0 ? 'Won' : 'Lost';
      }

      return this.playerWinsGame ? 'Won' : 'Lost';
    },
    isMobilePortrait() {
      return this.$vuetify.display.xs;
    },
    currentMatch() {
      return this.gameStore.currentMatch;
    },
    stalemates() {
      return this.gameStore.currentMatch?.games.filter(
        (game) => game.status === GameStatus.FINISHED && game.winner === null,
      ).length;
    },
    isRanked() {
      return this.gameStore.isRanked;
    },
    matchIsOver() {
      return this.gameStore.currentMatch?.winner;
    },
    rematchButtonColor() {
      if (this.rematchButtonDisabled) {
        return undefined;
      }
      return this.isRanked ? 'primary' : 'casual';
    },
    rematchButtonText() {
      if (this.gameHistoryStore.isSpectating) {
        return 'Spectate';
      }
      return this.isRanked ? 'Continue Match' : 'Rematch';
    },
    rematchButtonDisabled() {
      if (this.gameHistoryStore.isSpectating) {
        return this.gameStore.someoneDeclinedRematch || this.gameStore.iWantToContinueSpectating;
      }
      return this.gameStore.otherPlayerDeclinedRematch || this.gameStore.iWantRematch;
    },
  },
  methods: {
    // Two-player indicators keep their you/opponent selectors; three-player ones are named by seat
    rematchIndicatorDataCy(dialogPlayer, index) {
      if (this.isTwoPlayer) {
        return index === 0 ? 'my-rematch-indicator' : 'opponent-rematch-indicator';
      }
      return `p${dialogPlayer.pNum}-rematch-indicator`;
    },
    // A spectator sees each player by their first-game seat; a player sees themself as "You"
    scoreLabel(seriesPlayer, index) {
      if (this.gameHistoryStore.isSpectating) {
        return `P${index + 1}`;
      }
      return seriesPlayer.isMe ? this.t('game.dialogs.gameOverDialog.you') : seriesPlayer.username;
    },
    async goHome() {
      this.leavingGame = false;
      this.$router.push('/');
      this.gameStore.setGameOver({
        gameOver: false,
        conceded: false,
        winner: null,
      });

      if (!this.gameHistoryStore.isSpectating) {
        await this.gameStore.requestRematch({ gameId: this.gameStore.id, rematch: false });
      }
    },
    async rematch() {
      try {
        if (this.gameHistoryStore.isSpectating) {
          return this.continueSpectating();
        }
        if (this.gameStore.isVsAi) {
          const gameId = await this.gameListStore.requestCreateAIGame(this.gameStore.id);
          this.$router.replace(`/ai/${gameId}`);
          return this.gameStore.requestGameState(gameId);
        }
        await this.gameStore.requestRematch({ gameId: this.gameStore.id, rematch: true });
      } catch (e) {
        this.snackbarStore.alert('Error requesting rematch');
        this.$router.push('/');
      }
    },
    async continueSpectating() {
      this.gameStore.iWantToContinueSpectating = true;
      if (this.gameStore.everyoneWantsRematch) {
        this.gameStore.iWantToContinueSpectating = false;
        let rematchGameId;
        try {
          ({ rematchGameId } = this.gameStore);
          const route = {
            name: this.$router.currentRoute.name,
            params: {
              gameId: rematchGameId,
            },
          };
          await this.gameStore.requestSpectate(rematchGameId, null, route);
          const gameStateIndex = this.gameStore.status === GameStatus.STARTED ? -1 : 0;
          this.$router.push({
            ...route,
            query: {
              gameStateIndex,
              pNum: this.gameStore.myPNum,
            },
          });
        } catch (err) {
          this.$router.push({
            name: 'Home',
            query: {
              gameId: rematchGameId,
              error: err?.message ?? err ?? `Could not spectate game ${rematchGameId}`,
            },
          });
        }
      }
      return;
    },
    iconFromGameStatus(gameStatus) {
      switch (gameStatus) {
        case 'W':
          return 'mdi-thumb-up-outline';
        case 'L':
          return 'mdi-thumb-down-outline';
        case 'I':
          return 'mdi-account-clock-outline';
        case 'D':
          return 'mdi-handshake-outline';
      }
    },
  },
};
</script>

<style scoped lang="scss">
#game-over-dialog {
  color: rgba(var(--v-theme-base-light));
}
.heading {
  text-align: center;
  text-align: center;
  font-family: Luckiest Guy;
  font-size: 64px;
  font-style: normal;
  font-weight: 400;
  line-height: normal;
  padding-top: 24px;
  width: 100%;
}
</style>
