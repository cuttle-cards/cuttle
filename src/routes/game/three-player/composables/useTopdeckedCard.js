import { useGameStore } from '@/stores/game';

/**
 * The card a Nine is putting on top of the deck shows its back while it leaves the field, as on the
 * two-player board
 */
export function useTopdeckedCard() {
  const gameStore = useGameStore();

  function isTopdeckedCard(card) {
    return card.id === (gameStore.topdeckedCard?.id ?? null);
  }

  /**
   * Withholds suit and rank from the topdecked card, which is all GameCard needs to render its back.
   * Data attributes keep using the real card so selectors stay stable
   */
  function faceDownWhenTopdecked(card) {
    return isTopdeckedCard(card) ? { suit: undefined, rank: undefined } : card;
  }

  return { isTopdeckedCard, faceDownWhenTopdecked };
}
