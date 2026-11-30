module.exports = {
  friendlyName: 'pack GameState',

  description:
    'Transforms a GameState into a GameStateRow. Converts the object representations of cards to the strings, and separates each entry of the players array into its seat\'s pXHand, pXPoints, and pXFaceCards attributes.',

  inputs: {
    gameState: {
      type: 'ref',
      description: 'gameState to be converted to a row',
      required: true,
    },
  },
  sync: true,

  fn: ({ gameState }, exits) => {
    try {
      const convertedData = {};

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
      ];

      attributesToConvert.forEach((attribute) => {
        const value = gameState[attribute];
        if (value) {
          const { convertCardToStr } = sails.helpers.gameStates;
          convertedData[attribute] = Array.isArray(value)
            ? value.map((card) => convertCardToStr(card))
            : convertCardToStr(value);
        } else {
          convertedData[attribute] = null; // Handle null or undefined attributes
        }
      });

      const { players } = gameState;

      // Nothing can be seen privately before a third seat exists (see "Private glasses" in
      // docs/three-player-cuttle.md), and there is no column to store it in until 2a (#1500) adds one,
      // so refuse to drop it silently
      if (players.some(({ seenCards }) => seenCards?.length)) {
        throw new Error('Cannot save seenCards: GameStateRow has no column for them yet');
      }

      // Correspondance of attribute name in GameStateRow to attribute name in GameState + player
      const playerAttToConvert = players.flatMap((_, pNum) => [
        { rowName: `p${pNum}Hand`, gamestateName: 'hand', pNum },
        { rowName: `p${pNum}Points`, gamestateName: 'points', pNum },
        { rowName: `p${pNum}FaceCards`, gamestateName: 'faceCards', pNum },
      ]);

      playerAttToConvert.forEach((attribute) => {
        // ex GameState format for p0Hand: gamestate.players[0].hand
        const value = players[attribute.pNum][attribute.gamestateName];

        if (value) {
          // For the points attribute, the cards owner is needed to convert attachement induced by Jacks
          // => 8D(JH-p0,JC-p1,JD-p0)
          if (attribute.gamestateName === 'points') {
            convertedData[attribute.rowName] = value.map((card) =>
              sails.helpers.gameStates.convertCardToStr(card, `p${attribute.pNum}`),
            );
          } else {
            convertedData[attribute.rowName] = value.map((card) =>
              sails.helpers.gameStates.convertCardToStr(card),
            );
          }
        } else {
          convertedData[attribute.rowName] = [];
        }
      });

      const combinedData = { ...gameState, ...convertedData };
      delete combinedData.players;

      // Remove the id field to prevent database duplicate id errors
      delete combinedData.id;

      return exits.success(combinedData);
    } catch (err) {
      return exits.error(err.message);
    }
  },
};
