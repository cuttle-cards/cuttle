const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn, opponentsOf } = require('../../../../../utils/variants');
const { stealTargetsOf, targetBlockedReason } = require('../../../../../utils/game-utils');

module.exports = {
  friendlyName: 'Validate request to seven-discard',

  description: 'Verifies whether a request to discard a jack or joker via a seven is legal (because neither revealed card can be played), throwing an explanatory error if not.',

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

      // Neither revealed card may be legally playable. Every other card can at least be played for
      // points or as a face card, so only stealers (jacks and jokers) can be unplayable
      if (topTwoCards.some((card) => ![ 11, 14 ].includes(card.rank))) {
        throw new BadRequestError('game.snackbar.oneOffs.seven.mustBeDoubleJacks');
      }

      // A stealer is unplayable when no opponent's field holds a card it may target, due to Queens
      // or a lack of targets
      const stealerIsPlayable = (stealer) =>
        opponentsOf(currentState, playedBy).some((pNum) => {
          const opponent = currentState.players[pNum];
          return stealTargetsOf(opponent, stealer).some((target) => !targetBlockedReason(opponent, target));
        });
      if (topTwoCards.some(stealerIsPlayable)) {
        throw new BadRequestError('game.snackbar.oneOffs.seven.jacksMustBeUnplayable');
      }

      return exits.success();
    } catch (err) {
      return exits.error(err);
    }
  },
};
