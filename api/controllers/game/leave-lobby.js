const GameStatus = require('../../../utils/GameStatus.json');
const { seatOf } =require('../../../utils/variants');

module.exports = async function (req, res) {
  try {
    const { gameId } = req.params;
    const promiseGame = Game.findOne({ id: gameId });
    const promisePlayer = userService.findUser({ userId: req.session.usr });
    const [ game, player ] = await Promise.all([ promiseGame, promisePlayer ]);
  
    if (game.status !== GameStatus.CREATED) {
      return res.badRequest({ message: 'Can\'t quit game once it\'s started' });
    }

    const pNum = seatOf(game, req.session.usr);
    if (pNum === null) {
      return res.forbidden({ message: 'You are not a player in this game!' });
    }
    const gameUpdates = { [`p${pNum}Ready`]: false, [`p${pNum}`]: null };

    Game.unsubscribe(req, [ game.id ]);
  
    const playerUpdates = {
      pNum: null,
    };
    const updatePromises = [
      Game.updateOne({ id: game.id }).set(gameUpdates),
  
      User.updateOne({ id: player.id }).set(playerUpdates),
    ];
  
    await Promise.all(updatePromises);
  
    // Publish update to all users, then respond w/ 200. pNum says which seat emptied, since at three
    // seats the players still in the lobby can't tell who left from the event alone
    sails.sockets.blast('leftGame', { id: game.id, pNum }, req);
    return res.ok();
  } catch (err) {
    res.badRequest(err);
  }
};
