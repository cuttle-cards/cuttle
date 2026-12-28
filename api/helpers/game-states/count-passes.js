const MoveType = require('../../../utils/MoveType.json');

module.exports = {
  friendlyName: 'Count Passes',

  description:
    'Counts the (up to three) consecutive passes ending at the given game state, skipping over stalemate requests and rejections. Three passes in a row end the game in a stalemate',

  inputs: {
    gameStates: {
      type: 'ref',
      description: 'The game\'s gameStateRows, oldest first, including the given game state',
      required: true,
    },
    gameState: {
      type: 'ref',
      description: 'Game state to count up to (matched by id)',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameStates, gameState }, exits) => {
    let numPasses = 0;
    const currentIndex = gameStates.findIndex((gs) => gs.id === gameState.id);

    // Three passes in every variant so far: two-player's stalemate is three consecutive passes, and
    // cutthroat's is one full round of three. Don't size it by playerCount, which would shrink the
    // two-player count to two (see checkGameStateForWin)
    for (let i = currentIndex; i >= 0 && numPasses < 3; i--) {
      const { moveType } = gameStates[i];
      // Requesting and rejecting a stalemate doesn't use a turn, so it doesn't interrupt the passes
      if (moveType === MoveType.STALEMATE_REQUEST || moveType === MoveType.STALEMATE_REJECT) {
        continue;
      }
      if (moveType !== MoveType.PASS) {
        break;
      }
      numPasses++;
    }

    return exits.success(numPasses);
  },
};
