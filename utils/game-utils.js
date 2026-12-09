const getCardName = (card) => {
  if (card.rank === 14) {
    return card.suit === 4 ? 'Red Joker' : 'Black Joker';
  }
  const str_rank =
    {
      1: 'A',
      11: 'J',
      12: 'Q',
      13: 'K',
    }[card.rank] ?? card.rank;
  const str_suit = [ '♣️', '♦️', '♥️', '♠️' ][card.suit];
  return str_rank + str_suit;
};

/**
 * The player who controls a card on the field: the owner of its top stealer, or its own owner
 * when it has none. Control is derived rather than stored, so it can't drift from the stack
 *
 * @param { Card } base - a point card or Royal on the field
 * @returns { Number } pNum of the controller
 */
const controllerOf = (base) => base.attachments.at(-1)?.owner ?? base.owner;

/**
 * The stack a stealer (jack or joker) is attached to, on a player's points or face cards. Bases
 * never nest, so the stealer's base is the card holding it
 *
 * @param { Player } player - the player whose field to search
 * @param { String } stealerId - id of the stealer
 * @returns {{ column: 'points' | 'faceCards', index: Number, base: Card } | null} the column and
 * index holding the stealer's base, and the base itself; or null if no stack on the field holds it
 */
const findStack = (player, stealerId) => {
  for (const column of [ 'points', 'faceCards' ]) {
    const index = player[column].findIndex(({ attachments }) => attachments.some(({ id }) => id === stealerId));
    if (index >= 0) {
      return { column, index, base: player[column][index] };
    }
  }
  return null;
};

/**
 * Why a card on a player's field can't be targeted, or null if it can. Only the top stealer of a
 * stack may be targeted -- a deliberate rule, not a limit of how stacks are stored -- and Queens
 * protect their controller's field: with one, only she may be targeted; with more, nothing on it may
 *
 * @param { Player } player - the player whose field holds the card
 * @param { Card } card - the targeted card: a base on the field, or a stealer in a stack
 * @returns { String | null } translation key of the reason the card can't be targeted
 */
const targetBlockedReason = (player, card) => {
  const stack = findStack(player, card.id);
  if (stack && stack.base.attachments.at(-1).id !== card.id) {
    return 'game.snackbar.oneOffs.onlyTopJack';
  }

  const queenCount = player.faceCards.filter(({ rank }) => rank === 12).length;
  if (queenCount === 0 || (queenCount === 1 && card.rank === 12)) {
    return null;
  }
  return queenCount === 1 ? 'game.snackbar.global.blockedByQueen' : 'game.snackbar.global.blockedByMultipleQueens';
};

/**
 * The cards on a player's field that a stealer could be played on, before Queens are considered.
 * A jack steals a point card; a joker steals a Royal, which is a Royal base (a face card) or the top
 * stealer of any stack
 *
 * @param { Player } player - the player whose field to search
 * @param { Card } stealer - a jack or a joker
 * @returns { Card[] } the cards the stealer could target
 */
const stealTargetsOf = (player, stealer) => {
  if (stealer.rank === 11) {
    return player.points;
  }
  const topStealers = [ ...player.points, ...player.faceCards ]
    .filter(({ attachments }) => attachments.length)
    .map(({ attachments }) => attachments.at(-1));
  return [ ...player.faceCards, ...topStealers ];
};

module.exports = {
  getCardName,
  controllerOf,
  findStack,
  targetBlockedReason,
  stealTargetsOf,
};
