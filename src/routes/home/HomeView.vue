<template>
  <AnnouncementDialog v-model:open="announcementOpen" :announcement="announcementData" />
  <EmailPreferenceDialog :waiting="announcementOpen || oAuthSignup" />
  <OauthSignupDialog v-model="oAuthSignup" />
  <div class="h-100 bg-base-dark">
    <v-container id="home-container" class="container">
      <h1 id="home-card-title">
        {{ t('home.gameFinder') }}
      </h1>
      <v-row>
        <v-col class="home-card-games" :cols="$vuetify.display.mdAndUp ? 8 : 12">
          <div id="game-list" class="mx-auto homeContent">
            <div class="py-3 d-flex mx-auto text-base-dark">
              <v-btn-toggle
                v-model="tab"
                rounded="0"
                color="base-dark"
                variant="text"
                mandatory
              >
                <v-btn :value="TABS.PLAY" data-cy-game-list-selector="play">
                  {{ t('global.play') }}
                </v-btn>

                <v-btn :value="TABS.SPECTATE" data-cy-game-list-selector="spectate">
                  {{ t('home.spectate') }}
                </v-btn>
              </v-btn-toggle>
            </div>
            <v-divider v-if="$vuetify.display.mdAndDown" color="base-dark" class="border-opacity-100" />
            <div v-if="loadingData" class="mx-3">
              <v-row v-for="i in 2" :key="`gamelistSkeleton${i}`" class="list-item py-2 ma-0 align-center">
                <v-col lg="6" cols="12" class="list-item__inner-text pb-0 ma-0 mb-2 mb-lg-3">
                  <v-skeleton-loader
                    class="pa-0"
                    type="text"
                    :max-width="160"
                    color="base-light"
                    height="30"
                  />
                  <v-skeleton-loader
                    class="pa-0"
                    type="text"
                    :max-width="130"
                    color="base-light"
                    height="30"
                  />
                </v-col>
                <v-col lg="6" cols="12" class="list-item__button mx-auto pa-0">
                  <v-skeleton-loader class="py-0 pl-0 pr-2 mx-auto" type="heading" color="base-light" />
                </v-col>
                <v-divider color="base-dark" class="border-opacity-25" />
              </v-row>
            </div>
            <v-window v-else v-model="tab" class="pa-4 overflow-y-auto">
              <v-window-item :value="TABS.PLAY">
                <!-- Your in-progress games lead the list; the Continue button's filled variant
                     distinguishes them from the joinable games below, so no heading is needed -->
                <template v-if="myCurrentGameList.length > 0">
                  <div v-for="game in myCurrentGameList" :key="`current-${game.id}`">
                    <GameListItem
                      :mode="GAME_LIST_ITEM_MODE.CURRENT"
                      :game-id="game.id"
                      :name="game.name"
                      :is-ranked="game.isRanked"
                      :can-archive="game.canArchive"
                      :updated-at="game.updatedAt"
                      :rule-set="game.ruleSet"
                      :opponents="game.opponents"
                      @error="handleError"
                    />
                  </div>
                </template>
                <p v-if="playableGameList.length === 0" data-cy="text-if-no-game" class="text-base-dark">
                  {{ t('home.noOpenGames') }}
                </p>
                <div v-for="game in playableGameList" :key="game.id">
                  <GameListItem
                    :mode="GAME_LIST_ITEM_MODE.JOIN"
                    :name="game.name"
                    :game-id="game.id"
                    :status="game.status"
                    :num-players="game.numPlayers"
                    :is-ranked="game.isRanked"
                    :rule-set="game.ruleSet"
                    @error="handleSubscribeError(game.id, $event)"
                  />
                </div>
              </v-window-item>
              <v-window-item :value="TABS.SPECTATE">
                <p
                  v-if="spectateGameList.length === 0"
                  data-cy="no-spectate-game-text"
                  class="text-base-dark"
                >
                  {{ t('home.noSpectatelist') }}
                </p>
                <div v-for="game in spectateGameList" :key="game.id">
                  <GameListItem
                    :mode="GAME_LIST_ITEM_MODE.SPECTATE"
                    :name="game.name"
                    :game-id="game.id"
                    :status="game.status"
                    :num-players="game.numPlayers"
                    :is-ranked="game.isRanked"
                    :rule-set="game.ruleSet"
                    :disable-spectate="game.isOver"
                    @error="handleError"
                  />
                </div>
              </v-window-item>
            </v-window>
          </div>
        </v-col>
      </v-row>
      <v-row>
        <v-col class="home-card-games" :cols="$vuetify.display.mdAndUp ? 8 : 12">
          <div class="mx-auto my-4 my-xl-2 homeContent">
            <CreateGameDialog @error="handleError" />
            <div class="d-flex flex-row justify-md-space-between justify-space-evenly align-center my-4">
              <v-btn
                v-if="!$vuetify.display.smAndUp"
                variant="text"
                color="base-light"
                class="px-2"
                href="https://discord.gg/9vrAZ8xGyh"
                target="_blank"
                size="x-large"
              >
                <img class="discord" src="/img/loginView/logo-discord-cream.svg">
              </v-btn>
              <v-btn
                v-else
                variant="outlined"
                class="text-subtitle-1 px-xl-16"
                color="base-light"
                href="https://discord.gg/9vrAZ8xGyh"
                target="_blank"
                size="x-large"
              >
                <img class="discord" src="/img/loginView/logo-discord-cream.svg">
                <span v-if="$vuetify.display.smAndUp">
                  {{ t('login.joinDiscord') }}
                </span>
              </v-btn>
              <v-btn
                variant="flat"
                color="base-light"
                class="px-8"
                data-cy="create-ai-game"
                @click="createAIGame"
              >
                {{ t('home.playVsAi') }}
              </v-btn>
            </div>
          </div>
        </v-col>
      </v-row>
    </v-container>
  </div>
