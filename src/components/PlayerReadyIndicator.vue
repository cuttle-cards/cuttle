<template>
  <Transition name="cards" mode="out-in">
    <div v-if="playerUsername" class="player-card" :data-cy-ready-indicator="playerUsername">
      <div v-if="playerDeclined">
        <img
          src="/img/cards/card-back-declined.png"
          :alt="t('global.playerReady.playerDeclinedAlt', { playerUsername })"
          data-cy="player-declined-rematch"
          class="card-container"
          :class="{ small }"
        >
      </div>
      <template v-else>
        <div
          class="card-container"
          :class="{ 'ready' : playerReady, small }"
          data-cy="lobby-card-container"
        >
          <img
            :src="`/img/cards/card-${cardFaceName}.png`"
            class="card-front"
            :alt="t(`global.playerReady.${cardFaceName}Alt`, { playerUsername })"
            data-cy="lobby-ready-card"
          >
          <img
            src="/img/cards/card-back.png"
            class="card-back"
            :alt="t('global.playerReady.cardBackAlt', { playerUsername })"
            data-cy="lobby-back-card"
          >
          <div class="water-container">
            <div class="water" :class="{ 'reverseWater' : gameStarted }" />
          </div>
        </div>
      </template>
      <span class="player-name">{{ playerUsername }}</span>
    </div>
    <div v-else class="player-indicator" :style="{ padding: playerPadding }">
      <button
        v-if="inviteClickable"
        v-ripple
        type="button"
        class="avatar invite-button"
        data-cy="invite-button"
        @click="$emit('invite')"
      >
        <h3>
          {{ inviteCopied ? t('lobby.inviteCopied') : message }}
        </h3>
      </button>
      <div v-else class="avatar">
        <h3>
          {{ message }}
        </h3>
      </div>
    </div>
  </Transition>
</template>

<script>
import { useI18n } from 'vue-i18n';
export default {
  name: 'PlayerReadyIndicator',
  props: {
    playerUsername: {
      type: String,
      default: null,
    },
    playerReady: {
      type: Boolean,
      default: false,
    },
    small: {
      type: Boolean,
      default: false,
    },
    playerDeclined: {
      type: Boolean,
      default: false,
    },
    cardFaceName: {
      type: String,
      default: 'ready',
      validator: (val) => [ 'ready', 'rematch' ].includes(val),
    },
    gameStarted: {
      type: Boolean,
      default: false,
    },
    inviteClickable: {
      type: Boolean,
      default: false,
    },
    inviteCopied: {
      type: Boolean,
      default: false,
    },
  },
  emits: [ 'invite' ],
  setup() {
    const { t } = useI18n();
    return { t };
  },
  computed: {
    message() {
      return this.playerUsername || this.t('lobby.invite');
    },
    playerPadding() {
      return this.$vuetify.display.mdAndUp ? '72px 0' : '32px 0';
    },
    readyFontSize() {
      return this.$vuetify.display.mdAndUp ? '1.5em' : '1.15em';
    },
    readyPadding() {
      return this.$vuetify.display.mdAndUp ? '8px' : '4px';
    },
  },
};
</script>

<style lang="scss" scoped>
.card-container {
  // Viewport height alone oversizes the card on tall, narrow screens, such as a phone showing the
  // desktop site, so it is also capped in px and by the width of its column
  --card-height: min(35vh, 400px);
  width: min(100%, calc(var(--card-height) / 1.45));
  aspect-ratio: 1 / 1.45;
  transform-style: preserve-3d;
  perspective: 1200px;
  position: relative;
  contain: var(--contain-isolated);
  &.small {
    --card-height: min(20vh, 240px);
    // The game over dialog shrink-wraps its indicators, so there is no column width to fill
    width: calc(var(--card-height) / 1.45);
  }
}
.card-container img {
  width: 100%;
  height: 100%;
  border-radius: 10px;
  position: absolute;
  top: 0;
  left: 0;
  transition: rotate var(--duration-fast) ease-in-out;
  backface-visibility: hidden;
}
.card-back {
  z-index: -1;
}

.card-container .card-front {
  rotate: y -180deg;
}

.card-container.ready .card-front,
.card-container .card-back {
  rotate: y 0deg;
}

.card-container.ready .card-back {
  rotate: y 180deg;
}

.player-card {
  display: flex;
  flex-direction: column;
  place-items: center;
}
.player-name {
  padding: 5px;
  font-size: 1.5rem;
}
// Lobby seats have a fixed column width, so a long username wraps rather than spilling into the next seat
.card-container:not(.small) + .player-name {
  max-width: 100%;
  overflow-wrap: anywhere;
}
.player-indicator {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 8px;
}
.avatar {
  position: relative;
  width: min(100%, 124px);
  aspect-ratio: 1;
  border-radius: 50%;
  display: flex;
  justify-content: center;
  align-items: center;
  border: 4px dashed rgba(var(--v-theme-base-light));
  background-color: rgba(var(--v-theme-base-dark));
  z-index: 1;
}

.invite-button {
  cursor: pointer;
  color: inherit;
  font: inherit;
  padding: 0;
  overflow: hidden;
  transition:
    background-color 0.2s ease,
    border-color 0.2s ease,
    transform 0.2s ease;
}

.invite-button:hover {
  background-color: rgba(var(--v-theme-base-light), 0.18);
  border-color: rgba(var(--v-theme-base-light));
  transform: scale(1.03);
}

.invite-button:active {
  transform: scale(0.98);
}

.invite-button:focus-visible {
  outline: 2px solid rgba(var(--v-theme-base-light));
  outline-offset: 3px;
}

.water-container {
  position: absolute;
  top: 0;
  height: 100%;
  width: 100%;
  overflow: hidden;
  background-color: transparent;
  border-radius: 10px;
  -webkit-clip-path: polygon(0 0, 100%, 0, 90% 100%, 10% 100%);
  clip-path: polygon(0 0, 100%, 0, 90% 100%, 10% 100%);
}
.water {
  width: 3600px;
  height: 800px;
  background-image: url('/img/waves.svg');
  background-repeat: no-repeat;
  background-size: cover;
  position: relative;
  z-index: 1;
  animation: waving 5s forwards;
}

.water.reverseWater {
  animation: waving-reverse 3s forwards;
}

@keyframes waving {
  0% { transform: translate(-3000px, -120px); opacity: 1; }
  50% { opacity: 1; }
  80% { opacity: 1; }
  100% { transform: translate(0, 500px); opacity: 0; }
}

@keyframes waving-reverse {
  0% { transform: translate(0, 500px); opacity: 0; }
  30% { opacity: 1; }
  80% { opacity: 1; }
  100% { transform: translate(-3000px, -240px); opacity: 1; }
}

.cards-leave-active {
  animation: burst-bubble 0.5s ease;
}

@keyframes burst-bubble {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(0.8);
  }
  75% {
    transform: scale(1.1);
  }
  100% {
    transform: scale(1);
  }
}

@media (max-width: 600px) {
  .player-name {
    padding: 2px;
    font-size: 1rem;
  }
  .card-container {
    --card-height: 20vh;
  }
  .avatar h3 {
    font-size: 1rem;
  }
}
</style>
