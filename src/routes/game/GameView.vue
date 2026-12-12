<template>
  <div id="game-view-wrapper">
    <!-- Unauthenticated/Must re-log in/ Unavailable game -->
    <template v-if="isGameUnavailable">
      <GameUnavailableView />
    </template>

    <!-- Authenticated View -->
    <template v-else>
      <div
        id="game-menu-wrapper"
        class="d-flex flex-column flex-sm-row align-center"
        :class="{ 'is-spectating': isSpectating }"
      >
        <SpectatorListMenu :spectating-users="spectatingUsers" :vuetify-display="$vuetify" />
        <GameMenu :is-spectating="isSpectating" @handle-error="handleError" />
        <v-icon
          v-if="$vuetify.display.xs"
          color="white"
          icon="mdi-account-clock"
          size="large"
          aria-label="Show game history"
          aria-hidden="false"
          role="button"
          @click.stop="showHistoryDrawer = !showHistoryDrawer"
        />
      </div>

      <!-- Mobile History Drawer -->
      <v-navigation-drawer
        v-if="$vuetify.display.xs"
        v-model="showHistoryDrawer"
        class="c-history-drawer"
        location="right"
      >
        <template #prepend>
          <v-list-item>
            <h3>{{ t('game.history.title') }}</h3>
            <template #append>
              <v-btn icon variant="text" @click.stop="showHistoryDrawer = !showHistoryDrawer">
                <v-icon
                  color="neutral"
                  icon="mdi-window-close"
                  size="large"
                  aria-label="window close icon"
                  aria-hidden="false"
                  role="img"
                />
              </v-btn>
            </template>
          </v-list-item>
        </template>

        <v-divider />

        <v-list density="compact">
          <v-list-item v-for="(log, index) in logs" :key="index" class="my-2">
            <p>
              {{ log }}
            </p>
          </v-list-item>
        </v-list>
      </v-navigation-drawer>

      <!-- Opponent Hand -->
      <div class="opponent-hand-container">
        <div id="opponent-hand" class="d-flex flex-column justify-start align-center px-2 pb-2 mx-auto">
          <div class="user-cards-grid-container">
            <UsernameToolTip id="opponent-username-container" :username="opponentUsername" />
            <div class="opponent-cards-container">
              <div id="opponent-hand-cards" class="d-flex justify-center align-start">
                <!-- One list for hidden and revealed cards. handKey keeps a card on the same node when revealed -->
                <div v-if="$vuetify.display.xs" class="opponent-hand-wrapper">
                  <!-- No v-slide-group-item: it renders no element, so the cards couldn't animate -->
                  <v-slide-group :show-arrows="true" :class="{ 'fit-hidden-hand': !showOpponentHand }">
                    <TransitionGroup :name="Transitions.SLIDE_UP">
                      <GameCard
                        v-for="card in opponent.hand"
                        :key="card.handKey"
                        :suit="card.suit ?? undefined"
                        :rank="card.rank ?? undefined"
                        :is-revealed="card.isRevealed"
                        :data-opponent-hand-card="card.isHidden ? '' : `${card.rank}-${card.suit}`"
                        class="opponent-hand-card"
                        animate-flip
                      />
                    </TransitionGroup>
                  </v-slide-group>
                </div>
                <TransitionGroup
                  v-else
                  tag="div"
                  :name="Transitions.SLIDE_UP"
                  class="opponent-hand-wrapper"
                >
                  <GameCard
                    v-for="card in opponent.hand"
                    :key="card.handKey"
                    :suit="card.suit ?? undefined"
                    :rank="card.rank ?? undefined"
                    :is-revealed="card.isRevealed"
                    :data-opponent-hand-card="card.isHidden ? '' : `${card.rank}-${card.suit}`"
                    class="opponent-hand-card"
                    animate-flip
                  />
                </TransitionGroup>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Opponent Score -->
      <h3 id="opponent-score" class="mb-3">
        <span>{{ t('game.score.points') }}: {{ opponentPointTotal }}</span>
        <ScoreGoalToolTip
          :king-count="opponentKingCount"
          :points-to-win="opponentPointsToWin"
          :is-player="false"
        />
      </h3>

      <!-- Draw / Scrap Piles -->
      <div class="deck-container">
        <div id="field-left">
          <v-card
            id="deck"
            :class="{ 'reveal-top-two': gameStore.resolvingSeven }"
            elevation="0"
            @click="drawCard"
          >
            <template v-if="!gameStore.resolvingSeven">
              <GameCard
                v-if="topCard?.isRevealed"
                :suit="topCard.suit"
                :rank="topCard.rank"
                :is-revealed="true"
                :data-revealed-top-card="`${topCard.rank}-${topCard.suit}`"
                class="revealed-top-card"
              />
              <v-card-actions class="c-deck-count">
                ({{ deckLength }})
              </v-card-actions>
              <h1 v-if="deckLength === 0" id="empty-deck-text">
                {{ t('game.pass') }}
              </h1>
            </template>

            <div
              v-if="gameStore.resolvingSeven"
              class="seven-reveal-outer"
              :class="{ 'seven-animating': gameStore.showingSevenReveal }"
            >
              <div
                id="seven-reveal-inner"
                class="d-flex"
              >
                <div
                  class="seven-card-wrapper"
                  :class="{
                    'seven-card-offset': !gameStore.firstCardRevealed,
                    'seven-card-revealing': gameStore.firstCardRevealed,
                  }"
                >
                  <GameCard
                    v-if="topCard"
                    :suit="gameStore.firstCardRevealed ? topCard?.suit : undefined"
                    :rank="gameStore.firstCardRevealed ? topCard?.rank : undefined"
                    :data-top-card="(gameStore.firstCardRevealed && topCard)
                      ? `${topCard.rank}-${topCard.suit}` : undefined"
                    :is-selected="topCardIsSelected"
                    class="mb-4 resolving-seven-card"
                    @click="selectTopCard"
                  />
                </div>
                <div
                  v-if="secondCard"
                  class="seven-card-wrapper"
                  :class="{
                    'seven-card-offset': !gameStore.secondCardRevealed,
                    'seven-card-revealing': gameStore.secondCardRevealed,
                  }"
                >
                  <GameCard
                    :suit="gameStore.secondCardRevealed ? secondCard?.suit : undefined"
                    :rank="gameStore.secondCardRevealed ? secondCard?.rank : undefined"
                    :data-second-card="(gameStore.secondCardRevealed && secondCard)
                      ? `${secondCard.rank}-${secondCard.suit}` : undefined"
                    :is-selected="secondCardIsSelected"
                    class="mb-4 resolving-seven-card"
                    @click="selectSecondCard"
                  />
                </div>
              </div>
              <p class="seven-reveal-label mt-2">
                {{ t('game.playFromDeck') }}
              </p>
            </div>
          </v-card>
          <ScrapPile :scrap="scrap" />
        </div>
      </div>

      <!-- Field -->
      <div class="field-container">
        <div id="field" class="d-flex justify-center align-center p-2 mx-auto">
          <div id="field-center">
            <div id="opponent-field">
              <TransitionGroup :name="opponentPointsTransition" tag="div" class="field-points">
                <div
                  v-for="(card, index) in opponent.points"
                  :key="card.id"
                  class="field-point-container"
                >
                  <GameCard
                    :suit="faceDownWhenTopdecked(card).suit"
                    :rank="faceDownWhenTopdecked(card).rank"
                    :is-valid-target="validMoves.includes(card.id)"
                    :data-opponent-point-card="`${card.rank}-${card.suit}`"
                    controlled-by="opponent"
                    :scuttled-by="card.scuttledBy"
                    @click="targetOpponentPointCard(index)"
                  />
                  <TransitionGroup :name="opponentJacksTransition" tag="div" class="jacks-container">
                    <GameCard
                      v-for="jack in card.attachments"
                      :key="jack.id"
                      :suit="faceDownWhenTopdecked(jack).suit"
                      :rank="faceDownWhenTopdecked(jack).rank"
                      :is-jack="true"
                      :is-valid-target="validMoves.includes(jack.id)"
                      :data-opponent-face-card="`${jack.rank}-${jack.suit}`"
                      @click="targetOpponentFaceCard(-index - 1)"
                    />
                  </TransitionGroup>
                </div>
              </TransitionGroup>
              <TransitionGroup :name="opponentFaceCardsTransition" tag="div" class="field-effects">
                <GameCard
                  v-for="(card, index) in opponent.faceCards"
                  :key="card.id"
                  :suit="faceDownWhenTopdecked(card).suit"
                  :rank="faceDownWhenTopdecked(card).rank"
                  :is-glasses="card.rank === 8 && !isTopdeckedCard(card)"
                  :is-valid-target="validMoves.includes(card.id)"
                  :data-opponent-face-card="`${card.rank}-${card.suit}`"
                  @click="targetOpponentFaceCard(index)"
                />
              </TransitionGroup>
            </div>
            <v-divider light />
            <div id="player-field" class="mb-4">
              <TransitionGroup :name="playerPointsTransition" tag="div" class="field-points">
                <div
                  v-for="card in gameStore.player.points"
                  :key="card.id"
                  class="field-point-container"
                >
                  <GameCard
                    :suit="faceDownWhenTopdecked(card).suit"
                    :rank="faceDownWhenTopdecked(card).rank"
                    :jacks="card.attachments"
                    :data-player-point-card="`${card.rank}-${card.suit}`"
                    :scuttled-by="card.scuttledBy"
                    controlled-by="player"
                  />
                  <TransitionGroup :name="playerJacksTransition" tag="div" class="jacks-container">
                    <GameCard
                      v-for="jack in card.attachments"
                      :key="jack.id"
                      :suit="faceDownWhenTopdecked(jack).suit"
                      :rank="faceDownWhenTopdecked(jack).rank"
                      :is-jack="true"
                      :data-player-face-card="`${jack.rank}-${jack.suit}`"
                    />
                  </TransitionGroup>
                </div>
              </TransitionGroup>
              <TransitionGroup :name="playerFaceCardsTransition" tag="div" class="field-effects">
                <GameCard
                  v-for="card in gameStore.player.faceCards"
                  :key="card.id"
                  :suit="faceDownWhenTopdecked(card).suit"
                  :rank="faceDownWhenTopdecked(card).rank"
                  :is-glasses="card.rank === 8 && !isTopdeckedCard(card)"
                  :data-player-face-card="`${card.rank}-${card.suit}`"
                />
              </TransitionGroup>
            </div>
          </div>
        </div>
      </div>

      <!-- History -->
      <div v-if="$vuetify.display.smAndUp" class="history-container">
        <div id="field-right">
          <div id="history" class="d-flex flex-column justify-start align-center elevation-10">
            <h3 class="history-title">
              {{ $t('game.history.title') }}
            </h3>
            <v-divider />
            <div id="history-logs" ref="logsContainer" class="d-flex flex-column">
              <p
                v-for="(log, index) in logs"
                :key="index"
                class="my-2"
                data-cy="history-log"
              >
                {{ log }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <h3 id="player-score">
        <span>{{ t('game.score.points') }}: {{ gameStore.playerPointTotal }}</span>
        <ScoreGoalToolTip
          :king-count="playerKingCount"
          :points-to-win="playerPointsToWin"
          :is-player="true"
        />
        <span
          id="turn-indicator"
          class="ml-2"
          :class="{ 'text-black': gameStore.isPlayersTurn, 'text-white': !gameStore.isPlayersTurn }"
        >
          {{ turnText }}
        </span>
      </h3>

      <!-- Player Hand -->
      <div class="player-hand-container">
        <div id="player-hand">
          <div
            v-if="!targeting"
            id="player-hand-cards"
            class="user-cards-grid-container"
            :class="{ 'my-turn': gameStore.isPlayersTurn }"
          >
            <UsernameToolTip
              v-if="$vuetify.display.smAndUp && !gameHistoryStore.showPlaybackControls"
              id="player-username-container"
              key="player-username"
              :username="gameStore.playerUsername"
              :is-player="true"
            />
            <div class="player-cards-container">
              <TransitionGroup
                tag="div"
                :name="Transitions.SLIDE_UP"
                class="d-flex justify-center align-start player-cards-mobile-overrides"
                :class="{ 'my-turn': gameStore.isPlayersTurn }"
              >
                <v-slide-group v-if="$vuetify.display.xs" key="slide-group" :show-arrows="true">
                  <v-slide-group-item v-for="(card, index) in gameStore.player.hand" :key="card.id">
                    <GameCard
                      :key="card.id"
                      :suit="card.suit"
                      :rank="card.rank"
                      :is-selected="selectedCard && card.id === selectedCard.id"
                      :is-frozen="card.isFrozen"
                      :is-revealed="card.isRevealed"
                      class="mt-2"
                      :is-hand-card="true"
                      :data-player-hand-card="`${card.rank}-${card.suit}`"
                      @click="selectCard(index)"
                    />
                  </v-slide-group-item>
                </v-slide-group>

                <GameCard
                  v-for="(card, index) in gameStore.player.hand"
                  v-else
                  :key="card.id"
                  :suit="card.suit"
                  :rank="card.rank"
                  :is-selected="selectedCard && card.id === selectedCard.id"
                  :is-frozen="card.isFrozen"
                  :is-revealed="card.isRevealed"
                  class="mt-2"
                  :is-hand-card="true"
                  :data-player-hand-card="`${card.rank}-${card.suit}`"
                  @click="selectCard(index)"
                />
              </TransitionGroup>
            </div>
            <HandSizeBadge v-if="!isSpectating" />
          </div>
          <TargetSelectionOverlay
            v-if="targeting && (selectedCard || cardSelectedFromDeck)"
            id="player-hand-targeting"
            key="target-selection-overlay"
            :selected-card="selectedCard || cardSelectedFromDeck"
            :is-players-turn="gameStore.isPlayersTurn"
            :move-display-name="targetingMoveDisplayName"
            @cancel="clearSelection"
          />
        </div>
      </div>

      <GameOverlays
        :opponent="opponent"
        :opponent-username="opponentUsername"
        :opponent-point-total="opponentPointTotal"
        :opponent-queen-count="opponentQueenCount"
        :targeting="targeting"
        :selected-card="selectedCard"
        :card-selected-from-deck="cardSelectedFromDeck"
        @clear-selection="clearSelection"
        @face-card="playFaceCard"
        @one-off="playOneOff"
        @points="playPoints"
        @target="beginTargeting"
      />
      <GameDialogs
        :opponent-username="opponentUsername"
        :opponent-point-total="opponentPointTotal"
        :opponent-queen-count="opponentQueenCount"
        @clear-selection="clearSelection"
        @handle-error="handleError"
      />
      <PlaybackControls v-if="gameHistoryStore.showPlaybackControls" />
    </template>
  </div>
</template>

<script>
import { mapStores } from 'pinia';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import Transitions from '_/utils/Transitions.json';
import { useAuthStore } from '@/stores/auth';
import { useGameHistoryStore } from '@/stores/gameHistory';
import { useSnackbarStore } from '@/stores/snackbar';
import UsernameToolTip from '@/routes/game/components/UsernameToolTip.vue';
import GameCard from '@/routes/game/components/GameCard.vue';
import GameDialogs from '@/routes/game/components/dialogs/GameDialogs.vue';
import { ROUTE_NAME_SPECTATE, setupSpectate } from '@/router';
import GameMenu from '@/routes/game/components/GameMenu.vue';
import GameOverlays from '@/routes/game/components/GameOverlays.vue';
import ScoreGoalToolTip from '@/routes/game/components/ScoreGoalToolTip.vue';
import GameUnavailableView from '@/routes/game/components/GameUnavailableView.vue';
import TargetSelectionOverlay from '@/routes/game/components/TargetSelectionOverlay.vue';
import ScrapPile from '@/routes/game/components/ScrapPile.vue';
import SpectatorListMenu from '@/routes/game/components/SpectatorListMenu.vue';
import PlaybackControls from './components/PlaybackControls.vue';
import HandSizeBadge from '@/routes/game/components/HandSizeBadge.vue';

export default {
  name: 'GameView',
  components: {
    GameCard,
    GameDialogs,
    GameMenu,
    GameOverlays,
    ScoreGoalToolTip,
    GameUnavailableView,
    TargetSelectionOverlay,
    ScrapPile,
    UsernameToolTip,
    SpectatorListMenu,
    PlaybackControls,
    HandSizeBadge,
  },
  async beforeRouteUpdate(to, from) {
    // Switching games keeps us on the same route, so beforeEnter doesn't re-run.
    // Without this the previous game stays on the board under the new URL --
    // browser back/forward between games of a match hits exactly that.
    const isNewSpectatedGame = to.name === ROUTE_NAME_SPECTATE &&
      to.params.gameId !== from.params.gameId &&
      Number(to.params.gameId) !== this.gameStore.id;

    return isNewSpectatedGame ? setupSpectate(to) : undefined;
  },
  setup() {
    const { t } = useI18n();
    return { t, Transitions };
  },
  data() {
    return {
      selectionIndex: null, // when select a card set this value
      targeting: false,
      targetingMoveName: null,
      targetingMoveDisplayName: null,
      topCardIsSelected: false,
      secondCardIsSelected: false,
      showHistoryDrawer: false,
      resizeHandler: null,
    };
  },
  computed: {
    ...mapStores(useAuthStore, useGameStore, useGameHistoryStore, useSnackbarStore),
    isGameUnavailable() {
      return this.gameStore.myPNum === null || !this.gameStore.player || !this.opponent;
    },
    isSpectating() {
      return this.gameHistoryStore.isSpectating;
    },
    //////////////
    // Opponent //
    //////////////
    // This board seats two players, so its opponent is the store's only one
    opponent() {
      return this.gameStore.opponents[0] ?? null;
    },
    opponentPNum() {
      return this.opponent?.pNum ?? null;
    },
    opponentUsername() {
      return this.opponent?.username ?? null;
    },
    opponentPointTotal() {
      return this.gameStore.pointTotalOf(this.opponentPNum);
    },
    opponentQueenCount() {
      return this.gameStore.queenCountOf(this.opponentPNum);
    },
    ////////////////////
    // Responsiveness //
    ////////////////////
    deckLogoWidth() {
      switch (this.$vuetify.display.name) {
        case 'xs':
          return 50;
        case 'sm':
          return 70;
        case 'md':
        case 'lg':
        case 'xl':
        default:
          return 140;
      }
    },
    ////////////////////////////////////////////
    // Game, Deck, Log, Scrap, and Spectators //
    ////////////////////////////////////////////
    deck() {
      return this.gameStore.deck;
    },
    scrap() {
      return this.gameStore.scrap;
    },
    logs() {
      return this.gameHistoryStore.log;
    },
    deckLength() {
      return this.deck.length;
    },
    spectatingUsers() {
      return this.gameStore.spectatingUsers;
    },
    /////////////////
    // King Counts //
    /////////////////
    playerKingCount() {
      return this.kingCount(this.gameStore.player);
    },
    opponentKingCount() {
      return this.kingCount(this.opponent);
    },
    ///////////////////
    // Points to Win //
    ///////////////////
    playerPointsToWin() {
      return this.gameStore.pointsToWin(this.playerKingCount);
    },
    opponentPointsToWin() {
      return this.gameStore.pointsToWin(this.opponentKingCount);
    },
    ///////////////////////////
    // Transition Directions //
    ///////////////////////////
    /**
     * True for the one list a topdecked card is leaving from. Every other list keeps its
     * usual direction, so a topdecked jack can head for the deck while the point card it was
     * stealing goes back to its owner in the same render.
     */
    topdeckZone() {
      return this.gameStore.topdeckedCardZone;
    },
    playerPointsTransition() {
      if (this.topdeckZone === 'playerPoints') {
        return this.toDeckTransition('player', 'points');
      }
      switch (this.gameStore.lastEventChange) {
        case 'resolve':
          // Different one-offs cause points to move in different directions
          switch (this.gameStore.lastEventOneOffRank) {
            // Twos and Sixes swap control of points between players
            case 2:
            case 6:
              return Transitions.SLIDE_UP;
            // Nines put the target on the deck; the only point card entering here is a
            // jacked card whose control reverts when its jack is topdecked
            case 9:
              return Transitions.SLIDE_UP;
            default:
              return Transitions.SLIDE_DOWN_LEFT;
          }
        case 'jack':
        case 'sevenJack':
          return Transitions.SLIDE_UP;
        case 'sevenPoints':
          return this.$vuetify.display.xs ? Transitions.SLIDE_DOWN : Transitions.ENTER_FROM_UPPER_LEFT;
        default:
          return Transitions.SLIDE_DOWN_LEFT;
      }
    },
    playerFaceCardsTransition() {
      if (this.topdeckZone === 'playerFaceCards') {
        return this.toDeckTransition('player', 'faceCards');
      }
      // Playing from the deck
      if (this.gameStore.lastEventChange === 'sevenFaceCard') {
        return this.$vuetify.display.xs ? Transitions.SLIDE_DOWN : Transitions.ENTER_FROM_UPPER_LEFT;
      }

      // Defaults in below (from hand) out left (to scrap)
      return Transitions.SLIDE_DOWN_LEFT;
    },
    opponentPointsTransition() {
      if (this.topdeckZone === 'opponentPoints') {
        return this.toDeckTransition('opponent', 'points');
      }
      switch (this.gameStore.lastEventChange) {
        // Jacks cause point cards to switch control (from/towards player)
        case 'jack':
        case 'sevenJack':
          return Transitions.SLIDE_DOWN;
        case 'sevenPoints':
          return this.$vuetify.display.xs ? Transitions.SLIDE_DOWN : Transitions.ENTER_FROM_LEFT;
        case 'resolve':
          // Different one-offs cause different direction transitions
          switch (this.gameStore.lastEventOneOffRank) {
            // Twos and sixes caus point cards to switch control (from/towards player)
            case 2:
            case 6:
              return Transitions.SLIDE_DOWN;
            // Nines move the target off the board entirely (to the deck), or hand a
            // jacked point card back down to the player
            case 9:
              return Transitions.SLIDE_DOWN;
            default:
              return Transitions.SLIDE_UP_DOWN;
          }
        // Defaults to in above (opponent's hand) out below (to scrap)
        default:
          return Transitions.SLIDE_UP_DOWN;
      }
    },
    opponentFaceCardsTransition() {
      if (this.topdeckZone === 'opponentFaceCards') {
        return this.toDeckTransition('opponent', 'faceCards');
      }
      // Playing from the deck
      if (this.gameStore.lastEventChange === 'sevenFaceCard') {
        return this.$vuetify.display.xs ? Transitions.SLIDE_DOWN : Transitions.ENTER_FROM_LEFT;
      }

      // Otherwise in from opponent hand, out towards scrap
      return Transitions.SLIDE_UP_DOWN;
    },
    /**
     * Jacks ride along with the point row they sit on, except when the jack itself is the
     * card being topdecked -- then it leaves for the deck while its point card goes home.
     */
    playerJacksTransition() {
      return this.topdeckZone === 'playerJacks'
        ? this.toDeckTransition('player', 'points')
        : this.playerPointsTransition;
    },
    opponentJacksTransition() {
      return this.topdeckZone === 'opponentJacks'
        ? this.toDeckTransition('opponent', 'points')
        : this.opponentPointsTransition;
    },
    //////////////////
    // Interactions //
    //////////////////
    selectedCard() {
      return this.selectionIndex !== null ? this.gameStore.player.hand[this.selectionIndex] : null;
    },
    turnText() {
      return this.t(this.gameStore.isPlayersTurn ? 'game.turn.yourTurn' : 'game.turn.opponentTurn');
    },
    validScuttleIds() {
      const selectedCard = this.gameStore.resolvingSeven ? this.cardSelectedFromDeck : this.selectedCard;
      if (!selectedCard) {
        return [];
      }
      return this.opponent.points
        .filter((potentialTarget) => {
          return (
            selectedCard.rank > potentialTarget.rank ||
            (selectedCard.rank === potentialTarget.rank && selectedCard.suit > potentialTarget.suit)
          );
        })
        .map((validTarget) => validTarget.id);
    },
    validFaceCardTargetIds() {
      switch (this.opponentQueenCount) {
        case 0: {
          const opponentFaceCardIds = this.opponent.faceCards.map((card) => card.id);
          const opponentJackIds = [];
          this.opponent.points.forEach((card) => {
            if (card.attachments.length > 0) {
              opponentJackIds.push(card.attachments[card.attachments.length - 1].id);
            }
          });
          return [ ...opponentFaceCardIds, ...opponentJackIds ];
        }
        case 1:
          return [ this.opponent.faceCards.find((card) => card.rank === 12).id ];
        default:
          return [];
      }
    },
    validMoves() {
      if (!this.gameStore.isPlayersTurn) {
        return [];
      }
      const selectedCard = this.gameStore.resolvingSeven ? this.cardSelectedFromDeck : this.selectedCard;
      if (!selectedCard) {
        return [];
      }
      switch (this.targetingMoveName) {
        case 'scuttle':
          return this.validScuttleIds;
        case 'jack':
          return this.opponent.points.map((validTarget) => validTarget.id);
        case 'targetedOneOff': {
          // Twos and nines can target face cards
          let res = [ ...this.validFaceCardTargetIds ];
          // Nines can additionally target points if opponent has no queens
          if (selectedCard.rank === 9 && this.opponentQueenCount === 0) {
            res = [ ...res, ...this.opponent.points.map((validTarget) => validTarget.id) ];
          }
          return res;
        }
        default:
          return [];
      }
    },
    // Sevens
    playingFromDeck() {
      return this.gameStore.playingFromDeck;
    },
    topCard() {
      return this.gameStore.topCard;
    },
    secondCard() {
      return this.gameStore.secondCard;
    },
    cardSelectedFromDeck() {
      if (this.topCardIsSelected) {
        return this.topCard;
      }
      if (this.secondCardIsSelected) {
        return this.secondCard;
      }
      return null;
    },
    showOpponentHand() {
      return this.gameStore.showOpponentHand;
    },
  },
  watch: {
    logs: function () {
      this.$nextTick(function () {
        this.scrollToLastLog();
      });
    },
    topCard(newTopCard, oldTopCard) {
      if (this.gameStore.id && oldTopCard && !newTopCard) {
        this.showCustomSnackbarMessage('game.snackbar.draw.exhaustedDeck');
      }
    },
  },
  created() {
    if (!this.authStore.authenticated) {
      this.authStore.mustReauthenticate = true;
    }
  },
  async mounted() {
    document.documentElement.style.setProperty('--browserHeight', `${window.innerHeight / 100}px`);
    this.resizeHandler = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--browserHeight', `${vh}px`);
    };
    window.addEventListener('resize', this.resizeHandler);
    this.scrollToLastLog();
  },
  beforeUnmount() {
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
    }
  },
  methods: {
    handleError(messageKey) {
      this.snackbarStore.alert(this.t(messageKey));
      this.clearSelection();
    },
    /**
     * Which way "toward the deck" is, for a card leaving the field during a nine's topdeck.
     * At xs the deck sits below the field; above xs it sits to the upper left, so a card on
     * the player's half travels up and left while one on the opponent's half goes straight
     * across. Jacks follow their own point row.
     */
    toDeckTransition(side, area) {
      if (this.$vuetify.display.xs) {
        return area === 'points' ? Transitions.TO_DECK_DOWN : Transitions.TO_DECK_DOWN_LEFT;
      }
      return side === 'player' ? Transitions.TO_DECK_UP_LEFT : Transitions.TO_DECK_LEFT;
    },
    isTopdeckedCard(card) {
      return card.id === (this.gameStore.topdeckedCard?.id ?? null);
    },
    /**
     * Withholds suit and rank from the card a nine is topdecking, which is all GameCard needs
     * to render its back (see its isBack check) and flips it via the existing CARD_FLIP
     * transition. Data attributes keep using the real card so selectors stay stable.
     */
    faceDownWhenTopdecked(card) {
      return this.isTopdeckedCard(card) ? { suit: undefined, rank: undefined } : card;
    },
    showCustomSnackbarMessage(messageKey) {
      this.snackbarStore.alert(this.t(messageKey), 'base-dark');
    },
    clearOverlays() {
      this.targeting = false;
    },
    clearSelection() {
      this.selectionIndex = null;
      this.secondCardIsSelected = false;
      this.topCardIsSelected = false;
      this.targetingMoveName = null;
      this.targetingMoveDisplayName = null;
      this.clearOverlays();
    },
    selectCard(index) {
      if (index === this.selectionIndex) {
        this.clearSelection();
      } else {
        this.selectionIndex = index;
      }
    },
    selectTopCard() {
      if (!this.gameStore.waitingForOpponentToPlayFromDeck) {
        this.secondCardIsSelected = false;
        this.topCardIsSelected = !this.topCardIsSelected;
      }
    },
    selectSecondCard() {
      if (!this.gameStore.waitingForOpponentToPlayFromDeck) {
        this.topCardIsSelected = false;
        this.secondCardIsSelected = !this.secondCardIsSelected;
      }
    },
    /**
     * Sets page data to configuring targeting for scuttle or one-off
     * @param move
     * 	{
     *		displayName: String e.g. 'One-Off',
     *		eventName: String e.g. 'oneOff',
     *		moveDescription: String,
     *		disabled: Boolean,
     *		disabledExplanation: Boolean,
     *	}
     */
    beginTargeting(move) {
      this.targeting = true;
      this.targetingMoveName = move.eventName;
      // Change targeting display name for Jack (instead of 'Royal')
      this.targetingMoveDisplayName = move.eventName === 'jack' ? 'Jack' : move.displayName;
    },
    /**
     * @returns number of kings a given player has
     * @param player is the player object
     */
    kingCount(player) {
      return player?.faceCards?.reduce((kingCount, card) => kingCount + (card.rank === 13 ? 1 : 0), 0) ?? 0;
    },
    //////////////////
    // Player Moves //
    //////////////////
    async drawCard() {
      if (!this.gameStore.resolvingSeven) {
        try {
          const drawCard = this.deckLength > 0;
          if (!drawCard) {
            await this.gameStore.requestPass();
          } else {
            await this.gameStore.requestDrawCard();
          }
        } catch (messageKey) {
          this.handleError(messageKey);
        } finally {
          this.clearSelection();
        }
      }
    },
    async playPoints() {
      this.clearOverlays();
      try {
        const { resolvingSeven } = this.gameStore;
        if (!resolvingSeven) {
          await this.gameStore.requestPlayPoints(this.selectedCard.id);
        } else {
          const deckIndex = this.topCardIsSelected ? 0 : 1;
          await this.gameStore.requestPlayPointsSeven({
            cardId: this.cardSelectedFromDeck.id,
            index: deckIndex,
          });
        }
      } catch (error) {
        this.handleError(error);
      } finally {
        this.clearSelection();
      }
    },
    async playFaceCard() {
      this.clearOverlays();
      try {
        const { resolvingSeven } = this.gameStore;
        const deckIndex = this.topCardIsSelected ? 0 : 1;
        if (!resolvingSeven) {
          await this.gameStore.requestPlayFaceCard(this.selectedCard.id);
        } else {
          await this.gameStore.requestPlayFaceCardSeven({
            cardId: this.cardSelectedFromDeck.id,
            index: deckIndex,
          });
        }
      } catch (messageKey) {
        this.handleError(messageKey);
      } finally {
        this.clearSelection();
      }
    },
    scuttle(targetIndex) {
      if (this.gameStore.resolvingSeven) {
        const deckIndex = this.topCardIsSelected ? 0 : 1;
        this.gameStore
          .requestScuttleSeven({
            cardId: this.cardSelectedFromDeck.id,
            targetId: this.opponent.points[targetIndex].id,
            index: deckIndex,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      } else {
        this.gameStore
          .requestScuttle({
            cardId: this.selectedCard.id,
            targetId: this.opponent.points[targetIndex].id,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      }
    },
    playTargetedOneOff(targetIndex, targetType) {
      let target;
      switch (targetType) {
        case 'faceCard':
          target = this.opponent.faceCards[targetIndex];
          break;
        case 'point':
          target = this.opponent.points[targetIndex];
          break;
        case 'jack':
          if (targetIndex < 0) {
            // targeting the last jack attached to a point card
            const targetJacks = this.opponent.points[-targetIndex - 1].attachments;
            target = targetJacks[targetJacks.length - 1];
          }
          break;
      }
      if (!target) {
        this.handleError('lobby.error.fallback');
        return;
      }
      if (this.gameStore.resolvingSeven) {
        const deckIndex = this.topCardIsSelected ? 0 : 1;
        this.gameStore
          .requestPlayTargetedOneOffSeven({
            cardId: this.cardSelectedFromDeck.id,
            targetId: target.id,
            index: deckIndex,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      } else {
        this.gameStore
          .requestPlayTargetedOneOff({
            cardId: this.selectedCard.id,
            targetId: target.id,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      }
    },
    playJack(targetIndex) {
      const target = this.opponent.points[targetIndex];
      if (this.gameStore.resolvingSeven) {
        const deckIndex = this.topCardIsSelected ? 0 : 1;
        this.gameStore
          .requestPlayJackSeven({
            cardId: this.cardSelectedFromDeck.id,
            index: deckIndex,
            targetId: target.id,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      } else {
        this.gameStore
          .requestPlayJack({
            cardId: this.selectedCard.id,
            targetId: target.id,
          })
          .then(this.clearSelection)
          .catch(this.handleError);
      }
    },
    targetOpponentPointCard(targetIndex) {
      if (!this.selectedCard && !this.topCardIsSelected && !this.secondCardIsSelected) {
        return;
      }
      let cardRank;
      if (this.gameStore.resolvingSeven) {
        if (!this.cardSelectedFromDeck) {
          return;
        }
        cardRank = this.cardSelectedFromDeck.rank;
      } else {
        if (!this.selectedCard) {
          return;
        }
        cardRank = this.selectedCard.rank;
      }
      switch (cardRank) {
        case 1:
        case 2:
        case 3:
        case 4:
        case 5:
        case 6:
        case 7:
        case 8:
        case 10:
          this.scuttle(targetIndex);
          return;
        case 11:
          this.playJack(targetIndex);
          return;
        case 9:
          if (this.targetingMoveName === 'targetedOneOff') {
            this.playTargetedOneOff(targetIndex, 'point');
          } else {
            this.scuttle(targetIndex);
          }
          return;
        default:
          return;
      }
    },
    targetOpponentFaceCard(targetIndex) {
      let cardToPlay = null;
      if (this.gameStore.resolvingSeven) {
        if (!this.cardSelectedFromDeck) {
          return;
        }
        cardToPlay = this.cardSelectedFromDeck;
      } else {
        if (!this.selectedCard) {
          return;
        }
        cardToPlay = this.selectedCard;
      }

      const targetType = targetIndex < 0 ? 'jack' : 'faceCard';
      switch (cardToPlay.rank) {
        case 2:
        case 9:
          this.playTargetedOneOff(targetIndex, targetType);
          return;
      }
    },
    // A four names its victim: the opponent, on this two-seat board
    fourTargetPNum(card) {
      return card.rank === 4 ? this.opponentPNum : undefined;
    },
    playOneOff() {
      if (this.gameStore.resolvingSeven) {
        if (!this.cardSelectedFromDeck) {
          return;
        }

        const deckIndex = this.topCardIsSelected ? 0 : 1;
        this.gameStore
          .requestPlayOneOffSeven({
            cardId: this.cardSelectedFromDeck.id,
            index: deckIndex,
            targetPNum: this.fourTargetPNum(this.cardSelectedFromDeck),
          })
          .then(this.clearSelection)
          .catch(this.handleError);
        return;
      }
      if (!this.selectedCard) {
        return;
      }

      this.gameStore
        .requestPlayOneOff(this.selectedCard.id, this.fourTargetPNum(this.selectedCard))
        .then(this.clearSelection)
        .catch(this.handleError);
    },
    scrollToLastLog() {
      if (this.$refs.logsContainer) {
        this.$refs.logsContainer.scrollTop = this.$refs.logsContainer.scrollHeight;
      }
    },
  },
};
</script>

<style lang="scss" scoped>
////////////
// Styles //
////////////
#game-view-wrapper {
  color: rgb(var(--v-theme-text-light));
  width: 100%;
  height: 100%;
  background-image: url('/img/game/board-background.webp');
  background-size: cover;
  background-position: center;
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  grid-template-rows: 15vh 5vh 55vh 5vh 20vh;
  grid-template-areas:
    'opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand'
    'decks decks opp-score opp-score opp-score opp-score history history'
    'decks decks field field field field history history'
    'score score score score score score score score'
    'hand hand hand hand hand hand hand hand';
}

#game-menu-wrapper {
  position: absolute;
  display: inline-block;
  right: 0;
  margin: 10px;
  z-index: 3;

  /* The dialogs a spectator sees are the players' own, so the game menu stays reachable under them */
  &.is-spectating {
    z-index: var(--z-above-overlays);
  }
}

.valid-move {
  cursor: pointer;
}

.opponent-hand-container {
  grid-area: opp-hand;
}

#opponent-hand {
  min-width: 50%;
  & #opponent-hand-cards {
    height: 100%;
    background: rgba(0, 0, 0, 0.46);

    // Hidden and revealed cards share one slot size, so each flips where it sits
    & .opponent-hand-card {
      scale: 0.8;
    }
    // Room for the slide-up animation, so the slide group doesn't cut off a card entering or leaving.
    // Only the cards and arrows take taps, so the extra room doesn't cover the username or the field
    & :deep(.v-slide-group) {
      margin-block: -32px;
      pointer-events: none;
    }
    & :deep(.v-slide-group__container) {
      padding-block: 32px;
    }
    & :deep(.v-slide-group__prev),
    & :deep(.v-slide-group__next) {
      margin-block: 32px;
      pointer-events: auto;
    }
    & .opponent-hand-card {
      pointer-events: auto;
    }
    // Like main, card backs shrink to fit the strip instead of scrolling until the whole hand is shown
    & .fit-hidden-hand :deep(.v-slide-group__content) {
      flex-shrink: 1;
      min-width: 0;
    }
    & .opponent-hand-wrapper {
      display: flex;
      justify-content: center;
      position: relative;
      height: 100%;
      width: 100%;
      // Hang the cards upside down from the top edge, so their corners and eyes stay in view
      transform: rotate(180deg);
    }
  }
}

#opponent-score {
  grid-area: opp-score;
  text-align: center;
  z-index: 1;
}

.field-container {
  grid-area: field;
}

#field {
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100%;
}

.deck-container {
  grid-area: decks;
}

#field-left {
  & #deck {
    cursor: pointer;
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    background-color: transparent;
    margin: 10px;
    height: min(29vh, calc((25vw - 20px) * 1.3));
    width: min(calc(29vh / 1.3), calc(25vw - 20px));
    isolation: isolate;
    transition: width var(--duration-fast) ease-in-out;
    contain: var(--contain-isolated);
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background-image: url('/img/game/bg-deck.png');
      background-size: cover;
      border-radius: inherit;
      filter: brightness(1);
      transition: filter var(--duration-normal);
      pointer-events: none;
      z-index: -1;
    }
    &.reveal-top-two {
      z-index: 1;
      overflow: visible;
      contain: none;
      &::before {
        filter: brightness(0.68);
      }

      & .seven-reveal-outer {
        flex: 1;
        align-self: stretch;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        overflow: visible;
      }

      & .seven-reveal-label {
        position: absolute;
        top: -48px;
        left: 50%;
        transform: translateX(-50%);
        width: max-content;
        max-width: 25vw;
        text-align: center;
        color: rgba(var(--v-theme-base-light));
        font-size: min(32px, 2.3vw);
        font-weight: bold;
        font-family: Changa;
      }

      & .seven-card-wrapper {
        margin-top: 32px;
        transition: translate var(--duration-medium-slow);

        &.seven-card-offset {
          translate: 72px 0;
        }
      }

      & .resolving-seven-card {
        width: min(9.5rem, 12vw);
      }

      // Rotation builds up in sync with each card's slide-in
      & .seven-animating .seven-card-wrapper {
        animation: sevenWrapperRotateIn var(--duration-normal) ease-out both;
      }

      & .seven-animating .seven-card-wrapper:nth-child(2) {
        animation-delay: var(--duration-normal);
      }

      // On reveal, rotation returns to neutral (higher specificity overrides RotateIn)
      & .seven-animating .seven-card-wrapper.seven-card-revealing {
        animation: sevenWrapperRotateOut var(--duration-medium-slow) ease-out both;
      }

      // Speed up card-flip for the seven reveal; higher specificity overrides the base rule
      & .card-flip-enter-active {
        transition-duration: var(--duration-medium-slow);
      }

      & .seven-animating .resolving-seven-card {
        animation: sevenCardSlideIn var(--duration-normal) ease-out both;
      }

      & .seven-animating .seven-card-wrapper:nth-child(2) .resolving-seven-card {
        animation-delay: var(--duration-normal);
      }
    }
    & #empty-deck-text {
      background-color: rgba(0, 0, 0, 0.8);
      padding-top: 50%;
      width: 100%;
      height: 100%;
      text-align: center;
      color: white;
      position: absolute;
    }
    // Sits exactly on the top card of bg-deck.png, which is anchored top-left and 149 of its 171px wide
    & .revealed-top-card {
      position: absolute;
      top: 0;
      left: 0;
      width: 87%;
      max-width: none;
      max-height: none;
      // GameCard's mx-1 utility class sets its margins with !important
      margin: 0 !important;
    }
    .c-deck-count {
      margin: 8px;
      padding: 4px;
      position: absolute;
      bottom: 0;
      background-color: rgba(0, 0, 0, 0.8);
      color: white;
    }
  }
}

