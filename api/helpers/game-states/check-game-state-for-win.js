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

    const playerConceded = gameState.moveType === MoveType.CONCEDE;
    const p0Wins = checkWin(0) || (playerConceded && gameState.playedBy === 1);
    const p1Wins = checkWin(1) || (playerConceded && gameState.playedBy === 0);
    // Three passes in every variant so far, for different reasons: two-player's rule is three
    // consecutive passes, and cutthroat's is one full round of three. Don't rewrite this as
    // numPasses >= playerCount, which would end two-player games after two passes. Move it onto the
    // rule set only when a variant actually differs (see countPasses)
    const stalemate = numPasses >= 3 || gameState.moveType === MoveType.STALEMATE_ACCEPT;

    if (p0Wins || p1Wins || stalemate) {
      res.gameOver = true;

      if (p0Wins) {
        res.winner = 0;
      } else if (p1Wins) {
        res.winner = 1;
      }
    }

    return exits.success(res);
  },
};
