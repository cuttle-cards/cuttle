import { inject, provide, watch } from 'vue';
import { useGameStore } from '@/stores/game';
import {
  cardLocations,
  diffMoves,
  scuttledFrom,
  SLIDE_DISTANCE,
  slideToward,
} from '@/routes/game/three-player/seatMoves';

const SEAT_TRANSITIONS = Symbol('seatTransitions');

// Directions a list falls back to for a card whose move it can't attribute to another seat or pile,
// as unit vectors that slideToward's distance scales
export const Direction = Object.freeze({
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
});

/**
 * Tracks where every card on the three-player board is, and works out each card's move as the board
 * changes. The board calls this once, and its strips and panel read it through useSeatTransitionHooks.
 *
 * The moves are worked out in a pre-flush watcher, which runs before the board re-renders, so they are
 * ready by the time its TransitionGroups start a card's enter or leave
 */
export function provideSeatTransitions() {
  const gameStore = useGameStore();
  let moves = new Map();

  watch(
    () => cardLocations(gameStore.players, gameStore.scrap, gameStore.deck),
    (after, before) => {
      moves = diffMoves(before, after, {
        topdeckedCardId: gameStore.topdeckedCard?.id ?? null,
        lastEventChange: gameStore.lastEventChange,
      });
    },
    { flush: 'pre' },
  );

  /**
   * @param {HTMLElement} el an entering or leaving card, which names its card in data-card-id
   * @param {'enter' | 'leave'} phase
   * @returns {{ x: number, y: number } | null} the offset it slides from (enter) or to (leave), or null
   * when its move is unknown or stays with one seat
   */
  function offsetFor(el, phase) {
    const id = el.dataset?.cardId;
    const move = id ? moves.get(id) : null;
    if (!move || gameStore.myPNum === null) {
      return null;
    }
    // A card enters from where it was, and leaves toward where it's going
    return phase === 'enter'
      ? slideToward(move.to, move.from, gameStore.myPNum, gameStore.seatCount)
      : slideToward(move.from, move.to, gameStore.myPNum, gameStore.seatCount);
  }

  provide(SEAT_TRANSITIONS, { offsetFor });
  return { offsetFor };
}

function setOffset(el, { x, y }) {
  el.style.setProperty('--seat-dx', `${x}px`);
  el.style.setProperty('--seat-dy', `${y}px`);
}

/**
 * The before-enter and before-leave hooks for one of the board's TransitionGroups named 'seat-move'.
 * Each sets the card's --seat-dx and --seat-dy, which the transition's start (enter) and end (leave)
 * offsets read: toward the seat or pile at the other end of the card's move, or the list's own
 * direction when there isn't one.
 *
 * A leaving card can't re-render its own style once it's out of the list, which is why the offsets go
 * on in a hook rather than a binding.
 *
 * @param {{ enter: { x: number, y: number }, leave: { x: number, y: number } }} defaults
 */
export function useSeatTransitionHooks(defaults) {
  const { offsetFor } = inject(SEAT_TRANSITIONS, { offsetFor: () => null });
  const scaled = ({ x, y }) => ({ x: x * SLIDE_DISTANCE, y: y * SLIDE_DISTANCE });

  return {
    onBeforeEnter: (el) => setOffset(el, offsetFor(el, 'enter') ?? scaled(defaults.enter)),
    onBeforeLeave: (el) => setOffset(el, offsetFor(el, 'leave') ?? scaled(defaults.leave)),
  };
}

/**
 * @returns {(card: object, victimPNum: number) => '' | 'above' | 'below'} the side a point card's
 * scuttler slides in from: the scuttling seat's side, read from the scuttling card's owner, or whose
 * turn it is (a scuttle is always played on your own turn)
 */
export function useScuttledFrom() {
  const gameStore = useGameStore();
  return (card, victimPNum) => {
    if (!card.scuttledBy || gameStore.myPNum === null) {
      return '';
    }
    const scuttlerPNum = card.scuttledBy.owner ?? gameStore.whoseTurn;
    return scuttledFrom(scuttlerPNum, victimPNum, gameStore.myPNum, gameStore.seatCount);
  };
}
