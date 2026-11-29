const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { ruleSetFor, whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to draw a card',

  description: 'Verifies whether a request to draw a card is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { MoveType.DRAW } requestedMove.moveType - Specifies that this a draw move
     * @param { Object } requestedMove - Object describing the request to draw
     * @param { 1 | 0 } requestedMove.playedBy - Which player is drawing
     */
    requestedMove: {
      type: 'ref',
      description: 'Object containing data needed for current move',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player requesting move',
      required: true,
    },
    priorStates: {
      type: 'ref',
      description: 'List of packed gameStateRows for this game\'s prior states',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under; defaults to the standard two-player rules',
    },
  },
  sync: true,
  fn: ({ currentState, playedBy, ruleSet }, exits) => {
    try {
      ruleSetFor(currentState, ruleSet);


      // Must be MAIN phase of the turn
      if (currentState.phase !== GamePhase.MAIN) {
        throw new BadRequestError('game.snackbar.global.notInMainPhase');
      }

      // Must be your turn
      if (whoseTurn(currentState, ruleSet) !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      // Deck must have cards
      if (!currentState.deck.length) {
        throw new BadRequestError('game.snackbar.draw.deckIsEmpty');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
