const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to seven-joker',

  description: 'Verifies whether a request to play a joker via a seven is legal, throwing an explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play joker from the top of the deck
     * @param { String } requestedMove.cardId - The joker from the top of the deck
     * @param { String } requestedMove.targetId - Royal being stolen with the joker, on any opponent's field
     * @param { MoveType.SEVEN_JOKER } requestedMove.moveType - Specifies that this a sevenJoker
     */
    requestedMove: {
      type: 'ref',
      description: 'Object describing the request to play joker via a seven',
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

      // playedCard must be a joker
      if (playedCard.rank !== 14) {
        throw new BadRequestError('game.snackbar.joker.stealOnlyWithJoker');
      }

      sails.helpers.gameStates.validateJokerTarget(currentState, playedBy, requestedMove.targetId);

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