#field-center {
  width: 100%;
  height: 100%;
}

.history-container {
  grid-area: history;
}

#field-right {
  height: 100%;
  padding-top: 0.5rem;

  #history,
  #card-preview {
    margin: 0 auto;
    padding: 0.5rem;
    width: 80%;
    max-width: 80%;
    height: 100%;
    border-radius: 20px;
  }
  #history {
    background-color: rgba(var(--v-theme-history-panel), 0.65);
    color: rgb(var(--v-theme-text-dark));
    & #history-logs {
      overflow: auto;
      overflow-wrap: anywhere;
      height: 85%;
      font-size: 0.75em;
      letter-spacing: 0.25px;
      font-family: var(--font-body-serif);
    }
  }
}

.history-title {
  font-size: 1.25em;
  font-weight: 700;
  font-family: var(--font-heading-serif);
}

@media screen and (min-width: 1024px) {
  #field-right {
    height: 100%;

    #history,
    #card-preview {
      height: 90%;
      width: 75%;
      margin-right: 3rem;
      margin-top: 2rem;
      padding: 1rem;
    }
    #history {
      & #history-logs {
        height: 85%;
        width: 100%;
        margin: 0 auto;
        overflow: auto;
        font-size: 1em;
        padding: 0 1.25rem;
      }
    }
  }
  .history-title {
    font-size: 48px;
  }
}

