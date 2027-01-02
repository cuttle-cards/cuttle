const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const GameStatus = require('../../utils/GameStatus.json');
const { MAX_PLAYER_COUNT, seatsOf, resolveRuleSet } = require('../../utils/variants');

module.exports = {
  friendlyName: 'Find Open Games',

  description: 'Finds all the games that are available for players to join',

  fn: async (_, exits) => {
    const recentUpdateThreshhold = dayjs.utc().subtract(4, 'hour')
      .toDate();
    try {
      let games = await Game.find({
        status: GameStatus.CREATED,
        createdAt: { '>=': recentUpdateThreshhold },
      })
        .populate('p0')
        .populate('p1')
        .populate('p2');

      games = games.map((game) => {
        const seats = seatsOf(game);
        const players = seats
          .filter((pNum) => game[`p${pNum}`])
          .map((pNum) => ({ username: game[`p${pNum}`].username, pNum }));
        const formattedGame = {
          ...game,
          players,
          ruleSet: resolveRuleSet(game),
        };
        // players carries the usernames; the populated users must not be sent. Every seat column
        // goes, including a two-player game's unused p2
        seatsOf({ playerCount: MAX_PLAYER_COUNT }).forEach((pNum) => delete formattedGame[`p${pNum}`]);
        return formattedGame;
      });

      return exits.success(games);
    } catch (err) {
      return exits.error(err);
    }
  },
};
