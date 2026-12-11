const TargetType = require('../../../utils/TargetType.json');

module.exports = {
  friendlyName: 'Find target card',

  description: 'Finds card specified by its ID on the requested player\'s board. Returns null if not found',

  inputs: {
    targetId: {
      type: 'string',
      description: 'String ID of the card to find',
      required: true,
      example: 'AS', // Ace of Spades
    },
    targetType: {
      type: 'ref', // TargetType enum
      description: 'Whether the target card is a point card, face card, jack or joker',
      default: null,
      required: false,
      example: TargetType.jack,
    },
    /**
     * @param { Player } player - the player whose board should contain the target card
     * @param { Card[] } player.hand - cards in the player's hand
     * @param { Card[] } player.points - the player's point cards -- can contain attachments
     * @param { Card[] } player.faceCards - the player's face cards -- can contain attachments (jokers)
     */
    player: {
      type: 'ref',
      descriptions: 'Player object from the current game state',
      required: true,
    },
  },
  sync: true,
  fn: ({ targetId, targetType, player }, exits) => {
    switch (targetType) {
      case TargetType.point:
        return exits.success(player.points.find((card) => card.id === targetId) ?? null);

      case TargetType.faceCard:
        return exits.success(player.faceCards.find((card) => card.id === targetId) ?? null);

      // Stealers sit on point cards and, for jokers, on face cards too
      case TargetType.jack:
      case TargetType.joker: {
        const rank = targetType === TargetType.jack ? 11 : 14;
        const stealer = [ ...player.points, ...player.faceCards ]
          .flatMap(({ attachments }) => attachments)
          .find((card) => card.id === targetId && card.rank === rank);
        return exits.success(stealer ?? null);
      }

      default:
        return exits.success(null);
    }
  },
};
