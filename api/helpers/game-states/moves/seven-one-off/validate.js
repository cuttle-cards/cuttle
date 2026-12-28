const GamePhase = require('../../../../../utils/GamePhase.json');
const TargetType = require('../../../../../utils/TargetType.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn } = require('../../../../../utils/variants');
const { targetBlockedReason } = require('../../../../../utils/game-utils');

module.exports = {
  friendlyName: 'Validate sevenOneOff',

  description:
    'Verifies whether a request to play a one-off from the top of the deck when resolving a seven is legal, throwing explanatory error if not.',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    /**
     * @param { Object } requestedMove - Object describing the request to play one-off via seven
     * @param { String } requestedMove.cardId - Card Played as one-off
     * @param { MoveType.SEVEN_ONE_OFF } requestedMove.moveType - Specifies that this a sevenOneOff move
     * @param { String } [ requestedMove.targetId ] - Target card of 2's and 9's, on any opponent's board
     * @param { Number } [ requestedMove.targetPNum ] - Opponent whose hand a 4 discards from. Required for 4's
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
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,
  fn: ({ requestedMove, currentState, playedBy }, exits) => {
    try {
      const topTwoCards = currentState.deck.slice(0, 2);
      const playedCard = topTwoCards.find(({ id }) => id === requestedMove.cardId);

      if (whoseTurn(currentState) !== playedBy) {
        throw new BadRequestError('game.snackbar.global.notYourTurn');
      }

      if (currentState.phase !== GamePhase.RESOLVING_SEVEN) {
        throw new BadRequestError('game.snackbar.seven.wrongPhase');
      }

      if (!playedCard) {
        throw new BadRequestError('game.snackbar.seven.pickAndPlay');
      }

      // Twos and nines name a card, whose board says who they target; the rest target nobody
      if (playedCard.rank !== 4 && requestedMove.targetPNum !== undefined) {
        throw new BadRequestError('Only a four names a target player');
      }

      switch (playedCard.rank) {
        // Ace and Six are always allowed
        case 1:
        case 6:
          return exits.success();

        // 2 and 9 require legal target
        case 2:
        case 9: {
          const target = sails.helpers.gameStates.locateTarget(currentState, playedBy, requestedMove.targetId);
          // Must have target
          if (!target) {
            throw new BadRequestError(`Can't find the ${requestedMove.targetId} on an opponent's board`);
          }
          const { card: targetCard, targetType, opponent } = target;

          if (playedCard.rank === 2 && targetType === TargetType.point) {
            throw new BadRequestError('Twos can only target royals or glasses');
          }

          // Only the top stealer of a stack, and nothing past the opponent's queens
          const blockedReason = targetBlockedReason(opponent, targetCard);
          if (blockedReason) {
            throw new BadRequestError(blockedReason);
          }
          return exits.success();
        }

        // Three requires non-three card(s) in scrap
        case 3:
          if (currentState.scrap.every((card) => card.rank === 3)) {
            throw new BadRequestError('game.snackbar.oneOffs.three.scrapIsEmpty');
          }
          return exits.success();

        // Four requires opponent to have cards in hand
        // Fours discard at random, so an empty hand just discards nothing. The arm has to
        // stay: the default below rejects any rank that isn't explicitly allowed here.
        // The victim must still be an opponent
        case 4:
          sails.helpers.gameStates.validateTargetPNum(currentState, requestedMove, playedBy);
          return exits.success();

        // Five and seven require another card in the deck, which still includes the played card here
        case 5:
          if (currentState.deck.length <= 1) {
            throw new BadRequestError('game.snackbar.oneOffs.emptyDeck');
          }
          return exits.success();

        case 7:
          if (currentState.deck.length <= 1) {
            throw new BadRequestError('game.snackbar.oneOffs.seven.oneCardInDeck');
          }
          return exits.success();

        // No other cards can be used for a one-off
        default:
          throw new BadRequestError('You cannot play that card as a one-off');
      }
    } catch (err) {
      return exits.error(err);
    }
  },
};
