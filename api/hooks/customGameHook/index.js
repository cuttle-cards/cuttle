const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
dayjs.extend(utc);
const GameStatus = require('../../../utils/GameStatus.json');
const { STANDARD, canBeRanked } = require('../../../utils/variants');

module.exports = function gameHook() {
  //////////////
  // Game API //
  //////////////
  return {
    createGame: function (gameName, isRanked = false, playerCount = STANDARD.playerCount, status = GameStatus.CREATED) {
      return new Promise(function (resolve, reject) {
        if (isRanked === true && !canBeRanked({ playerCount })) {
          return reject({ message: 'lobby.error.rankedRequiresTwoPlayers' });
        }
        Game.create({
          name: gameName,
          isRanked: isRanked === true,
          playerCount,
          status,
        })
          .fetch()
          .then((game) => {
            return resolve(game);
          })
          .catch((err) => {
            let res;
            if (err) {
              res = err;
            } else {
              res = { message: `Unknown error creating game ${gameName}` };
            }
            return reject(res);
          });
      });
    },
  };
};
