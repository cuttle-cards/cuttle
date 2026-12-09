const TargetType = require('../../../../../utils/TargetType.json');
const { controllerOf, findStack } = require('../../../../../utils/game-utils');

module.exports = {
  friendlyName: 'Resolve Nine One-Off',

  description: 'Returns new GameState resulting from resolving a nine, which puts the target card on top of the deck',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the nine puts the target card on top of the deck',
      required: true,
    },
  },
  sync: true, // synchronous helper
  fn: ({ currentState }, exits) => {
    const result = _.cloneDeep(currentState);

    const opponent = result.players[result.oneOffTargetPNum];

    // Cards go onto the deck face down, and the deck is drawn from the front
    const topDeck = (card) => result.deck.unshift({ ...card, attachments: [] });

    if ([ TargetType.point, TargetType.faceCard ].includes(result.oneOffTargetType)) {
      const targetIndex = opponent[`${result.oneOffTargetType}s`].findIndex(({ id }) => id === result.oneOffTarget.id);
      // Sanity check: targets can't disappear mid-resolution, but no-op rather than splice(-1)
      if (targetIndex < 0) {
        return exits.success(result);
      }
      const [ targetCard ] = opponent[`${result.oneOffTargetType}s`].splice(targetIndex, 1);

      // scrap all attachments
      result.scrap.push(...targetCard.attachments);

      topDeck(targetCard);

      return exits.success(result);
    }

    // TargetType = jack or joker
    // Find the stack the stealer is attached to
    const stack = findStack(opponent, result.oneOffTarget.id);
    if (!stack) {
      return exits.success(result);
    }
    const { column, index, base } = stack;
    opponent[column].splice(index, 1);

    // Both one-off validators reject any stealer that isn't the top of its stack,
    // so the targeted stealer is the last attachment
    const stealer = base.attachments.pop();

    // Card the stealer was stealing goes back to the next stealer down, or to its owner
    result.players[controllerOf(base)][column].push(base);

    // Put the stealer on top of the deck
    topDeck(stealer);
    return exits.success(result);
  },
};
