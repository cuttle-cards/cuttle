module.exports = {
  friendlyName: 'Publish Game State',

  description:
    'Creates a socket event per player plus one for spectators, and broadcasts each to its room ' +
    '(p0, p1, ..., spectator)',

  inputs: {
    game: {
      type: 'ref',
      description: 'Game object',
      required: true,
    },
    gameState: {
      type: 'ref',
      description: 'Game state object (unpacked)',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under; resolved from the game when omitted',
    },
    currentMatch: {
      type: 'ref',
      description: 'Match returned by finishGame when the move that produced this game state ended the game',
      required: false,
    },
  },

  fn: async function ({ game, gameState, ruleSet, currentMatch }, exits) {
    try {
      // Create the socket events using the createSocketEvents helper
      const socketEvents = await sails.helpers.gameStates.createSocketEvents(
        game,
        gameState,
        ruleSet,
        currentMatch,
      );

      // Broadcast each player's state to their room, then the spectator state
      const { gameId } = gameState;
      const rooms = gameState.players.map((_, pNum) => {
        const room = `game_${gameId}_p${pNum}`;
        sails.sockets.broadcast(room, 'game', socketEvents[`p${pNum}State`]);
        return room;
      });

      const spectatorRoom = `game_${gameId}_spectator`;
      sails.sockets.broadcast(spectatorRoom, 'game', socketEvents.spectatorState);

      return exits.success({
        ...socketEvents,
        rooms: [ ...rooms, spectatorRoom ],
      });

    } catch (err) {
      return exits.error(new Error(`Error publishing game state: ${err.message}`));
    }
  },
};
