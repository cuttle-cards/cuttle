import { useGameStore } from '@/stores/game';
import { knownByMark } from '@/routes/game/three-player/seats';

/**
 * Marks a hand card that only some players know with the player who knows it, in their seat colour
 * as seen from the seat the board is viewed from. Shared by the three-player board and the dialogs
 * that show your hand. Two-player cards never carry knownBy, so they never get a mark
 */
export function useKnownByMark() {
  const gameStore = useGameStore();

  /**
   * @param {{ knownBy?: number[], isRevealed?: boolean }} card
   * @returns {{ pNum: number, initial: string, color: string, name: string } | null}
   */
  function markFor(card) {
    return knownByMark(
      card,
      gameStore.myPNum,
      gameStore.seatCount,
      (pNum) => gameStore.playerAt(pNum)?.username,
    );
  }

  return { markFor };
}
