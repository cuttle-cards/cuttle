const MoveType = require('../../../utils/MoveType.json');
const { pointsToWin } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Check Game State for win',

  description:
    'Determines if the game has a winner, without side effects. Recording the end of a game is left to the endpoints that make moves (see finishGame)',

  inputs: {
    gameState: {
      type: 'ref',
      description: 'GameState object',
      required: true,
    },
    numPasses: {
      type: 'number',
      description: 'Passes Count',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,
  fn: function ({ gameState, numPasses, ruleSet }, exits) {
    const checkWin = (pNum) => {
      const player = gameState.players[pNum];
      const points = player.points?.reduce((sum, { rank }) => sum + rank, 0) ?? 0;
      const kings = player.faceCards?.filter((faceCard) => faceCard.rank === 13).length ?? 0;
      return points >= pointsToWin(ruleSet, kings);
    };

    const res = {
      gameOver: false,
      winner: null,
      conceded: false,
      currentMatch: null,
    };

    // Concede only exists at two players (cutthroat disallows it), where the winner is the other player
    const playerConceded = gameState.moveType === MoveType.CONCEDE;
    const winner = gameState.players.findIndex((_, pNum) =>
      checkWin(pNum) || (playerConceded && gameState.playedBy !== pNum));
    // Three passes in every variant so far, for different reasons: two-player's rule is three
    // consecutive passes, and cutthroat's is one full round of three. Don't rewrite this as
    // numPasses >= playerCount, which would end two-player games after two passes. Move it onto the
    // rule set only when a variant actually differs (see countPasses)
    const stalemate = numPasses >= 3 || gameState.moveType === MoveType.STALEMATE_ACCEPT;

    if (winner !== -1 || stalemate) {
      res.gameOver = true;

      if (winner !== -1) {
        res.winner = winner;
      }
    }

    return exits.success(res);
  },
};
