<template>
  <BaseDialog
    id="scrap-dialog"
    v-model="showDialog"
    :scrollable="true"
    :persistent="false"
    :attach="false"
  >
    <template #activator="{ props: dialogProps }">
      <span
        v-bind="dialogProps"
        @click="openDialog"
        @mousedown="isLongPressing = false"
        @touchstart="isLongPressing = false"
      >
        <div
          id="scrap"
          ref="scrap"
          class="d-flex flex-column align-center"
        >
          <PileCountBadge
            v-if="scrap.length > 0"
            :count="scrap.length"
            class="scrap-count-badge"
            data-cy="scrap-count-badge"
          />
          <TransitionGroup :name="disableEnterTransition ? 'no-transition' : 'scrap'">
            <GameCard
              v-for="(card, index) in scrapDisplay"
              :key="`scrap-card-${card.id}`"
              :suit="card.suit"
              :rank="card.rank"
              :custom-elevation="index > straightendIndex ? index : 0"
              :data-scrap-card="`${card.rank}-${card.suit}`"
              class="position-absolute scrap-card"
              :class="index > straightendIndex ? `scrap-card-${index % 10}` : ''"
            >
              <template v-if="index === scrapDisplay.length - 1" #overlay>
                <v-overlay
                  :model-value="true"
                  contained
                  persistent
                  scrim="base-dark"
                  opacity=".46"
                  class="d-flex flex-column justify-space-around align-center"
                  :class="smAndDown ? 'rounded-sm' : 'rounded-lg'"
                  content-class="d-flex flex-column align-center"
                >
                  <h3 id="scrap-header">{{ $t('game.scrap') }}</h3>
                  <v-btn v-if="!smAndDown" variant="outlined" color="base-light">
                    {{ $t('game.view') }}
                  </v-btn>
                </v-overlay>
              </template>
            </GameCard>
          </TransitionGroup>
          <Transition :name="threesTransition">
            <GameCard
              v-if="threeTarget"
              :rank="threeTarget.rank"
              :suit="threeTarget.suit"
              class="position-absolute"
              :data-three-target="`${threeTarget.rank}-${threeTarget.suit}`"
            />
          </Transition>
          <Transition name="scrap-empty">
            <div v-if="!scrap.length" id="empty-scrap-activator">
              <h3 id="scrap-header">{{ $t('game.scrap') }}</h3>
              <v-btn v-if="!smAndDown" variant="outlined" color="base-light">
                {{ $t('game.view') }}
              </v-btn>
            </div>
          </Transition>
        </div>
      </span>
    </template>
    <template #title>
      <div class="d-flex justify-space-between align-center w-100">
        <h1>{{ t('game.dialogs.scrapDialog.scrapPile') }}</h1>
        <v-btn
          icon
          color="base-light"
          variant="text"
          data-cy="close-scrap-dialog-x"
          aria-label="Close scrap dialog" 
          @click="showDialog = false"
        >
          <v-icon
            icon="mdi-close"
            size="large" 
            aria-hidden="true"          
          />
        </v-btn>
      </div>
    </template>
    <template #body>
      <div class="mt-4">
        <CardListSortable
          :cards="scrap"
          :empty-text="t('game.dialogs.scrapDialog.noCards')"
          data-selector-prefix="scrap-dialog"
        />
      </div>
    </template>
    <template #actions>
      <v-btn
        data-cy="close-scrap-dialog-button"
        color="base-dark"
        variant="flat"
        @click="showDialog = false"
      >
        {{ t('global.close') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script setup>
import { ref, computed, useTemplateRef } from 'vue';
import { useDisplay } from 'vuetify';
import { useI18n } from 'vue-i18n';
import { onLongPress } from '@vueuse/core';
import { useGameStore } from '_/src/stores/game';
import MoveType from '_/utils/MoveType.json';
import CardListSortable from '@/routes/game/components/CardListSortable.vue';
import BaseDialog from '@/components/BaseDialog.vue';
import GameCard from '@/routes/game/components/GameCard.vue';
import PileCountBadge from '@/routes/game/components/PileCountBadge.vue';

const props = defineProps({
  scrap: {
    type: Array,
    required: true,
  },
});

const { t } = useI18n();
const { smAndDown } = useDisplay();
const gameStore = useGameStore();

// Dialog
const showDialog = ref(false);

// Displayed Pile
const scrapDisplay = computed(() => props.scrap.slice(-10));
const threesTransition = computed(() => gameStore.lastEventPlayerChoosing ? `threes-player` : `threes-opponent`);

// Threes transition
const threeTarget = computed(() => gameStore.lastEventThreeTarget);
const disableEnterTransition = computed(() => {
  // Disable scrap-enter transition when three reorders the top 10 cards
  return gameStore.lastEventChange === MoveType.RESOLVE_THREE && !threeTarget.value;
});

// Tidying + messing up pile
const scrapWrapper = useTemplateRef('scrap');
const lastStraightenedCardId = ref(null);
const straightendIndex = computed(
  () => scrapDisplay.value.findIndex(card => card.id === lastStraightenedCardId.value)
);
const isLongPressing = ref(false);

// Straighten pile on long press; prevent opening dialog
onLongPress(scrapWrapper, () => {
  isLongPressing.value = true;
  const topScrapCardId = props.scrap[props.scrap.length -1].id;
  if (lastStraightenedCardId.value === topScrapCardId) {
    lastStraightenedCardId.value = null;
  } else {
    lastStraightenedCardId.value = topScrapCardId;
  }
}, {
  stop: true
});

// Prevent dialog on long press
function openDialog(e) {
  if (isLongPressing.value) {
    e.preventDefault();
    e.stopPropagation();
    isLongPressing.value = false;
    return;
  }
  // Allow normal click
};
</script>

<style lang="scss" scoped>
// A board sizes the pile with --scrap-height, --scrap-width, --scrap-header-size and --scrap-padding,
// and keeps a short pile's View button with --scrap-short-view; unset, it keeps the two-player board's
#scrap {
    position: relative;
    margin: 10px;
    height: var(--scrap-height, 29vh);
    width: var(--scrap-width, calc(29vh / 1.3));
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    transition: transform var(--duration-fast) ease-in-out;
    cursor: pointer;
    user-select: none;
    contain: var(--contain-isolated);
    // Lets a pile too short for its View button drop it
    container-type: size;

    & #scrap-header {
      font-family: var(--font-heading);
      color: rgba(var(--v-theme-base-light));
      text-align: center;
      font-size: var(--scrap-header-size, 40px);
      line-height: var(--scrap-header-size, 40px);
    }

    & #empty-scrap-activator {
      height: 100%;
      width: 100%;
      background-color: rgba(var(--v-theme-base-dark), .46);
      padding: var(--scrap-padding, 16px);
      border-radius: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-around;
      align-items: center;
    }

    & .scrap-card {
      transition: transform var(--duration-fast) ease-in;
    }

    // Half off the corner of the cards, above them. The cards sit in the middle of the pile and, where
    // it has room to spare, stop growing at GameCard's max-height
    & .scrap-count-badge {
      --card-max-height: 20vh;
      position: absolute;
      top: calc(max(0px, (100% - var(--card-max-height)) / 2) - var(--badge-size) * 0.4);
      right: calc(max(0px, (100% - var(--card-max-height) / 1.45) / 2) - var(--badge-size) * 0.4);
      z-index: 20;
    }

    // Pseudo-random rotation+translation of cards in the pile
    @for $i from 0 through 10 {
      & .scrap-card-#{$i} {
        $rotation: sin($i * 30) * 8deg; /* sin(degrees) returns -1 to 1 */
        $translateX: cos($i * 45) * 8px; /* cos(degrees) returns -1 to 1 */
        $translateY: sin($i * 60) * 5px;

        transform: translate($translateX, $translateY) rotate($rotation);
      }
    }
}

