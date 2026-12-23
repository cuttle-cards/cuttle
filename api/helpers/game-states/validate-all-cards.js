module.exports = {
  friendlyName: 'Validate All Cards',

  description:
    'Validate that every card in the rule set\'s deck is accounted for and there are no duplicates, and that only cards on the field carry stealers: jacks on point cards, and jokers on point cards or face cards',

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

    // A stack is a base plus its stealers. Stealers are jacks and jokers, and stacks never nest
    const validateStack = (base, isPoints) => {
      base.attachments.forEach((stealer, index) => {
        if (![ 11, 14 ].includes(stealer.rank)) {
          throw new Error(`${stealer.id} is attached to ${base.id}, but only jacks and jokers can steal`);
        }
        if (stealer.attachments?.length) {
          throw new Error(`${stealer.id} is attached to ${base.id}, and cannot have attachments of its own`);
        }
        if (stealer.rank === 11 && !isPoints) {
          throw new Error(`${stealer.id} is attached to ${base.id}, but jacks can only steal point cards`);
        }
        // A joker steals a Royal: on a point card, that is the stealer beneath it
        if (stealer.rank === 14 && isPoints && index === 0) {
          throw new Error(`${stealer.id} is attached to ${base.id}, but jokers can't steal an unstolen point card`);
        }
      });
    };

    // put Cards and Attachments into a one dimensional array
    const flattenCards = (cards, isPoints) => {
      return cards.flatMap((card) => {
        validateStack(card, isPoints);
        return [ { ...card, attachments: [] }, ...card.attachments ];
      });
    };

    const allCards = new Set([
      ...players.flatMap(({ hand, points, faceCards }) => [
        ...hand,
        ...flattenCards(points, true),
        ...flattenCards(faceCards, false),
      ]),
      ...deck,
      ...scrap,
      ...twos,
      ...(oneOff ? [ oneOff ]: []),
    ]);

    const cardIds = new Set();
    const deckIds = new Set(ruleSet.deckIds);

    allCards.forEach((card) => {
      if (card.attachments.length) {
        throw new Error(`${card.id} is not on the field, and cannot have attachments`);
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
