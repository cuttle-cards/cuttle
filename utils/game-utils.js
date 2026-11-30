const getCardName = (card) => {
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

module.exports = {
  getCardName,
  controllerOf,
};
