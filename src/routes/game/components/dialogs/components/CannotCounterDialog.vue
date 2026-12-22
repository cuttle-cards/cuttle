<template>
  <BaseDialog
    v-if="oneOff"
    id="cannot-counter-dialog"
    v-model="show"
    minimizable
    :title="t('game.dialogs.counterDialogs.cannotCounterTitle')"
  >
    <template #body>
      <CounterStackSummary class="my-2" />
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
import CounterStackSummary from './CounterStackSummary.vue';

export default {
  name: 'CannotCounterDialog',
  components: {
    BaseDialog,
    CounterStackSummary,
    GameCard,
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
    // Who played the top of the stack, named as the Queen's holder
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
      return this.t('game.dialogs.counterDialogs.reasons.playerWithQueen', {
        player: this.stackTopUsername,
      });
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
