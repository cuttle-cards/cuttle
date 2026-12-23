<template>
  <BaseDialog
    id="counter-dialog"
    v-model="show"
    :title="t('game.dialogs.counterDialogs.counterTitle')"
    minimizable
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
              size="x-large"
              color="red"
              icon="mdi-target"
              aria-hidden="true"
            />
          </span>
          <GameCard :suit="target.suit" :rank="target.rank" />
        </div>
      </div>
      {{ t('game.dialogs.counterDialogs.playTwo') }}
    </template>

    <template #actions>
      <v-btn
        data-cy="counter"
        color="primary"
        variant="flat"
        @click="$emit('choose-to-counter')"
      >
        {{ t('game.dialogs.counterDialogs.counter') }}
      </v-btn>
      <v-btn
        data-cy="decline-counter-resolve"
        color="base-dark"
        variant="flat"
        class="ml-4"
        @click="resolve"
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
  name: 'ChooseWhetherToCounterDialog',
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
      required: true,
    },
    target: {
      type: Object,
      default: null,
    },
    // Whether you are the last who may counter, so passing resolves the one-off. Otherwise passing
    // declines to the next in line. Always true at two players
    lastInLine: {
      type: Boolean,
      default: true,
    },
  },
  emits: [ 'choose-to-counter', 'resolve' ],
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
  },
  methods: {
    resolve() {
      this.$emit('resolve');
    },
  },
};
</script>

<style lang="scss" scoped>
#target-wrapper {
  position: relative;
  & #target-icon-wrapper {
    position: absolute;
    width: 100%;
    height: 100%;
    z-index: 1;
  }
}
</style>
