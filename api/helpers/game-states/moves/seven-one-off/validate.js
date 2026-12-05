const GamePhase = require('../../../../../utils/GamePhase.json');
const BadRequestError = require('../../../../errors/badRequestError');
const { whoseTurn, targetsPlayer } = require('../../../../../utils/variants');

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
     * @param { Number } [ requestedMove.targetPNum ] - OPTIONAL opponent targeted by 2's, 4's and 9's.
     * Defaults to the sole opponent (see resolveTargetPNum)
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

      if (!targetsPlayer(playedCard) && requestedMove.targetPNum != null) {
        throw new BadRequestError('That one-off doesn\'t target a player');
      }

      switch (playedCard.rank) {
        // Ace and Six are always allowed
        case 1:
        case 6:
          return exits.success();

        // 2 and 9 require legal target
        case 2:
        case 9: {
          const opponent =
            currentState.players[sails.helpers.gameStates.resolveTargetPNum(currentState, requestedMove, playedBy)];
          const targetCard = sails.helpers.gameStates.findTargetCard(
            requestedMove.targetId,
            requestedMove.targetType,
            opponent,
          );
          // Must have target
          if (!targetCard) {
            throw new BadRequestError(`Can't find the ${requestedMove.targetId} on opponent's board`);
          }

          if (playedCard.rank === 2 && ![ 'faceCard', 'jack' ].includes(requestedMove.targetType)) {
            throw new BadRequestError('Twos can only target royals or glasses');
          }

          // Only the top attachment can be targeted
          if (
            requestedMove.targetType === 'jack' &&
            !sails.helpers.gameStates.isTopJack(requestedMove.targetId, opponent)
          ) {
            throw new BadRequestError('game.snackbar.oneOffs.onlyTopJack');
          }

          const queenCount = opponent.faceCards.filter((faceCard) => faceCard.rank === 12).length;

          // Legal if not blocked by opponent's queen(s)
          switch (queenCount) {
            // No queens => always allowed
            case 0:
              return exits.success();

            // One queen => can only target the queen
            case 1: {
              if (targetCard.rank !== 12) {
                throw new BadRequestError('game.snackbar.global.blockedByQueen');
              }
              return exits.success();
            }

            // 2+ queens => Can't target at all
            default:
              throw new BadRequestError('game.snackbar.global.blockedByMultipleQueens');
          }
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
          sails.helpers.gameStates.resolveTargetPNum(currentState, requestedMove, playedBy);
          return exits.success();

        // Five and sevens require cards in deck
        case 5:
          if (!currentState.deck.length) {
            throw new BadRequestError('game.snackbar.oneOffs.emptyDeck');
          }
          return exits.success();

        // Seven requires cards in deck
        case 7:
          if (!currentState.deck.length) {
            throw new BadRequestError('game.snackbar.oneOffs.sevenWithEmptyDeck');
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
