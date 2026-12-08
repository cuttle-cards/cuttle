const TargetType = require('../../../utils/TargetType.json');
const { opponentsOf } = require('../../../utils/variants');

module.exports = {
  friendlyName: 'Locate target',

  description:
    'Finds the card a move targets on the board of one of the moving player\'s opponents, returning the card, the opponent whose board holds it and their pNum, and where it sits; or null if no opponent\'s board holds it.',

  extendedDescription:
    'Card ids are unique, so the target card alone says which board, and where on it, the move hits: requests name only the card. Only opponents\' boards are searched, so a move can\'t target its own player\'s cards. The opponent and card returned are live references into the state passed in, not copies: an execute helper that changes them must pass the state it is building (its clone), never currentState.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The current GameState',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player making the move',
      required: true,
    },
    targetId: {
      type: 'ref',
      description: 'String ID of the targeted card. Anything else finds nothing',
      required: false,
      example: 'AS', // Ace of Spades
    },
  },
  sync: true,
  /**
   * @returns {{ pNum: number, opponent: Player, card: Card, targetType: 'point' | 'faceCard' | 'jack' } | null}
   */
  fn: ({ currentState, playedBy, targetId }, exits) => {
    if (typeof targetId !== 'string') {
      return exits.success(null);
    }
    for (const pNum of opponentsOf(currentState, playedBy)) {
      const opponent = currentState.players[pNum];
      for (const targetType of Object.values(TargetType)) {
        const card = sails.helpers.gameStates.findTargetCard(targetId, targetType, opponent);
        if (card) {
          return exits.success({ pNum, opponent, card, targetType });
        }
      }
    }
    return exits.success(null);
  },
};