</template>
<script>
import { mapStores } from 'pinia';
import { useGameListStore } from '@/stores/gameList';
import { useSnackbarStore } from '@/stores/snackbar';
import { useI18n } from 'vue-i18n';
import GameListItem, { GAME_LIST_ITEM_MODE } from '@/routes/home/components/GameListItem.vue';
import CreateGameDialog from '@/routes/home/components/CreateGameDialog.vue';
import GameStatus from '_/utils/GameStatus.json';
import AnnouncementDialog from './components/announcementDialog/AnnouncementDialog.vue';
import { announcementData } from './components/announcementDialog/data/announcementData';
import OauthSignupDialog from '@/routes/home/components/OauthSignupDialog.vue';
import EmailPreferenceDialog from '@/routes/home/components/EmailPreferenceDialog.vue';

const TABS = {
  PLAY: '/',
  SPECTATE: '/spectate-list',
};

export default {
  name: 'HomeView',
  components: {
    GameListItem,
    CreateGameDialog,
    AnnouncementDialog,
    OauthSignupDialog,
    EmailPreferenceDialog,
  },
  setup() {
    // Vuetify has its own translation layer that isn't very good
    // It seems to conflict with the namespace of vue-i18n so we need to import it at the component
    // level and utilize it this way with a composable. There may be another more global way but
    // I haven't found anything just yet
    const { t } = useI18n();
    return { t };
  },
  data() {
    return {
      TABS,
      GAME_LIST_ITEM_MODE,
      announcementData,
      // Read the tab from the url up front, so the user can switch tabs while the list loads
      tab: this.$route.path,
      loadingData: true,
      oAuthSignup: false,
      announcementOpen: false,
    };
  },
  computed: {
    ...mapStores(useGameListStore, useSnackbarStore),
    playableGameList() {
      return this.gameListStore.openGames;
    },
    spectateGameList() {
      return this.gameListStore.spectateGames;
    },
    myCurrentGameList() {
      return this.gameListStore.myCurrentGames;
    },
    buttonSize() {
      return this.$vuetify.display.mdAndDown ? 'small' : 'medium';
    },
  },
  watch: {
    tab(newVal) {
      this.setGameListUrl(newVal);
    },
    $route: {
      immediate: true,
      handler() {
        // `/` and `/spectate-list` reuse this component, so keep the tab in sync when moving between them
        if (Object.values(TABS).includes(this.$route.path)) {
          this.tab = this.$route.path;
        }
        if (this.$route.query?.error) {
          this.handleSubscribeError(Number(this.$route.query.gameId), this.t(this.$route.query.error));
          this.$router.replace('/');
        }
        if ([ 'discord', 'google' ].includes(this.$route.query?.oauthsignup)) {
          this.oAuthSignup = true;
          this.$router.replace('/');
        }
      },
    },
  },
  async created() {
    try {
      await this.gameListStore.requestGameList();
    } catch {
      this.snackbarStore.alert(this.t('home.failedToLoadGameList'));
    } finally {
      this.loadingData = false;
    }
  },
  methods: {
    setGameListUrl(url) {
      this.$router.replace(url);
      return (this.tab = url);
    },
    handleSubscribeError(gameId, message) {
      this.gameListStore.updateGameStatus({ id: gameId, newStatus: GameStatus.STARTED });
      this.handleError(message);
    },
    handleError(message) {
      this.creatingGame = false;
      this.snackbarStore.alert(message);
      this.showCreateGameDialog = false;
    },
    async createAIGame() {
      try {
        const gameId = await this.gameListStore.requestCreateAIGame();
        this.$router.push(`/ai/${gameId}`);
      } catch {
        this.handleError(this.t('home.failedToCreateAiGame'));
      }
    },
    logout() {
      this.gameListStore
        .requestLogout()
        .then(() => {
          this.$router.push('/login');
        })
        .catch((err) => {
          console.warn('Error logging out:', err);
        });
    },
  },
};
</script>
<style scoped lang="scss">
// width
::-webkit-scrollbar {
  width: 5px;
}

