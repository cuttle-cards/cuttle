const { MAX_PLAYER_COUNT } = require('../../utils/variants');

module.exports = {
  friendlyName: 'Broadcast game event',

  description: 'Send game event with specified payload to all socket rooms associated with the specified game id',

  extendedDescription: `
    Payload is left as-is. Event is broadcast to every seat room (p0 up to the most players any rule set seats)
    and the spectator room for the game; a seat room nobody has joined receives nothing.
    This is in contrast to sails.helpers.gameStates.publishGameState(), which 
    inputs a GameState and sends customized socket events to each room (hiding asymmetric information)
  `,

  inputs: {
    gameId: {
      type: 'number',
      required: true,
    },
    payload: {
      type: 'ref',
      required: true,
    },
  },

  sync: true,

  fn: ({ gameId, payload }, exits) => {
    try {
      for (let pNum = 0; pNum < MAX_PLAYER_COUNT; pNum++) {
        sails.sockets.broadcast(`game_${gameId}_p${pNum}`, 'game', payload);
      }
      sails.sockets.broadcast(`game_${gameId}_spectator`, 'game', payload);
    } catch (err) {
      return exits.error(err);
    }
    return exits.success(true);
  },
};
