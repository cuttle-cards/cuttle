module.exports = {
  friendlyName: 'Validate All Cards',

  description:
    'Validate that every card in the rule set\'s deck is accounted for and there are no duplicates, and that only point cards can have attachments',

  inputs: {
    gameState: {
      type: 'ref',
      description: 'Current GameState',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameState, ruleSet }, exits) => {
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
    const deckIds = new Set(ruleSet.deckIds);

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
