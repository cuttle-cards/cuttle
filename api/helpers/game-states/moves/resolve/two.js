const TargetType = require('../../../../../utils/TargetType.json');
const { controllerOf, findStack } = require('../../../../../utils/game-utils');
module.exports = {
  friendlyName: 'Resolve Two One-Off',

  description: 'Returns new GameState resulting from resolving a two, which scraps target royal and glasses eight on the field, and counter one-off cards.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the two resolves',
      required: true,
    },
  },

  sync: true, // synchronous helper
  fn: ({ currentState }, exits) => {
    let result = _.cloneDeep(currentState);
    result.targetCard = result.oneOffTarget;

    const opponent = result.players[result.oneOffTargetPNum];

    // Checks if target card is a stealer (jack or joker) or a face card
    if ([ TargetType.jack, TargetType.joker ].includes(result.oneOffTargetType)) {
      const stack = findStack(opponent, result.targetCard.id);

      if (stack) {
        const { column, index, base } = stack;
        // Remove the stack from the opponent's field
        opponent[column].splice(index, 1);

        // Both one-off validators reject any stealer that isn't the top of its stack,
        // so the targeted stealer is the last attachment
        base.attachments.pop();

        // Return the base to the next stealer down, or to its owner
        result.players[controllerOf(base)][column].push(base);
      }
      // add target card in scrap
      result.scrap.push(result.targetCard);
    } else {
      // Scrap the face card along with any stealers on it
      const targetIndex = opponent.faceCards.findIndex(({ id }) => id === result.targetCard.id);
      // Sanity check: targets can't disappear mid-resolution, but no-op rather than splice(-1)
      if (targetIndex >= 0) {
        const [ targetCard ] = opponent.faceCards.splice(targetIndex, 1);
        result.scrap.push({ ...targetCard, attachments: [] }, ...targetCard.attachments);
      }
    }

    return exits.success(result);
  },
};
