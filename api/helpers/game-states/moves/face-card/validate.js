const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { ruleSetFor, whoseTurn } = require('../../../../../utils/variants');

module.exports = {
  friendlyName: 'Validate request to play face card',

  description: 'Verifies whether a request to play face card is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play face card
     * @param { String } requestedMove.cardId - Card Played as face card
     * @param { MoveType.FACE_CARD } requestedMove.moveType - Specifies that this a face card move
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
  fn: ({ requestedMove, currentState, playedBy, ruleSet }, exits) => {
    try {
      ruleSetFor(currentState, ruleSet);

      const player = currentState.players[playedBy];

      const playedCard = player.hand.find(({ id }) => id === requestedMove.cardId);

      if (currentState.phase !== GamePhase.MAIN) {
        throw new BadRequestError('game.snackbar.global.notInMainPhase');
      }

      if (!playedCard) {
        throw new BadRequestError('game.snackbar.global.playFromHand');
      }

      if (playedCard.isFrozen) {
        throw new BadRequestError('game.snackbar.global.cardFrozen');
      }

      if (whoseTurn(currentState, ruleSet) !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      if (![ 8, 12, 13 ].includes(playedCard.rank)) {
        throw new BadRequestError('game.snackbar.faceCard.withoutTarget');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
