const { defaultOpponentPNum } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Resolve Six One-Off',

  description: 'Returns new GameState resulting from resolving an six, which Scrap all Royals and Glasses Eights on the field.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the six scraps all royals and glasses eights',
      required: true,
    },
  },
  sync: true, // synchronous helper
  fn: ({ currentState }, exits) => {
    const result = _.cloneDeep(currentState);

    const scrapRoyalsAndSwapStolenPoints = (player, opponent) => {
      // Scrap the face cards
      result.scrap.push(...player.faceCards);
      player.faceCards = [];

      // Scrap jacks and return stolen point cards to original owner
      player.points = player.points.filter((point) => {
        const jackCount = point.attachments.length;
        result.scrap.push(...point.attachments);  // Scrap all jacks
        point.attachments = []; // Remove all attachments
        if (jackCount % 2 === 1) {
          opponent.points.push(point);  // Move point card to opponent if odd number of jacks
          return false;
        }
        return true;
      });
    };
    
    // Parity only names the right owner at two players; 1b (#1496) returns each card to its stored owner
    result.players.forEach((player, pNum) => {
      scrapRoyalsAndSwapStolenPoints(player, result.players[defaultOpponentPNum(result, pNum)]);
    });

    return exits.success(result);
  },
};
