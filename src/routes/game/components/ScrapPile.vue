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
          :class="{ 'has-count-badge': countAsBadge }"
        >
          <v-badge
            v-if="countAsBadge && scrap.length > 0"
            :content="scrap.length"
            inline
            color="primary"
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
                  <h3 v-if="!xs || countAsBadge" id="scrap-header">{{ $t('game.scrap') }}</h3>
                  <p v-if="!countAsBadge" id="scrap-length" class="text-base-light text-center mb-4 mt-1 ">
                    ({{ scrap.length }})
                  </p>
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
              <h3 v-if="!xs || countAsBadge" id="scrap-header">{{ $t('game.scrap') }}</h3>
              <p v-if="!countAsBadge" class="text-base-light text-center mb-4 mt-1">({{ scrap.length }})</p>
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

const props = defineProps({
  scrap: {
    type: Array,
    required: true,
  },
  // Shows the count as a badge on the pile's corner, rather than a line under its header
  countAsBadge: {
    type: Boolean,
    default: false,
  },
  // On the three-player board, the SeatRole ('you', 'next' or 'prev') of whoever chose a Three's card,
  // which heads toward their seat. Without it the card heads for the player or the one opponent
  threeChooserRole: {
    type: String,
    default: '',
    validator: (val) => [ '', 'you', 'next', 'prev' ].includes(val),
  },
});

const { t } = useI18n();
const { xs, smAndDown } = useDisplay();
const gameStore = useGameStore();

// Dialog
const showDialog = ref(false);

// Displayed Pile
const scrapDisplay = computed(() => props.scrap.slice(-10));
// The next seat's strip sits above the previous seat's, so a card it chooses travels further up
const threesTransition = computed(() => {
  switch (props.threeChooserRole) {
    case 'you':
      return 'threes-player';
    case 'prev':
      return 'threes-opponent';
    case 'next':
      return 'threes-next';
    default:
      return gameStore.lastEventPlayerChoosing ? 'threes-player' : 'threes-opponent';
  }
});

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
// A board sizes the pile with --scrap-height, --scrap-width, --scrap-header-size and --scrap-padding;
// unset, it keeps the two-player board's sizes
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

    & #scrap-length {
      font-family: var(--font-heading);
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

    // Half off the pile's corner, above its scattered cards
    & .scrap-count-badge {
      position: absolute;
      top: -8px;
      right: -8px;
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
#scrap .threes-opponent-enter-active,
#scrap .threes-next-enter-active {
  transition:
    opacity var(--duration-normal) ease-in,
    transform var(--duration-normal) ease-in,
    rotate var(--duration-normal) ease-in;
}

#scrap .threes-player-enter-from,
#scrap .threes-opponent-enter-from,
#scrap .threes-next-enter-from {
  opacity: 0;
  transform: rotate(15deg) translateX(80px);
  rotate: 0 1 0 -90deg;
}

#scrap .threes-player-leave-active,
#scrap .threes-opponent-leave-active,
#scrap .threes-next-leave-active {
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

// Three-player: leaving towards the next seat's strip, above the previous seat's
#scrap .threes-next-leave-to {
  opacity: 0;
  transform: translate(200px, -320px);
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

// The whole pile opens the scrap, so the button is only a hint
@container (max-height: 115px) {
  #scrap:not(.has-count-badge) .v-btn {
    display: none;
  }
}

// Without its count line, a pile showing a badge has room for the button down to here
@container (max-height: 80px) {
  #scrap.has-count-badge .v-btn {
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

  #scrap .threes-player-leave-to {
    opacity: 0;
    transform: translateY(200px);
  }
  
  #scrap .threes-opponent-leave-to {
    transform: translateY(-200px);
    opacity: 0;
  }

  #scrap .threes-next-leave-to {
    transform: translateY(-320px);
    opacity: 0;
  }

  #scrap .scrap-card.scrap-enter-from {
    transform: translateY(-80px);
    opacity: 0;
  }
}
</style>
