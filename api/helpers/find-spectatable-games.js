const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const GameStatus = require('../../utils/GameStatus.json');
const { RECENT_ACTIVITY_MINUTES } = require('../../utils/gameActivity.json');
const { MAX_PLAYER_COUNT, seatsOf, resolveRuleSet } = require('../../utils/variants');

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
      })
        .populate('p0')
        .populate('p1')
        .populate('p2');

      return exits.success(games.map((game) => {
        const players = seatsOf(game)
          .filter((pNum) => game[`p${pNum}`])
          .map((pNum) => ({ username: game[`p${pNum}`].username, pNum }));
        // The rule set lets the list mark a three-player game as such
        const formattedGame = { ...game, players, ruleSet: resolveRuleSet(game) };
        // players carries the usernames; the populated users must not be sent
        seatsOf({ playerCount: MAX_PLAYER_COUNT }).forEach((pNum) => delete formattedGame[`p${pNum}`]);
        return formattedGame;
      }));
    } catch (err) {
      return exits.error(err);
    }
  },
};
