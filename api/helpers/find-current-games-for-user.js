const GameStatus = require('../../utils/GameStatus.json');
const { MAX_PLAYER_COUNT, seatsOf, seatOf, resolveRuleSet } = require('../../utils/variants');

// Every seat any game may have, so a three-player game's p2 finds their game too
const ALL_SEATS = seatsOf({ playerCount: MAX_PLAYER_COUNT });

module.exports = {
  friendlyName: 'Find Current Games For User',

  description: 'Finds the in-progress games the specified user is playing in',

  extendedDescription: `
    Powers the "My Current Games" section of the home page. Without it a player who closes the tab
    on a game has no way back in: open games, spectatable games and game history all exclude
    in-progress games belonging to the requesting user.
  `,

  inputs: {
    userId: {
      type: 'number',
      description: 'The database id of the user whose games are being requested',
      example: 44,
      required: true,
    },
  },

  fn: async ({ userId }, exits) => {
    try {
      const [ games, currentWeek ] = await Promise.all([
        Game.find({
          status: GameStatus.STARTED,
          or: ALL_SEATS.map((pNum) => ({ [`p${pNum}`]: userId })),
        })
          .sort('updatedAt DESC')
          .populate('p0')
          .populate('p1')
          .populate('p2'),
        sails.helpers.getCurrentSeasonWeek(),
      ]);

      const currentGames = games.map((game) => {
        // Every opponent in seat order, rather than whichever seat isn't the user's
        const userPNum = seatOf(game, userId);
        const opponents = seatsOf(game)
          .filter((pNum) => pNum !== userPNum && game[`p${pNum}`])
          .map((pNum) => ({ id: game[`p${pNum}`].id, username: game[`p${pNum}`].username }));

        /**
         * The seats hold populated User records; `opponents` carries the only user data the client
         * needs, so every seat column goes, along with the internal lock fields
         */
        // eslint-disable-next-line no-unused-vars
        const { lock, lockedAt, ...publicGame } = game;
        ALL_SEATS.forEach((pNum) => delete publicGame[`p${pNum}`]);
        return {
          ...publicGame,
          opponents,
          ruleSet: resolveRuleSet(game),
          canArchive: sails.helpers.canArchiveGame(game, currentWeek),
        };
      });

      return exits.success(currentGames);
    } catch (err) {
      return exits.error(err);
    }
  },
};
