<template>
  <BaseDialog
    v-if="oneOff"
    id="cannot-counter-dialog"
    v-model="show"
    minimizable
    :title="t('game.dialogs.counterDialogs.cannotCounterTitle')"
  >
    <template #body>
      <CounterStackSummary v-if="threePlayer" class="my-2" />
      <div v-else-if="!opponentLastTwo" class="my-2">
        {{ t(`game.dialogs.counterDialogs.opponentPlayed`) }}
        <GameCardName :card-name="oneOff.name" />
        {{ t(`game.dialogs.counterDialogs.oneOff`) }}
        <span v-if="target">
          {{ t(`game.dialogs.counterDialogs.target`) + t(`global.your`) }} 
          <GameCardName :card-name="target.name" />
        </span>
      </div>
      <div v-else class="my-2">
        {{ t(`game.dialogs.counterDialogs.opponentPlayed`) }}
        <GameCardName :card-name="opponentLastTwo.name" />
        {{ t(`game.dialogs.counterDialogs.toCounter`) }}
        <span v-if="playerLastTwo">
          {{ t(`global.your`) }}
          <GameCardName :card-name="playerLastTwo.name" />.
        </span>
      </div>
      <div class="d-flex justify-center align-center my-8">
        <GameCard :suit="oneOff.suit" :rank="oneOff.rank" />
        <p class="ml-8">
          {{ t(`game.moves.effects[${oneOff.rank}]`) }}
        </p>
        <div v-if="target" id="target-wrapper">
          <span id="target-icon-wrapper" class="d-flex justify-center align-center">
            <v-icon
              id="target-icon"
              size="x-large"
              color="red"
              icon="mdi-target"
              aria-hidden="true"
            />
          </span>
          <GameCard :suit="target.suit" :rank="target.rank" />
        </div>
      </div>
      {{ t(`game.dialogs.counterDialogs.cannotCounter`) + reason }}.
    </template>

    <template #actions>
      <v-btn
        data-cy="cannot-counter-counter"
        variant="flat"
        disabled
      >
        {{ t('game.dialogs.counterDialogs.counter') }}
      </v-btn>
      <v-btn
        data-cy="cannot-counter-resolve"
        color="base-dark"
        class="ml-4"
        variant="flat"
        @click="$emit('resolve')"
      >
        {{ lastInLine ? t('game.resolve') : t('game.dialogs.counterDialogs.decline') }}
      </v-btn>
    </template>
  </BaseDialog>
</template>

<script>
import { useI18n } from 'vue-i18n';
import BaseDialog from '@/components/BaseDialog.vue';
import GameCard from '@/routes/game/components/GameCard.vue';
import GameCardName from '@/routes/game/components/GameCardName.vue';
import CounterStackSummary from './CounterStackSummary.vue';

export default {
  name: 'CannotCounterDialog',
  components: {
    BaseDialog,
    CounterStackSummary,
    GameCard,
    GameCardName,
  },
  props: {
    modelValue: {
      type: Boolean,
      required: true,
    },
    oneOff: {
      type: Object,
      default: null,
    },
    target: {
      type: Object,
      default: null,
    },
    // The Queens of whoever played the top of the stack, any of which blocks every counter
    opponentQueenCount: {
      type: Number,
      default: 0,
    },
    twosPlayed: {
      type: Array,
      default: null,
    },
    // Names each player involved, since at three players "your opponent" could be either of two
    threePlayer: {
      type: Boolean,
      default: false,
    },
    // Who played the top of the stack, named as the Queen's holder at three players
    stackTopUsername: {
      type: String,
      default: '',
    },
    // Whether you are the last who may counter, so passing resolves the one-off. Otherwise passing
    // declines to the next in line. Always true at two players
    lastInLine: {
      type: Boolean,
      default: true,
    },
  },
  emits: [ 'resolve' ],
  setup() {
    const { t } = useI18n();
    return { t };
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
    // A Queen on top of the stack blocks the counter whatever is in your hand, so it alone is the reason
    reason() {
      if (this.opponentQueenCount === 0) {
        return this.t('game.dialogs.counterDialogs.reasons.noTwoPresent');
      }
      if (this.threePlayer) {
        return this.t('game.dialogs.counterDialogs.threePlayer.playerWithQueen', {
          player: this.stackTopUsername,
        });
      }
      return this.t('game.dialogs.counterDialogs.reasons.opponentWithQueen');
    },
    opponentLastTwo() {
      return this.twosPlayed && this.twosPlayed.length > 0
        ? this.twosPlayed[this.twosPlayed.length - 1]
        : null;
    },
    playerLastTwo() {
      return this.twosPlayed && this.twosPlayed.length > 1
        ? this.twosPlayed[this.twosPlayed.length - 2]
        : null;
    },
  },
};
</script>

<style lang="scss" scoped>
#target-wrapper {
  display: inline-block;
  position: relative;

  & #target-icon-wrapper {
    display: block;
    position: absolute;
    width: 100%;
    height: 100%;
    z-index: 1;
  }
}
</style>
