const TargetType = require('../../../utils/TargetType.json');
const BadRequestError = require('../../errors/badRequestError');
const { targetBlockedReason } = require('../../../utils/game-utils');

module.exports = {
  friendlyName: 'Validate joker target',

  description:
    'Throws unless a joker may be played on the requested card. Used by moves that play a joker, from the hand or from a seven.',

  extendedDescription:
    'A joker steals a Royal: a Royal base among an opponent\'s face cards, or the top stealer (jack or joker) of any stack on an opponent\'s field. An unstolen point card is not a Royal and carries nothing Royal, so it cannot be jokered. Queens protect their controller\'s field as they do against Twos and Nines.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The current GameState',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player playing the joker',
      required: true,
    },
    targetId: {
      type: 'ref',
      description: 'String ID of the targeted card',
      required: false,
      example: 'KH', // King of Hearts
    },
  },
  sync: true,
  fn: ({ currentState, playedBy, targetId }, exits) => {
    try {
      const target = sails.helpers.gameStates.locateTarget(currentState, playedBy, targetId);

      // target must be a Royal on an opponent's field
      if (!target || target.targetType === TargetType.point) {
        throw new BadRequestError('game.snackbar.joker.stealOnlyRoyals');
      }

      // Only the top stealer of a stack, and nothing past the opponent's queens
      const blockedReason = targetBlockedReason(target.opponent, target.card);
      if (blockedReason) {
        throw new BadRequestError(blockedReason);
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
