const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn, opponentsOf } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to seven-discard',

  description: 'Verifies whether a request to discard a jack via a seven is legal (because no cards can be played), throwing an explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play jack from the top of the deck
     * @param { String } requestedMove.cardId - The jack from the top of the deck
     * @param { MoveType.SEVEN_DISCARD } requestedMove.moveType - Specifies that this a sevenDiscard
     */
    requestedMove: {
      type: 'ref',
      description: 'Object describing the request to discard jack via a seven',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting the move',
      required: true,
    },
    priorStates: {
      type: 'ref',
      description: 'List of packed gameStateRows for this game\'s prior states',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },

  sync: true,

  fn: ({ requestedMove, currentState, playedBy }, exits) => {
    try {
      // Get the top two cards from the deck
      const topTwoCards = currentState.deck.slice(0, 2);
      const playedCard = topTwoCards.find(({ id }) => id === requestedMove.cardId);

      // Check if it's the player's turn
      if (whoseTurn(currentState) !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      // Check if the game phase is RESOLVING_SEVEN
      if (currentState.phase !== GamePhase.RESOLVING_SEVEN) {
        throw new BadRequestError('game.snackbar.seven.wrongPhase');
      }

      // Check if the playedCard is one of the top two cards
      if (!playedCard) {
        throw new BadRequestError('game.snackbar.seven.pickAndPlay');
      }

      // Top 2 cards must both be jacks
      if (topTwoCards.some((card) => card.rank !== 11)) {
        throw new BadRequestError('game.snackbar.jack.mustBeDoubleJacks');
      }

      // Jacks must be unplayable against every opponent, due to a queen or a lack of points. With
      // jokers, 3d (#1507) widens this to "neither revealed card can legally be played"
      const jacksArePlayable = opponentsOf(currentState, playedBy).some((pNum) => {
        const opponent = currentState.players[pNum];
        return !opponent.faceCards.some(({ rank }) => rank === 12) && opponent.points.length > 0;
      });
      if (jacksArePlayable) {
        throw new BadRequestError('game.snackbar.jack.jacksMustBeUnplayable');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
