const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const GameStatus = require('../../utils/GameStatus.json');
const { RECENT_ACTIVITY_MINUTES } = require('../../utils/gameActivity.json');
const { resolveRuleSet } = require('../../utils/variants');

module.exports = {
  friendlyName: 'Find Spectatable Games',

  description: 'Finds all the games that are available to spectate',

  fn: async (_, exits) => {
    const recentUpdateThreshhold = dayjs.utc().subtract(RECENT_ACTIVITY_MINUTES, 'minute')
      .toDate();
    try {
      const games = await Game.find({
        status: GameStatus.STARTED,
        updatedAt: { '>=': recentUpdateThreshhold },
      });
      // The rule set lets the list mark a three-player game as such
      return exits.success(games.map((game) => ({ ...game, ruleSet: resolveRuleSet(game) })));
    } catch (err) {
      return exits.error(err);
    }
  },
};
