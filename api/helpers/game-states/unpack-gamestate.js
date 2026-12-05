const { targetsPlayer } = require('../../../utils/variants');

/**
 * Rows written before oneOffTargetPNum existed leave it null even while a Two, Four or Nine is pending.
 * Every such row is from a two-player game, where the target is always the caster's opponent: the
 * player whose turn it isn't. Kept as `% 2` rather than defaultOpponentPNum, which 3b (#1505) deletes
 */
function readOneOffTargetPNum(gameStateRow, oneOff) {
  if (gameStateRow.oneOffTargetPNum != null) {
    return gameStateRow.oneOffTargetPNum;
  }
  return oneOff && targetsPlayer(oneOff) ? (gameStateRow.turn + 1) % 2 : null;
}

module.exports = {
  friendlyName: 'unpack GameState',

  description:
    'Transforms a GameStateRow into a GameState. Converts the String representations of cards to Card objects, and aggregates each seat\'s pXHand, pXPoints, and pXFaceCards attributes into its entry of the players array.',

  inputs: {
    gameStateRow: {
      type: 'ref',
      description: 'GameStateRow - record from the database',
      required: true,
    },
    ruleSet: {
      type: 'ref',
      description: 'Rule set the game is played under, resolved from the game (see resolveRuleSet)',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameStateRow, ruleSet }, exits) => {
    try {
      // Two-player rows leave the third seat's columns null, including every row written before they existed
      const pNums = gameStateRow.p2Hand == null ? [ 0, 1 ] : [ 0, 1, 2 ];
      const playerAttributes = pNums.flatMap((pNum) => [
        `p${pNum}Hand`,
        `p${pNum}Points`,
        `p${pNum}FaceCards`,
        `p${pNum}SeenCards`,
      ]);

      const attributesToConvert = [
        'deck',
        'scrap',
        'playedCard',
        'targetCard',
        'oneOff',
        'oneOffTarget',
        'twos',
        'resolved',
        'discardedCards',
        'fourRevealedCards',
        'revealedCards',
        ...playerAttributes,
      ];

      const convertedData = {};
      attributesToConvert.forEach((attribute) => {
        const value = gameStateRow[attribute];
        if (value) {
          const { convertStrToCard } = sails.helpers.gameStates;
          convertedData[attribute] = Array.isArray(value)
            ? value.map((cardStr) => convertStrToCard(cardStr))
            : convertStrToCard(value);
        }
      });

      const players = pNums.map((pNum) => ({
        hand: convertedData[`p${pNum}Hand`],
        faceCards: convertedData[`p${pNum}FaceCards`],
        points: convertedData[`p${pNum}Points`],
        // Empty for rows written before the column existed, which is exact: they are all two-player
        seenCards: convertedData[`p${pNum}SeenCards`] ?? [],
      }));

      const data = {
        id: gameStateRow.id,
        gameId: gameStateRow.gameId,
        playedBy: gameStateRow.playedBy,
        moveType: gameStateRow.moveType,
        turn: gameStateRow.turn,
        phase: gameStateRow.phase,

        players,
        deck: convertedData.deck,
        scrap: convertedData.scrap,
        twos: convertedData.twos,
        playedCard: convertedData.playedCard ?? null,
        targetCard: convertedData.targetCard ?? null,
        oneOff: convertedData.oneOff ?? null,
        oneOffTarget: convertedData.oneOffTarget ?? null,
        oneOffTargetType: gameStateRow.oneOffTargetType,
        oneOffTargetPNum: readOneOffTargetPNum(gameStateRow, convertedData.oneOff),
        resolved: convertedData.resolved ?? null,
        discardedCards: convertedData.discardedCards ?? null,
        fourRevealedCards: convertedData.fourRevealedCards ?? null,
        revealedCards: convertedData.revealedCards ?? null,
      };

      // Owners the strings don't record are derived from the column each card sits in
      const dataWithOwners = sails.helpers.gameStates.fillCardOwners(data);
      const convertedGameState = sails.helpers.gameStates.validateGamestate(dataWithOwners, ruleSet);

      return exits.success(convertedGameState);
    } catch (err) {
      return exits.error(err.message);
    }
  },
};