// Track
::-webkit-scrollbar-track {
  background: rgba(var(--v-theme-base-light));
  border-radius: 16px;
}

// Handle
::-webkit-scrollbar-thumb {
  background: rgb(var(--v-theme-base-dark));
  border-radius: 16px;
}

.discord {
  max-height: 30px;
  margin-right: 18px;
}

ul {
  padding-inline-start: 40px;
}

p {
  margin-top: 1rem;
}

.container {
  width: 75%;
  display: flex;
  justify-content: center;
  flex-direction: column;
}

.page-title {
  margin: 0 auto;
  text-align: center;
}

#logo {
  height: 20vh;
  margin: 0 auto;
}

.home-card-games {
  padding: 0;
  max-width: 640px;
  margin: 0 auto;
}

.homeContent {
  max-width: 580px;
}

#side-nav {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

#game-list-card {
  border-radius: 15px;
  margin-top: 0.5rem;
  padding: 0.25rem;
}

#game-list {
  box-sizing: border-box;
  background: rgba(var(--v-theme-base-light));
  border-radius: 8px;
  min-height: 50vh;
  max-height: 50vh;
  display: flex;
  margin: auto;
  flex-direction: column;

  p {
    text-align: center;
  }
}

#add-new-game {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
}

#card-content-header {
  padding: 0;
  display: flex;
  align-items: center;
}

#home-card-title {
  font-size: 5rem;
  color: rgba(var(--v-theme-base-light));
  font-family: var(--font-heading) !important;
  font-weight: 400;
  line-height: 5rem;
  margin: 32px auto 16px auto;
}
#game-list :deep(.v-skeleton-loader__heading) {
  height: 34px;
  width: 100%;
  border-radius: 4px;
}

@media (min-width: 1920px) {
  .homeContent {
    max-width: 100%;
  }
  .home-card-games {
    padding: 0;
    max-width: 100%;
    margin: 12px auto 5px auto;
  }
  #game-list {
    min-height: 60vh;
  }
}
@media (max-width: 844px) {
  #game-list {
    max-width: 100%;
  }
}
@media (max-width: 600px) {
  .discord {
    max-height: 40px;
    margin: 0;
  }
}
@media (max-width: 980px) {
  .container {
    width: 95%;
  }
  #home-card-title {
    font-size: 2rem;
  }
}

@media (min-width: 980px) {
  .container {
    .home & {
      height: auto;
      width: 80%;
      margin: 10vh auto;
      display: flex;
      justify-content: center;
      flex-direction: column;
    }
  }

  #game-list-card {
    padding: 0;
    margin: 0;
    line-height: 1.5;
  }

  #game-list {
    overflow: auto;
  }
}
</style>
