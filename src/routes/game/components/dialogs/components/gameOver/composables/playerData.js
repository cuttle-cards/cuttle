import { computed } from 'vue';
import { useGameStore } from '@/stores/game';
import { useGameHistoryStore } from '@/stores/gameHistory';

/**
 * The players the game-over dialog shows, each with what it says about them: their rematch answer,
 * their wins this match and whether they won it.
 *
 * - seriesPlayers: in the first game's seating. Every rematch rotates the seats, so this is the one
 *   order that stays put for the whole match, and the one the series name uses
 * - dialogPlayers: left to right as the dialog lists them. A player sees themself first, then their
 *   opponents clockwise; a spectator sees the series order
 */
export function useGameOverPlayers() {
  const gameStore = useGameStore();
  const gameHistoryStore = useGameHistoryStore();

  const matchGames = computed(() => gameStore.currentMatch?.games ?? []);

  function summarize(seatedPlayer) {
    const { id, pNum, username } = seatedPlayer;
    return {
      id,
      pNum,
      username,
      isMe: pNum === gameStore.myPNum && !gameHistoryStore.isSpectating,
      rematch: gameStore.rematchOf(pNum),
      wins: matchGames.value.filter((game) => game.winner === id).length,
      wonMatch: gameStore.isRanked && gameStore.currentMatch?.winner === id,
    };
  }

  const seriesPlayers = computed(() => {
    const seated = [ ...gameStore.players ].sort((a, b) => a.pNum - b.pNum);
    const [ firstGame ] = matchGames.value;
    const inFirstGameSeating = seated.map((_, pNum) =>
      seated.find(({ id }) => id === firstGame?.[`p${pNum}`]));
    // Without a first game to read, fall back to the current seating
    const ordered = inFirstGameSeating.every(Boolean) ? inFirstGameSeating : seated;
    return ordered.map(summarize);
  });

  const dialogPlayers = computed(() => {
    if (gameHistoryStore.isSpectating) {
      return seriesPlayers.value;
    }
    return [ gameStore.player, ...gameStore.opponents ].filter(Boolean).map(summarize);
  });

  return {
    seriesPlayers,
    dialogPlayers,
  };
}
