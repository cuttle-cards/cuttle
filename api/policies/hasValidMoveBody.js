const MoveType = require('../../utils/MoveType.json');
const DeckIds = require('../../utils/DeckIds.json');
const JokerIds = require('../../utils/JokerIds.json');

// Every id a card can have in any variant. Whether this game's deck holds the card is the move's
// validate helper's to check, since it holds the game's state
const CardIds = [ ...DeckIds, ...JokerIds ];

/**
 * hasValidMoveBody
 *
 * @module      :: Policy
 * @description :: Only allows requests that contain parameters determined by moveType
 * @docs        :: http://sailsjs.org/#!/documentation/concepts/Policies
 *
 */
module.exports = function (req, res, next) {
  const { moveType, cardId, targetId } = req.body;

  switch (moveType) {
    // These moves require no extra data
    case MoveType.PASS:
    case MoveType.DRAW:
    case MoveType.RESOLVE:
    case MoveType.DECLINE_COUNTER:
    case MoveType.RESOLVE_FIVE:
    case MoveType.CONCEDE:
    case MoveType.STALEMATE_REQUEST:
    case MoveType.STALEMATE_REJECT:
    case MoveType.STALEMATE_ACCEPT:
      return next();

    // These require a `cardId`
    case MoveType.POINTS:
    case MoveType.FACE_CARD:
    case MoveType.SEVEN_POINTS:
    case MoveType.SEVEN_FACE_CARD:
    case MoveType.COUNTER:
    case MoveType.RESOLVE_THREE:
    case MoveType.SEVEN_DISCARD:
      {
        if (!cardId) {
          return res.badRequest({ message: 'Must specify a card' });
        }

        if (!CardIds.includes(cardId)) {
          return res.badRequest({ message: `${cardId} is not a valid cardId` });
        }
      }
      return next();


    // Requires a non-empty `discardedCards` array of valid card IDs
    case MoveType.DISCARD_TO_HAND_LIMIT:
      {
        const { discardedCards } = req.body;
        if (!Array.isArray(discardedCards) || discardedCards.length === 0) {
          return res.badRequest({ message: 'Must specify cards to discard' });
        }
        const invalidId = discardedCards.find((id) => !CardIds.includes(id));
        if (invalidId) {
          return res.badRequest({ message: `${invalidId} is not a valid cardId` });
        }
      }
      return next();

    // Require an array of exactly two/three valid card IDs
    case MoveType.REVEAL_FOUR:
    case MoveType.DISCARD_FOUR:
      {
        const isReveal = moveType === MoveType.REVEAL_FOUR;
        const cardIds = isReveal ? req.body.fourRevealedCards : req.body.discardedCards;
        const requiredCount = isReveal ? 3 : 2;
        if (!Array.isArray(cardIds) || cardIds.length !== requiredCount) {
          return res.badRequest({ message: `Must specify ${requiredCount} cards` });
        }
        const invalidId = cardIds.find((id) => !CardIds.includes(id));
        if (invalidId) {
          return res.badRequest({ message: `${invalidId} is not a valid cardId` });
        }
      }
      return next();

    // These require `cardId` and `targetId`
    case MoveType.JACK:
    case MoveType.SCUTTLE:
    case MoveType.SEVEN_SCUTTLE:
    case MoveType.SEVEN_JACK:
    case MoveType.JOKER:
    case MoveType.SEVEN_JOKER:
      {
        if (!cardId || !targetId) {
          return res.badRequest({ message: 'Must specify a card' });
        }

        const invalidCardId = [ cardId, targetId ].find((id) => !CardIds.includes(id));

        if (invalidCardId) {
          return res.badRequest({ message: `${invalidCardId} is not a valid cardId` });
        }
      }
      return next();

    // Requires `cardId`; additionally requires `targetId` if cardId specifies a 2 or 9, and an integer
    // `targetPNum` if it specifies a 4. The target card says which board it is on and where, so no
    // `targetType` is needed. The move's validate helper checks that a 4's `targetPNum` names an opponent
    case MoveType.ONE_OFF:
    case MoveType.SEVEN_ONE_OFF:
      {
        if (!cardId) {
          return res.badRequest({ message: 'Must specify a card' });
        }

        if (!CardIds.includes(cardId)) {
          return res.badRequest({ message: `${cardId} is not a valid cardId` });
        }

        const [ rankAsStr ] = cardId;
        const isTwoOrNine = [ '2', '9' ].includes(rankAsStr);
        const missingTarget = !targetId || !CardIds.includes(targetId);
        if (isTwoOrNine && missingTarget) {
          return res.badRequest({ message: 'You cannot play that one-off without a target' });
        }

        if (rankAsStr === '4' && !Number.isInteger(req.body.targetPNum)) {
          return res.badRequest({ message: 'You must choose which opponent your four targets' });
        }
      }

      return next();

    default:
      return res.badRequest({ message: `Invalid moveType of ${req.body.moveType}` });
  }
};
