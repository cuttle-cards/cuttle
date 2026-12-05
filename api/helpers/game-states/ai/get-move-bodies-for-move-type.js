const MoveType = require('../../../../utils/MoveType.json');
const TargetType = require('../../../../utils/TargetType.json');
const { opponentsOf } = require('../../../../utils/variants');

// Every k-sized subset of arr, preserving order
const getCombinations = (arr, k) => {
  if (k === 1) {return arr.map((item) => [ item ]);}
  const result = [];
  for (let i = 0; i <= arr.length - k; i++) {
    for (const rest of getCombinations(arr.slice(i + 1), k - 1)) {
      result.push([ arr[i], ...rest ]);
    }
  }
  return result;
};

module.exports = {
  friendlyName: 'Get move bodies for move type',

  description: 'Returns list of move body objects for specified moveType. Moves may not all be legal',

  inputs: {
    currentState: {
      type: 'ref',
      descriptions: 'Object containing the current game state',
      required: true,
    },
    playedBy: {
      type: 'number',
      description: 'Player number of player about to make move',
      required: true,
    },
    moveType: {
      type: 'string',
      description: 'Type of move made (should be value of MoveType enum)',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,
  fn: ({ currentState, playedBy, moveType, ruleSet }, exits) => {
    const playerHand = currentState.players[playedBy].hand;
    // Targeted moves get one body per opponent, naming it as targetPNum
    const opponents = opponentsOf(currentState, playedBy).map((targetPNum) => ({
      targetPNum,
      ...currentState.players[targetPNum],
    }));
    const { deck, scrap } = currentState;

    // Every body a Two or Nine (cardId) could be played with, against each opponent
    const getTargetedOneOffBodies = (card) =>
      opponents.flatMap(({ targetPNum, faceCards, points }) => [
        ...faceCards.map((faceCard) => ({
          moveType,
          playedBy,
          cardId: card.id,
          targetId: faceCard.id,
          targetType: TargetType.faceCard,
          targetPNum,
        })),
        ...points.flatMap((pointCard) => [
          // Only nines can target the point card itself
          ...(card.rank === 9
            ? [ {
              moveType,
              playedBy,
              cardId: card.id,
              targetId: pointCard.id,
              targetType: TargetType.point,
              targetPNum,
            } ]
            : []),
          ...(pointCard.attachments.length
            ? [ {
              moveType,
              playedBy,
              cardId: card.id,
              targetId: pointCard.attachments.at(-1).id,
              targetType: TargetType.jack,
              targetPNum,
            } ]
            : []),
        ]),
      ]);

    // Every body a one-off (card) could be played with: a Four names each opponent as its victim, and
    // the other untargeted one-offs name nobody
    const getUntargetedOneOffBodies = (card) =>
      card.rank === 4
        ? opponents.map(({ targetPNum }) => ({ moveType, playedBy, cardId: card.id, targetPNum }))
        : [ { moveType, playedBy, cardId: card.id } ];

    // Every body that plays one of cards onto a point card of each opponent, as a scuttle or a jack does
    const getPointTargetBodies = (cards) =>
      cards.flatMap((card) => opponents.flatMap(({ targetPNum, points }) =>
        points.map((targetCard) => ({ moveType, playedBy, cardId: card.id, targetId: targetCard.id, targetPNum }))));

    let res = [];
    switch (moveType) {
      case MoveType.DRAW:
      case MoveType.RESOLVE:
      case MoveType.PASS:
      case MoveType.STALEMATE_REJECT:
        res = [ { moveType, playedBy } ];
        break;

      case MoveType.POINTS:
        res = playerHand
          .filter((card) => card.rank <= 10)
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.FACE_CARD:
        res = playerHand
          .filter((card) => [ 8, 12, 13 ].includes(card.rank))
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.SCUTTLE:
        res = getPointTargetBodies(playerHand.filter((card) => card.rank <= 10));
        break;

      case MoveType.JACK:
        res = getPointTargetBodies(playerHand.filter((card) => card.rank === 11));
        break;

      case MoveType.ONE_OFF:
        res = [
          ...playerHand
            .filter((card) => [ 1, 3, 4, 5, 6, 7 ].includes(card.rank))
            .flatMap(getUntargetedOneOffBodies),
          ...playerHand.filter((card) => [ 2, 9 ].includes(card.rank)).flatMap(getTargetedOneOffBodies),
        ];
        break;

      case MoveType.COUNTER:
        res = playerHand
          .filter((card) => card.rank === 2)
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.RESOLVE_THREE:
        res = scrap.map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;


      case MoveType.RESOLVE_FIVE:
        if (!playerHand.length) {
          res = [ { moveType, playedBy, cardId: null } ];
        } else {
          res = playerHand.map((card) => ({ moveType, playedBy, cardId: card.id }));
        }
        break;

      case MoveType.DISCARD_TO_HAND_LIMIT: {
        const overflowCount = playerHand.length - ruleSet.handLimit;
        if (overflowCount <= 0) {break;}
        // Enumerates every set of cards the player could discard: C(hand, overflow) move bodies.
        res = getCombinations(playerHand, overflowCount).map((combo) => ({
          moveType,
          playedBy,
          discardedCards: combo.map((card) => card.id),
        }));
        break;
      }

      // Every set of three cards the four's victim could reveal: at most C(8,3)=56 move bodies
      case MoveType.REVEAL_FOUR:
        if (playerHand.length < 3) {break;}
        res = getCombinations(playerHand, 3).map((combo) => ({
          moveType,
          playedBy,
          fourRevealedCards: combo.map((card) => card.id),
        }));
        break;

      // Every pair of revealed cards the four's player could choose to discard
      case MoveType.DISCARD_FOUR: {
        const fourRevealedCards = currentState.fourRevealedCards ?? [];
        if (fourRevealedCards.length < 2) {break;}
        res = getCombinations(fourRevealedCards, 2).map((combo) => ({
          moveType,
          playedBy,
          discardedCards: combo.map((card) => card.id),
        }));
        break;
      }

      case MoveType.SEVEN_POINTS:
        res = deck.slice(0, 2)
          .filter((card) => card.rank <= 10)
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.SEVEN_SCUTTLE:
        res = getPointTargetBodies(deck.slice(0, 2).filter((card) => card.rank <= 10));
        break;

      case MoveType.SEVEN_FACE_CARD:
        res = deck.slice(0, 2)
          .filter((card) => [ 8, 12, 13 ].includes(card.rank))
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.SEVEN_JACK:
        res = getPointTargetBodies(deck.slice(0, 2).filter((card) => card.rank === 11));
        break;

      case MoveType.SEVEN_DISCARD:
        res = deck.slice(0, 2)
          .filter((card) => card.rank === 11)
          .map((card) => ({ moveType, playedBy, cardId: card.id }));
        break;

      case MoveType.SEVEN_ONE_OFF: {
        const topTwo = deck.slice(0, 2);
        res = [
          ...topTwo.filter((card) => [ 1, 3, 4, 5, 6, 7 ].includes(card.rank)).flatMap(getUntargetedOneOffBodies),
          ...topTwo.filter((card) => [ 2, 9 ].includes(card.rank)).flatMap(getTargetedOneOffBodies),
        ];
        break;
      }

      default:
        return exits.error(new Error(`Can't create move bodies for unknown moveType: ${moveType}`));
    }
    return exits.success(res);
  },
};
