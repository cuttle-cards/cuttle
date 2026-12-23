const { counterPriority } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Is your chance to counter',

  description:
    'Verifies whether it is the requesting player\'s opportunity to counter. Returns `true` if so and `false` otherwise',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move',
      required: true,
    },
  },
  sync: true,
  fn: ({ currentState, playedBy }, exits) => {
    // Priority passes clockwise from whoever played the top of the stack (see counterPriority)
    return exits.success(counterPriority(currentState).pNum === playedBy);
  },
};
