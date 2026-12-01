const GamePhase = require('../../../../../utils/GamePhase.json');

module.exports = {
  friendlyName: 'Resolve Four One-Off',

  description:
    'Returns new GameState resulting from resolving a four: the player resolving it reveals three cards from ' +
    'their hand, of which the four\'s player chooses two for them to discard. Skips whichever of those steps ' +
    'offers no choice: a hand of three is revealed whole, and a hand of two or fewer is discarded outright.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'The latest GameState before the four resolves',
      required: true,
    },
  },

  sync: true, // synchronous helper
  fn: ({ currentState }, exits) => {
    const result = _.cloneDeep(currentState);

    const victim = result.players[result.oneOffTargetPNum];

    // standard case: victim must reveal three cards
    if (victim.hand.length > 3) {
      result.phase = GamePhase.RESOLVING_FOUR_REVEAL;
      return exits.success(result);
    }

    // at exactly three cards, reveal them all and skip to discard phase
    if (victim.hand.length === 3) {
      result.phase = GamePhase.RESOLVING_FOUR_DISCARD;
      result.fourRevealedCards = [ ...victim.hand ];
      return exits.success(result);
    }

    // Two or fewer cards leaves nothing to choose, so they are all discarded
    const discardedCards = victim.hand.splice(0);
    result.scrap.push(...discardedCards);
    result.discardedCards = discardedCards;

    return exits.success(result);
  },
};