#field-left,
#field-center {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
}
#opponent-field,
#player-field {
  position: relative;
  width: 100%;
  height: 29vh;
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  border: 4px solid transparent;
  border-radius: 4px;
}
.field-points {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  width: 50%;

  .field-point-container {
    display: flex;
    flex-direction: row;
    max-height: 20vh;
    width: calc(20vh / 1.75);
    margin: 3px;
    position: relative;

    .jacks-container {
      position: absolute;
      right: -5%;
      top: 0;
      width: 100%;
      height: auto;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
  }
}
.field-effects {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: center;
  width: 50%;
}

#player-score {
  grid-area: score;
  text-align: center;
}

.player-hand-container {
  grid-area: hand;
}

#player-hand {
  min-width: 50%;
  height: 100%;
  & #player-hand-cards,
  & :deep(#player-hand-targeting) {
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.46);
    overflow-y: hidden;
    border-radius: 4px;
    transition:
      border-color var(--duration-slow),
      box-shadow var(--duration-slow),
      background var(--duration-slow);
    &.my-turn {
      border: 4px solid rgba(var(--v-theme-accent));
      box-shadow:
        0 15px 16px -12px rgba(0, 123, 59, 0.8),
        0 24px 38px 12px rgba(0, 123, 59, 0.8),
        0 10px 50px 16px rgba(33, 150, 83, 0.8) !important;
      background: linear-gradient(0deg, rgba(253, 98, 34, 1), rgba(255, 255, 255, 0.3));
    }
    &:not(.my-turn) {
      border: 4px solid transparent;
    }
  }
}

