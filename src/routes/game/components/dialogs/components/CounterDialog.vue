<template>
  <ChooseWhetherToCounterDialog
    v-if="oneOff"
    :model-value="show && !choseToCounter"
    :one-off="oneOff"
    :twos-in-hand="twosInHand"
    :target="target"
    :last-in-line="lastInLine"
    @choose-to-counter="choseToCounter = true"
    @resolve="resolve"
  />

  <ChooseTwoDialog
    v-if="oneOff"
    :model-value="show && choseToCounter"
    :one-off="oneOff"
    :twos-in-hand="twosInHand"
    @counter="counter($event)"
    @resolve="resolve"
  />
</template>

<script>
import ChooseWhetherToCounterDialog from './ChooseWhetherToCounterDialog.vue';
import ChooseTwoDialog from './ChooseTwoDialog.vue';

export default {
  name: 'CounterDialog',
  components: {
    ChooseWhetherToCounterDialog,
    ChooseTwoDialog,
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
    // list of card objects for available twos
    twosInHand: {
      type: Array,
      required: true,
    },
    lastInLine: {
      type: Boolean,
      default: true,
    },
  },
  emits: [ 'counter', 'resolve' ],
  data() {
    return {
      choseToCounter: false,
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
  },
  methods: {
    counter(twoId) {
      this.$emit('counter', twoId);
      this.choseToCounter = false;
    },
    resolve() {
      this.$emit('resolve');
      this.choseToCounter = false;
    },
  },
};
</script>
