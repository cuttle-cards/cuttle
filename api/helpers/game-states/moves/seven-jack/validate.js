const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to seven-jack',

  description: 'Verifies whether a request to play a jack via a seven is legal, throwing an explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      description: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play jack from the top of the deck
     * @param { String } requestedMove.cardId - The jack from the top of the deck
     * @param { String } requestedMove.targetId - Opponent's point card being stolen with the jack
     * @param { Number } [ requestedMove.targetPNum ] - Opponent whose points hold the target. Defaults
     * to the sole opponent (see resolveTargetPNum)
     * @param { MoveType.SEVEN_JACK } requestedMove.moveType - Specifies that this a sevenJack
     */
    requestedMove: {
      type: 'ref',
      description: 'Object describing the request to play jack via a seven',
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
      const opponent =
        currentState.players[sails.helpers.gameStates.resolveTargetPNum(currentState, requestedMove, playedBy)];

      // Get the top two cards from the deck
      const topTwoCards = currentState.deck.slice(0, 2);
      const targetCard = opponent.points.find(({ id }) => id === requestedMove.targetId);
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

      // playedCard must be a jack
      if (playedCard.rank !== 11) {
        throw new BadRequestError('game.snackbar.jack.stealOnlyPointCards');
      }

      // targetCard must be in opponent's points
      if (!targetCard) {
        throw new BadRequestError('game.snackbar.jack.stealOnlyPointCards');
      }

      // Can't jack if opponent has queen
      const queenCount = opponent.faceCards.filter(({ rank }) => rank === 12).length;
      if (queenCount > 0) {
        throw new BadRequestError('game.snackbar.jack.noJackWithQueen');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