.user-cards-grid-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  position: relative;
  width: 100%;
}
#player-username-container {
  grid-column-end: span 2;
  align-self: end;
  margin-bottom: 15%;

  &:hover {
    z-index: 1;
  }
}

.player-cards-container {
  grid-column-start: 3;
  grid-column-end: span 8;
  padding-bottom: 24px; /* room for the hand size badge */
}

#opponent-username-container {
  grid-column-end: span 2;

  &:hover {
    z-index: 1;
  }
}
.opponent-cards-container {
  grid-column-start: 3;
  grid-column-end: span 8;
  position: absolute;
  width: 100%;
  height: 100%;
}

/* This function is used to make sure the game's height stays within the viewport */
/* between the url/status bars on mobile devices */
@function bh($quantity) {
  @return calc(var(--browserHeight, 1vh) * #{$quantity});
}

/* Mobile styling overrides */
@media (max-width: 600px) {
  #game-view-wrapper {
    grid-template-rows: bh(7) bh(5) bh(50) bh(20) bh(5) bh(13);
    grid-template-areas:
      'opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand opp-hand'
      'opp-score opp-score opp-score opp-score opp-score opp-score opp-score opp-score'
      'field field field field field field field field'
      'decks decks decks decks decks decks decks decks'
      'score score score score score score score score'
      'hand hand hand hand hand hand hand hand';
  }

  .field-points {
    .field-point-container {
      width: auto;

      .jacks-container {
        right: -25%;
        width: auto;
      }
    }
  }

  #field-left {
    flex-direction: row;
    & #deck {
      height: 13vh;
      width: calc(13vh / 1.3);

      &.reveal-top-two .resolving-seven-card {
        width: calc(13vh / 1.7);
      }

      &.reveal-top-two .seven-reveal-label {
        font-size: 18px;
        width: max-content;
        left: 50%;
        transform: translate(-50%, 24px);
      }
    }
  }
  #opponent-hand {
    & #opponent-hand-cards {
      height: 80%;
      & .opponent-hand-card {
        width: calc(10vh / 1.45);
        max-height: 10vh;
      }
    }
  }
  .player-cards-container {
    grid-column-start: 1;
    grid-column-end: span 12;
  }
}

@media (max-width: 960px) and (orientation: landscape) {
  #player-score {
    margin-top: -16px;
  }
}

</style>
