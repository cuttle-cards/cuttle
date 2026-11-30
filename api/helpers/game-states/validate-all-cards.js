const DeckIds = require('../../../utils/DeckIds.json');

module.exports = {
  friendlyName: 'Validate All Cards',

  description:
    'Validate that all the cards are accounted for and there are no duplicates, and that only point cards can have attachments',

  inputs: {
    gameState: {
      type: 'ref',
      description: 'Current GameState',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameState }, exits) => {
    const { players, deck, scrap, twos, oneOff } = gameState;

    // put Cards and Attachments into a one dimensional array
    const flattenCards = (cards) => {
      return cards.flatMap((card) => [ { ...card, attachments: [] }, ...(card.attachments || []) ]);
    };

    const allCards = new Set([
      ...players.flatMap(({ hand, points, faceCards }) => [ ...hand, ...flattenCards(points), ...faceCards ]),
      ...deck,
      ...scrap,
      ...twos,
      ...(oneOff ? [ oneOff ]: []),
    ]);

    const cardIds = new Set();
    const deckIds = new Set(DeckIds);

    allCards.forEach((card) => {
      if (card.attachments.length) {
        throw new Error(`${card.id} is not a point card, and cannot have attachments`);
      }

      if (cardIds.has(card.id)) {
        throw new Error(`Duplicate Card ${card.id}`);
      }

      if (!deckIds.has(card.id)) {
        throw new Error(`Invalid Card id ${card.id}`);
      }

      cardIds.add(card.id);
    });

    if (cardIds.size !== deckIds.size) {
      throw new Error(`Missing Cards ${[ ...deckIds.difference(cardIds) ].join(',')}`);
    }

    return exits.success();
  },
};
