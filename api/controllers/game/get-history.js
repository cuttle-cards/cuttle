const GameStatus = require('../../../utils/GameStatus.json');
const { MAX_PLAYER_COUNT, seatsOf, seatOf } = require('../../../utils/variants');

module.exports = async function getHistory(req, res) {
  const userId = req.session.usr;

  const allowedSortColumns = [ 'createdAt', 'winner', 'isRanked' ];
  const sortBy = allowedSortColumns.includes(req.query.sortBy) ? req.query.sortBy : 'createdAt';
  const sortDirection = req.query.sortDirection === 'asc' ? 'ASC' : 'DESC';

  const limit = parseInt(req.query.limit) || 20;
  const skip = parseInt(req.query.skip) || 0;

  // Any seat a game may have, since the query runs before any game's player count is known
  const inAnySeat = seatsOf({ playerCount: MAX_PLAYER_COUNT }).map((pNum) => ({ [`p${pNum}`]: userId }));

  const totalCount = await Game.count({
    status: GameStatus.FINISHED,
    or: inAnySeat,
  });

  const finishedGames = await Game.find({
    status: GameStatus.FINISHED,
    or: inAnySeat,
  })
    .sort(`${sortBy} ${sortDirection}`)
    .limit(limit)
    .skip(skip);

  const playerIdsSet = new Set();
  finishedGames.forEach((game) => {
    seatsOf(game).forEach((pNum) => playerIdsSet.add(game[`p${pNum}`]));
  });
  const playerIds = Array.from(playerIdsSet);

  const players = await User.find({ id: playerIds }).select([ 'id', 'username' ]);
  const playerMap = Object.fromEntries(players.map((u) => [ u.id, u.username ]));

  const composedGames = finishedGames.map((game) => {
    const userPNum = seatOf(game, userId);
    const seats = Object.fromEntries(seatsOf(game).map((pNum) => {
      const id = game[`p${pNum}`];
      return [ `p${pNum}`, { id, username: playerMap[id] || 'Unknown', isOpponent: pNum !== userPNum } ];
    }));

    return {
      id: game.id,
      name: game.name,
      isRanked: game.isRanked,
      createdAt: game.createdAt,
      match: game.match,
      winnerId: game.winner,
      ...seats,
    };
  });

  return res.json({
    finishedGames: composedGames,
    totalCount: totalCount,
    hasMore: skip + finishedGames.length < totalCount,
  });
};