///////////////////////////////
// Entering Scrap Transition //
///////////////////////////////
#scrap .scrap-card.scrap-enter-active {
  transition: opacity var(--duration-slow) ease-out, transform var(--duration-slow) ease-out;
}

#scrap .scrap-card.scrap-enter-from {
  opacity: 0;
  transform: rotate(0deg) translateX(100px);
}

//////////////////////
// Three Transition //
//////////////////////
#scrap .threes-player-enter-active,
#scrap .threes-opponent-enter-active {
  transition:
    opacity var(--duration-normal) ease-in,
    transform var(--duration-normal) ease-in,
    rotate var(--duration-normal) ease-in;
}

#scrap .threes-player-enter-from,
#scrap .threes-opponent-enter-from {
  opacity: 0;
  transform: rotate(15deg) translateX(80px);
  rotate: 0 1 0 -90deg;
}

#scrap .threes-player-leave-active,
#scrap .threes-opponent-leave-active {
  transition: opacity var(--duration-slow) ease-out, transform var(--duration-slow) ease-out;
}

// Leaving towards player hand
#scrap .threes-player-leave-to {
  opacity: 0;
  transform: translate(200px, 50px);
}

// Leaving towards opponent hand
#scrap .threes-opponent-leave-to {
  opacity: 0;
  transform: translate(200px, -200px);
}
////////////////////////////////////////
// Empty Pile dissapearing transition //
////////////////////////////////////////
#scrap .scrap-empty-enter-active,
#scrap .scrap-empty-leave-active {
  transition: opacity var(--duration-normal) ease-in, rotate var(--duration-normal) ease-in;
}

#scrap .scrap-empty-leave-to {
  opacity: 0;
  rotate: 0 1 0 -90deg;
}

// The whole pile opens the scrap, so the button is only a hint. A short pile drops it and shrinks its
// header to fit, unless the board sizes its header to leave the button room, and sets --scrap-short-view
@container (max-height: 115px) {
  #scrap #scrap-header {
    font-size: var(--scrap-header-size, 18cqw);
    line-height: var(--scrap-header-size, 18cqw);
  }

  #scrap .v-btn {
    display: var(--scrap-short-view, none);
  }
}

@container (max-height: 80px) {
  #scrap .v-btn {
    display: none;
  }
}

@media (max-width: 960px) and (orientation: landscape) {
   #scrap #scrap-header {
      font-size: var(--scrap-header-size, 18px);
      line-height: var(--scrap-header-size, 18px);
    }
}

@media (max-width: 600px) {
  #scrap {
    height: var(--scrap-height, 13vh);
    width: var(--scrap-width, calc(13vh / 1.3));
  }

  #scrap .scrap-count-badge {
    --card-max-height: 10vh;
  }

  // Sized from the pile's width, so that the longest translation fits
  #scrap #scrap-header {
    font-size: var(--scrap-header-size, 18cqw);
    line-height: var(--scrap-header-size, 18cqw);
  }

  #scrap .threes-player-leave-to {
    opacity: 0;
    transform: translateY(200px);
  }
  
  #scrap .threes-opponent-leave-to {
    transform: translateY(-200px);
    opacity: 0;
  }

  #scrap .scrap-card.scrap-enter-from {
    transform: translateY(-80px);
    opacity: 0;
  }
}
</style>
