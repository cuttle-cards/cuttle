<template>
  <div
    :class="[ isPoints ? 'point-slot' : 'royal-slot', { 'glasses-slot': isGlasses } ]"
    :data-card-id="card.id"
  >
    <GameCard
      :suit="faceDownWhenTopdecked(card).suit"
      :rank="faceDownWhenTopdecked(card).rank"
      :is-glasses="isGlasses"
      :is-valid-target="validTargetIds.includes(card.id)"
      :controlled-by="isPoints ? side : ''"
      :scuttled-by="card.scuttledBy"
      :scuttled-from="scuttledFrom"
      v-bind="cardAttrs(card, isPoints ? 'point' : 'face')"
      @click="$emit('target-base', card.id)"
    >
      <template #overlay>
        <OwnerTab v-if="ownerMarks.has(card.id)" class="base-owner" :owner="ownerMarks.get(card.id)" />
      </template>
    </GameCard>
    <TransitionGroup
      tag="div"
      :name="Transitions.SEAT_MOVE"
      class="jacks-container"
      v-bind="transitionHooks"
    >
      <GameCard
        v-for="stealer in card.attachments"
        :key="stealer.id"
        :suit="faceDownWhenTopdecked(stealer).suit"
        :rank="faceDownWhenTopdecked(stealer).rank"
        :is-jack="true"
        :is-valid-target="validTargetIds.includes(stealer.id)"
        :data-card-id="stealer.id"
        v-bind="cardAttrs(stealer, 'face')"
        @click="$emit('target-stealer', stealer.id)"
      >
        <template #overlay>
          <OwnerTab v-if="ownerMarks.has(stealer.id)" class="stealer-owner" :owner="ownerMarks.get(stealer.id)" />
        </template>
      </GameCard>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import Transitions from '_/utils/Transitions.json';
import { useGameStore } from '@/stores/game';
import GameCard from '@/routes/game/components/GameCard.vue';
import OwnerTab from '@/routes/game/three-player/components/OwnerTab.vue';
import { stackOwnerMarks } from '@/routes/game/three-player/seats';
import { useTopdeckedCard } from '@/routes/game/three-player/composables/useTopdeckedCard';

/**
 * A card on a seat's field with the stealers on it: a point card and its jacks and jokers, or a Royal
 * and its jokers. Every card but the top one has a tab naming its owner, so you can see who gets the
 * stack back. The seat sizes it with --stack-w and --stack-min
 */
const props = defineProps({
  // The base, with its stealers in attachments, bottom to top
  card: {
    type: Object,
    required: true,
  },
  // Whose field it sits in: yours (the bottom panel) or an opponent's
  side: {
    type: String,
    required: true,
    validator: (val) => [ 'player', 'opponent' ].includes(val),
  },
  column: {
    type: String,
    required: true,
    validator: (val) => [ 'points', 'royals' ].includes(val),
  },
  validTargetIds: {
    type: Array,
    default: () => [],
  },
  // The side a scuttling card slides in from
  scuttledFrom: {
    type: String,
    default: '',
  },
  // From useSeatTransitionHooks, for stealers entering and leaving
  transitionHooks: {
    type: Object,
    required: true,
  },
});

defineEmits([ 'target-base', 'target-stealer' ]);

const gameStore = useGameStore();
const { isTopdeckedCard, faceDownWhenTopdecked } = useTopdeckedCard();

const isPoints = computed(() => props.column === 'points');
// Glasses lie sideways, except while a Nine flips them face down on their way to the deck
const isGlasses = computed(() => !isPoints.value && props.card.rank === 8 && !isTopdeckedCard(props.card));
const ownerMarks = computed(() =>
  stackOwnerMarks(
    props.card,
    gameStore.myPNum,
    gameStore.seatCount,
    (pNum) => gameStore.playerAt(pNum)?.username,
  ),
);

// Such as data-opponent-point-card="10-2"
function cardAttrs({ rank, suit }, kind) {
  return { [`data-${props.side}-${kind}-card`]: `${rank}-${suit}` };
}
</script>

<style lang="scss" scoped>
.point-slot,
.royal-slot {
  position: relative;
  flex: 0 1 var(--stack-w);
  min-width: min(var(--stack-min), var(--stack-w));

  & > .player-card {
    // GameCard sizes itself to the viewport; on this board the seat sizes it
    max-width: none;
    max-height: none;
    width: 100%;
    flex-grow: 0;
    // GameCard's mx-1 utility class sets its margins with !important
    margin: 0 !important;
  }

  // Glasses lie sideways
  &.glasses-slot {
    flex-basis: calc(var(--stack-w) * 1.45);
    min-width: calc(min(var(--stack-min), var(--stack-w)) * 1.45);

    & > .player-card {
      height: auto;
    }
  }

  // Stealers (jacks and jokers) sit half-size on the card's top-right corner, stacking downward, as in 1v1
  .jacks-container {
    position: absolute;
    right: -4px;
    top: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    // GameCard sizes a stealer to the viewport on phones; here it stays half the card it sits on
    & .jack {
      width: 50%;
      margin-bottom: -50%;
    }
  }
}

// Low on the base's left edge, clear of its rank above and its stealers on the right
.base-owner {
  left: 0;
  bottom: 8%;
  height: 15.5%;
  max-height: 20px;
  border-radius: 0 18% 18% 0;

  // Glasses are wider than they are tall
  .glasses-slot & {
    height: 22%;
  }
}

// On a stealer's top-right corner, clear of its rank on the left. No taller than the part of the stealer
// the next one leaves showing, so the next one never covers it
.stealer-owner {
  right: 0;
  top: 0;
  height: 29%;
  max-height: 20px;
  border-radius: 18% 0 0 18%;
}
</style>
