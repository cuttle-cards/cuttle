const gameAPI = sails.hooks['customgamehook'];
const { STANDARD, MAX_PLAYER_COUNT, isValidPlayerCount, canBeRanked, resolveRuleSet } = require('../../../utils/variants');

module.exports = function (req, res) {
  const { gameName, isRanked = false, playerCount = STANDARD.playerCount } = req.body;
  if (!isValidPlayerCount(playerCount)) {
    return res.badRequest({
      message: `playerCount must be a whole number from ${STANDARD.playerCount} to ${MAX_PLAYER_COUNT}`,
    });
  }
  if (isRanked === true && !canBeRanked({ playerCount })) {
    return res.badRequest({ message: 'lobby.error.rankedRequiresTwoPlayers' });
  }
  if (req.body.gameName) {
    gameAPI
      .createGame(gameName, isRanked, playerCount)
      .then(function (game) {
        sails.sockets.broadcast('GameList', 'gameCreated', {
          id: game.id,
          name: game.name,
          status: game.status,
          isRanked: game.isRanked,
          players: [],
          ruleSet: resolveRuleSet(game),
        });
        return res.ok({ gameId: game.id });
      })
      .catch(function (reason) {
        res.badRequest(reason);
      });
  }
};
