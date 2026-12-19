<template>
  <i18n-t
    :keypath="`game.dialogs.counterDialogs.threePlayer.${summary.key}`"
    tag="div"
    scope="global"
    data-cy="counter-stack-summary"
  >
    <template #player>
      <span data-cy="counter-stack-player">{{ summary.player }}</span>
    </template>
    <template #card>
      <GameCardName :card-name="summary.card.name" />
    </template>
    <template #owner>
      <span data-cy="counter-stack-owner">{{ summary.owner }}</span>
    </template>
    <template #target>
      <GameCardName v-if="summary.target" :card-name="summary.target.name" />
    </template>
  </i18n-t>
</template>

<script setup>
import { computed } from 'vue';
import { useGameStore } from '@/stores/game';
import GameCardName from '@/routes/game/components/GameCardName.vue';

/**
 * What the counter dialogs say is on the stack at three players, naming each player involved: who
 * played the top of the stack, and whose card or hand it acts on. Read from each Two's owner rather
 * than assuming the Twos alternate, which holds only at two players. Whoever reads it may counter, so
 * they never played the top of the stack themselves, but the card it acts on may be theirs
 */
const gameStore = useGameStore();

const usernameOf = (pNum) => gameStore.playerAt(pNum)?.username ?? '';

const summary = computed(() => {
  const { oneOff, twos, myPNum, whoseTurn } = gameStore;
  const topTwo = twos.at(-1);

  // A Two counters whatever is beneath it: the previous Two, or the one-off itself
  if (topTwo) {
    const countered = twos.at(-2) ?? oneOff;
    const counteredOwner = twos.at(-2)?.owner ?? whoseTurn;
    return {
      key: counteredOwner === myPNum ? 'counterYours' : 'counterPlayers',
      player: usernameOf(topTwo.owner),
      card: topTwo,
      owner: usernameOf(counteredOwner),
      target: countered,
    };
  }

  const victim = gameStore.oneOffTargetPNum;
  const target = gameStore.oneOffTarget;
  const caster = { player: usernameOf(whoseTurn), card: oneOff, owner: usernameOf(victim), target };
  // A Two or Nine targets a card; a Four targets a hand, so it names only the player
  if (target) {
    return { ...caster, key: victim === myPNum ? 'oneOffTargetingYou' : 'oneOffTargetingPlayer' };
  }
  if (victim !== null) {
    return { ...caster, key: victim === myPNum ? 'oneOffAgainstYou' : 'oneOffAgainstPlayer' };
  }
  return { ...caster, key: 'oneOff' };
});
</script>
