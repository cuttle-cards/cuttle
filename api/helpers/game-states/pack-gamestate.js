const { MAX_PLAYER_COUNT } = require('../../../utils/variants');

const hasOwner = (card) => card.owner !== null && card.owner !== undefined;

/**
 * Drop the owner of an unstacked card, which its column records or no one reads.
 * Stacked cards keep theirs, since a column records only the controller
 *
 * @param { Card } card
 * @returns { Card } the card, or a copy without its owner
 */
function withoutDerivableOwner(card) {
  if (card.attachments?.length || !hasOwner(card)) {
    return card;
  }
  const { owner: _owner, ...rest } = card;
  return rest;
}

/**
 * Refuse to write a stack whose owners the column can't recover, since the reader would take it
 * for the legacy format and reconstruct its owners by two-player parity
 *
 * @param { Card } card - card in a player's column
 * @param { String } rowName - the column, for the error message
 * @returns { Card } the card
 */
function requireStackOwners(card, rowName) {
  if (!card.attachments?.length) {
    return card;
  }
  if (!hasOwner(card)) {
    throw new Error(`Cannot pack ${card.id} in ${rowName}: its stack's base has no owner`);
  }
  const ownerlessStealer = card.attachments.slice(0, -1).find((stealer) => !hasOwner(stealer));
  if (ownerlessStealer) {
    throw new Error(`Cannot pack ${card.id} in ${rowName}: ${ownerlessStealer.id} in its stack has no owner`);
  }
  return card;
}

/**
 * @param { Card } card - card in the twos
 * @returns { Card } the card
 */
function requireTwoOwner(card) {
  if (!hasOwner(card)) {
    throw new Error(`Cannot pack ${card.id} in twos: it has no owner`);
  }
  return card;
}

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

      const { convertCardToStr } = sails.helpers.gameStates;

      attributesToConvert.forEach((attribute) => {
        const value = gameState[attribute];
        if (value) {
          // No column records who played a two, so every two keeps its owner
          const toStr = attribute === 'twos'
            ? (card) => convertCardToStr(requireTwoOwner(card))
            : (card) => convertCardToStr(withoutDerivableOwner(card));
          convertedData[attribute] = Array.isArray(value) ? value.map(toStr) : toStr(value);
        } else {
          convertedData[attribute] = null; // Handle null or undefined attributes
        }
      });

      const { players } = gameState;

      // Refuse to drop a seat silently
      if (players.length > MAX_PLAYER_COUNT) {
        throw new Error(`Cannot save ${players.length} players: GameStateRow only has columns for ${MAX_PLAYER_COUNT} players`);
      }

      // Correspondance of attribute name in GameStateRow to attribute name in GameState + player.
      // A two-player state writes no p2 columns, leaving them null
      const playerAttToConvert = players.flatMap((_, pNum) => [
        { rowName: `p${pNum}Hand`, gamestateName: 'hand', pNum },
        { rowName: `p${pNum}Points`, gamestateName: 'points', pNum },
        { rowName: `p${pNum}FaceCards`, gamestateName: 'faceCards', pNum },
        { rowName: `p${pNum}SeenCards`, gamestateName: 'seenCards', pNum },
      ]);

      playerAttToConvert.forEach((attribute) => {
        // ex GameState format for p0Hand: gamestate.players[0].hand
        const value = players[attribute.pNum][attribute.gamestateName];

        if (value) {
          // The column records the owner of an unstacked card, and the controller of a stack
          // (its top stealer's owner). A stack's other owners must be written => 8D-p0(JH-p2,JC)
          convertedData[attribute.rowName] = value.map((card) =>
            convertCardToStr(withoutDerivableOwner(requireStackOwners(card, attribute.rowName))),
          );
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
