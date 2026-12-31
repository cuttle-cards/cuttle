import { inject, provide, toValue, watch } from 'vue';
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
  RIGHT: { x: 1, y: 0 },
});

/**
 * Tracks where every card on the three-player board is, and works out each card's move as the board
 * changes. The board calls this once, and its strips and panel read it through useSeatTransitionHooks.
 *
 * The moves are worked out in a pre-flush watcher, which runs before the board re-renders, so they are
 * ready by the time its TransitionGroups start a card's enter or leave
 *
 * @param {import('vue').MaybeRefOrGetter<boolean>} sidePiles whether the deck and scrap sit beside your
 * panel rather than above it
 */
export function provideSeatTransitions(sidePiles = false) {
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
   * @param {Array<number | string>} ignoreFrom places a move may start from that the list treats as
   * unknown, so it keeps its own direction
   * @returns {{ x: number, y: number } | null} the offset it slides from (enter) or to (leave), or null
   * when its move is unknown, ignored or stays with one seat
   */
  function offsetFor(el, phase, ignoreFrom = []) {
    const id = el.dataset?.cardId;
    const move = id ? moves.get(id) : null;
    if (!move || gameStore.myPNum === null || ignoreFrom.includes(move.from)) {
      return null;
    }
    // A card enters from where it was, and leaves toward where it's going
    const [ here, there ] = phase === 'enter' ? [ move.to, move.from ] : [ move.from, move.to ];
    return slideToward(here, there, gameStore.myPNum, gameStore.seatCount, toValue(sidePiles));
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
 * @param {import('vue').MaybeRefOrGetter<{ enter: object, leave: object }>} defaults a Direction for each
 * @param {{ ignoreFrom?: Array<number | string> }} options moves starting from these places use the
 * list's own direction
 */
export function useSeatTransitionHooks(defaults, { ignoreFrom = [] } = {}) {
  const { offsetFor } = inject(SEAT_TRANSITIONS, { offsetFor: () => null });
  const scaled = ({ x, y }) => ({ x: x * SLIDE_DISTANCE, y: y * SLIDE_DISTANCE });

  return {
    onBeforeEnter: (el) => setOffset(el, offsetFor(el, 'enter', ignoreFrom) ?? scaled(toValue(defaults).enter)),
    onBeforeLeave: (el) => setOffset(el, offsetFor(el, 'leave', ignoreFrom) ?? scaled(toValue(defaults).leave)),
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
