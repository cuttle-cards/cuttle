import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '@/stores/game';
import { useSnackbarStore } from '@/stores/snackbar';
import { stealTargetIds, topStealerIds } from '@/routes/game/three-player/seats';

/**
 * A board's move logic, shared by both boards: the card a player has picked, the targets it can
 * hit, and every move they make with it (draw, points, Royal, one-off, scuttle, Jack, Joker), including
 * playing from the deck during a Seven.
 *
 * Valid targets are worked out per opponent seat, each against that seat's own Queens, and every
 * target handler takes the id of the card clicked, so nothing here assumes a single opponent.
 * The one move that targets a player, the Four, takes its victim as an argument to playOneOff. The
 * two-player board passes its sole opponent; at three players playing a Four as a one-off targets a
 * player (beginTargetingPlayer), whose strip the board offers as a target, and targetPlayer plays it.
 */
// The move being targeted while a Four picks its victim: a player rather than a card
const FOUR_TARGET_MOVE = 'fourOneOff';

export function useMoveLogic() {
  const { t } = useI18n();
  const gameStore = useGameStore();
  const snackbarStore = useSnackbarStore();

  ///////////////
  // Selection //
  ///////////////
  const selectionIndex = ref(null);
  const topCardIsSelected = ref(false);
  const secondCardIsSelected = ref(false);
  const targeting = ref(false);
  const targetingMoveName = ref(null);
  const targetingMoveDisplayName = ref(null);

  const selectedCard = computed(() => {
    return selectionIndex.value !== null ? gameStore.player.hand[selectionIndex.value] : null;
  });

  // While resolving a Seven, the card being played is one of the top two of the deck
  const cardSelectedFromDeck = computed(() => {
    if (topCardIsSelected.value) {
      return gameStore.topCard;
    }
    if (secondCardIsSelected.value) {
      return gameStore.secondCard;
    }
    return null;
  });

  const cardToPlay = computed(() => (gameStore.resolvingSeven ? cardSelectedFromDeck.value : selectedCard.value));

  // Which of the deck's top two cards a Seven plays: 0 for the top card, 1 for the second
  const deckIndex = computed(() => (topCardIsSelected.value ? 0 : 1));

  function clearOverlays() {
    targeting.value = false;
  }

  function clearSelection() {
    selectionIndex.value = null;
    secondCardIsSelected.value = false;
    topCardIsSelected.value = false;
    targetingMoveName.value = null;
    targetingMoveDisplayName.value = null;
    clearOverlays();
  }

  function selectCard(index) {
    if (index === selectionIndex.value) {
      clearSelection();
    } else {
      selectionIndex.value = index;
    }
  }

  function selectTopCard() {
    if (!gameStore.waitingForOpponentToPlayFromDeck) {
      secondCardIsSelected.value = false;
      topCardIsSelected.value = !topCardIsSelected.value;
    }
  }

  function selectSecondCard() {
    if (!gameStore.waitingForOpponentToPlayFromDeck) {
      topCardIsSelected.value = false;
      secondCardIsSelected.value = !secondCardIsSelected.value;
    }
  }

  /**
   * Starts targeting for a move chosen in the move choice overlay
   * @param move { displayName: String e.g. 'One-Off', eventName: String e.g. 'oneOff', ... }
   */
  function beginTargeting(move) {
    targeting.value = true;
    targetingMoveName.value = move.eventName;
    // Name a Jack or Joker as itself in the targeting prompt (instead of 'Royal')
    const stealerNames = { jack: 'Jack', joker: 'Joker' };
    targetingMoveDisplayName.value = stealerNames[move.eventName] ?? move.displayName;
  }

  // Whether a Four is picking its victim, so the targets are players rather than cards
  const targetingPlayer = computed(() => targeting.value && targetingMoveName.value === FOUR_TARGET_MOVE);

  /**
   * Starts picking a player for the one-off about to be played, which is a Four, the one move whose
   * target is a player. Named as a one-off in the targeting prompt, as the Two and the Nine are
   */
  function beginTargetingPlayer() {
    beginTargeting({ eventName: FOUR_TARGET_MOVE, displayName: 'One-Off' });
  }

  ///////////////////
  // Valid targets //
  ///////////////////
  const opponentAt = (pNum) => gameStore.opponents.find((opponent) => opponent.pNum === pNum);

  // Royals and stealers a Two or Nine can hit on a seat: only the top stealer of a stack, on points or
  // Royals. One Queen protects everything but itself, and two or more protect everything
  function faceCardTargetIds(opponent) {
    switch (gameStore.queenCountOf(opponent.pNum)) {
      case 0:
        return [ ...opponent.faceCards.map((card) => card.id), ...topStealerIds(opponent) ];
      case 1:
        return [ opponent.faceCards.find((card) => card.rank === 12).id ];
      default:
        return [];
    }
  }

  function scuttleTargetIds(opponent, card) {
    return opponent.points
      .filter((target) => card.rank > target.rank || (card.rank === target.rank && card.suit > target.suit))
      .map((target) => target.id);
  }

  /**
   * Ids of the cards on one opponent's board that the selected card can target with the move
   * being targeted. Empty when it is not your turn or no card is selected.
   */
  function validTargetIdsOn(pNum) {
    const opponent = opponentAt(pNum);
    const card = cardToPlay.value;
    if (!gameStore.isPlayersTurn || !opponent || !card) {
      return [];
    }
    const hasNoQueens = gameStore.queenCountOf(pNum) === 0;
    switch (targetingMoveName.value) {
      case 'scuttle':
        return scuttleTargetIds(opponent, card);
      case 'jack':
      case 'joker':
        return stealTargetIds(opponent, card);
      case 'targetedOneOff': {
        // Twos and Nines target Royals and jacks; Nines can also target points with no Queen in the way
        const pointIds = card.rank === 9 && hasNoQueens ? opponent.points.map((target) => target.id) : [];
        return [ ...faceCardTargetIds(opponent), ...pointIds ];
      }
      default:
        return [];
    }
  }

  // Valid targets on every opponent's board
  const validTargetIds = computed(() => gameStore.opponents.flatMap(({ pNum }) => validTargetIdsOn(pNum)));

  /**
   * The opponents a Four being targeted can hit: every one of them, since a Four discards from a hand,
   * which no Queen protects, and an empty hand just discards nothing. Empty unless a Four is targeting
   */
  const validTargetPNums = computed(() => {
    if (!targetingPlayer.value || !gameStore.isPlayersTurn || cardToPlay.value?.rank !== 4) {
      return [];
    }
    return gameStore.opponents.map(({ pNum }) => pNum);
  });

  //////////////////
  // Player moves //
  //////////////////
  function handleError(messageKey) {
    snackbarStore.alert(t(messageKey));
    clearSelection();
  }

  async function drawCard() {
    if (gameStore.resolvingSeven) {
      return;
    }
    try {
      if (gameStore.deck.length > 0) {
        await gameStore.requestDrawCard();
      } else {
        await gameStore.requestPass();
      }
    } catch (messageKey) {
      handleError(messageKey);
    } finally {
      clearSelection();
    }
  }

  async function playPoints() {
    clearOverlays();
    try {
      if (!gameStore.resolvingSeven) {
        await gameStore.requestPlayPoints(selectedCard.value.id);
      } else {
        await gameStore.requestPlayPointsSeven({
          cardId: cardSelectedFromDeck.value.id,
          index: deckIndex.value,
        });
      }
    } catch (messageKey) {
      handleError(messageKey);
    } finally {
      clearSelection();
    }
  }

  async function playFaceCard() {
    clearOverlays();
    try {
      if (!gameStore.resolvingSeven) {
        await gameStore.requestPlayFaceCard(selectedCard.value.id);
      } else {
        await gameStore.requestPlayFaceCardSeven({
          cardId: cardSelectedFromDeck.value.id,
          index: deckIndex.value,
        });
      }
    } catch (messageKey) {
      handleError(messageKey);
    } finally {
      clearSelection();
    }
  }

  /**
   * Plays the selected card as an untargeted one-off
   * @param {number} [targetPNum] the victim, if the card is a Four. Dropped for any other card,
   *   since the server rejects a target player on every one-off but a Four
   */
  function playOneOff(targetPNum) {
    const card = cardToPlay.value;
    if (!card) {
      return;
    }
    const fourTargetPNum = card.rank === 4 ? targetPNum : undefined;
    const request = gameStore.resolvingSeven
      ? gameStore.requestPlayOneOffSeven({
        cardId: card.id,
        index: deckIndex.value,
        targetPNum: fourTargetPNum,
      })
      : gameStore.requestPlayOneOff(card.id, fourTargetPNum);
    return request.then(clearSelection).catch(handleError);
  }

  // An opponent's strip was clicked while a Four picks its victim: play the Four at them
  function targetPlayer(pNum) {
    if (!validTargetPNums.value.includes(pNum)) {
      return;
    }
    return playOneOff(pNum);
  }

  function scuttle(targetId) {
    const request = gameStore.resolvingSeven
      ? gameStore.requestScuttleSeven({ cardId: cardSelectedFromDeck.value.id, targetId, index: deckIndex.value })
      : gameStore.requestScuttle({ cardId: selectedCard.value.id, targetId });
    return request.then(clearSelection).catch(handleError);
  }

  function playJack(targetId) {
    const request = gameStore.resolvingSeven
      ? gameStore.requestPlayJackSeven({ cardId: cardSelectedFromDeck.value.id, index: deckIndex.value, targetId })
      : gameStore.requestPlayJack({ cardId: selectedCard.value.id, targetId });
    return request.then(clearSelection).catch(handleError);
  }

  function playJoker(targetId) {
    const request = gameStore.resolvingSeven
      ? gameStore.requestPlayJokerSeven({ cardId: cardSelectedFromDeck.value.id, index: deckIndex.value, targetId })
      : gameStore.requestPlayJoker({ cardId: selectedCard.value.id, targetId });
    return request.then(clearSelection).catch(handleError);
  }

  function playTargetedOneOff(targetId) {
    if (targetId === undefined || targetId === null) {
      handleError('lobby.error.fallback');
      return;
    }
    const request = gameStore.resolvingSeven
      ? gameStore.requestPlayTargetedOneOffSeven({
        cardId: cardSelectedFromDeck.value.id,
        targetId,
        index: deckIndex.value,
      })
      : gameStore.requestPlayTargetedOneOff({ cardId: selectedCard.value.id, targetId });
    return request.then(clearSelection).catch(handleError);
  }

  /**
   * A point card on an opponent's board was clicked: scuttle it, jack it, or Nine it, depending on
   * the selected card and the move being targeted
   */
  function targetPointCard(targetId) {
    const card = cardToPlay.value;
    // While a Four picks its victim a click anywhere on a strip picks that player, not the card
    if (!card || targetingPlayer.value) {
      return;
    }
    switch (card.rank) {
      case 1:
      case 2:
      case 3:
      case 4:
      case 5:
      case 6:
      case 7:
      case 8:
      case 10:
        return scuttle(targetId);
      case 11:
        return playJack(targetId);
      case 9:
        return targetingMoveName.value === 'targetedOneOff' ? playTargetedOneOff(targetId) : scuttle(targetId);
      default:
        return;
    }
  }

  // A stealer anywhere in a stack, on points or a Royal, stands for the stack, whose top stealer is
  // what a one-off or a joker hits. A Royal base stands for itself
  function faceCardTargetId(cardId) {
    for (const opponent of gameStore.opponents) {
      if (opponent.faceCards.some((card) => card.id === cardId)) {
        return cardId;
      }
      const stack = [ ...opponent.points, ...opponent.faceCards ].find((card) =>
        card.attachments.some((stealer) => stealer.id === cardId),
      );
      if (stack) {
        return stack.attachments.at(-1).id;
      }
    }
    return null;
  }

  // A Royal or a stealer on an opponent's board was clicked: a Two or Nine hits it; a Joker steals it
  function targetFaceCard(cardId) {
    const card = cardToPlay.value;
    if (!card || targetingPlayer.value) {
      return;
    }
    switch (card.rank) {
      case 2:
      case 9:
        return playTargetedOneOff(faceCardTargetId(cardId));
      case 14:
        return playJoker(faceCardTargetId(cardId));
      default:
        return;
    }
  }

  return {
    // Selection
    selectedCard,
    cardSelectedFromDeck,
    topCardIsSelected,
    secondCardIsSelected,
    targeting,
    targetingMoveName,
    targetingMoveDisplayName,
    clearOverlays,
    clearSelection,
    selectCard,
    selectTopCard,
    selectSecondCard,
    beginTargeting,
    targetingPlayer,
    beginTargetingPlayer,
    // Valid targets
    validTargetIdsOn,
    validTargetIds,
    validTargetPNums,
    // Moves
    handleError,
    drawCard,
    playPoints,
    playFaceCard,
    playOneOff,
    targetPointCard,
    targetFaceCard,
    targetPlayer,
  };
}
