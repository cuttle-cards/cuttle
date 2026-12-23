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

    const points = result.players.flatMap((player) => player.points);

    // Scrap the face cards with any stealers on them, and clear the points to be refilled by owner
    result.players.forEach((player) => {
      result.scrap.push(...player.faceCards.flatMap((card) => [ { ...card, attachments: [] }, ...card.attachments ]));
      player.faceCards = [];
      player.points = [];
    });

    // Scrap stealers and return each point card to its original owner
    points.forEach((point) => {
      result.scrap.push(...point.attachments);
      point.attachments = [];
      result.players[point.owner].points.push(point);
    });

    return exits.success(result);
  },
};
