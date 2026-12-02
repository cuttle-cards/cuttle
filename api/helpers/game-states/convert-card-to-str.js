/**
 * Convert an owner to its '-pN' suffix, or nothing when the owner is unset
 *
 * @param { Number | null | undefined } owner
 * @returns { String }
 */
function ownerSuffix(owner) {
  return owner === null || owner === undefined ? '' : `-p${owner}`;
}

/**
 * Convert the attachments attribute of a card object to its string representation
 *
 * The top attachment carries no suffix: its owner is the controller, which the column records
 *
 * @param { Card } card - the card object to convert
 * @returns { String } string representation of the card's attachments
 */
function concatAttachtToId(card) {
  if (!card.attachments || !card.attachments.length) {
    return '';
  }

  // GameStateRow Format => (JH-p2,JC)
  const lastIndex = card.attachments.length - 1;
  const convertedCards = card.attachments.map((attachment, index) => {
    const suffix = index === lastIndex ? '' : ownerSuffix(attachment.owner);
    return validateCardId(attachment.id) + suffix;
  });

  return '(' + convertedCards.join(',') + ')';
}

/**
 * Validate card id
 *
 * @param {string} id
 */
function validateCardId(id) {
  if (!id || id.length !== 2) {
    throw new Error('Invalid card ID');
  }
  return id;
}

/**
 * Convert a card object to its string representation
 *
 * @param { Card } card - card object
 * @returns { String } String representation of the card
 */

module.exports = {
  friendlyName: 'Convert Card to String',

  description: 'Converts Card object to string representation',

  extendedDescription:
    'Context-free: writes the base\'s owner suffix whenever it is set, and an owner suffix on every attachment but the top one whenever it is set. ' +
    'pack-gamestate decides which owners need writing, by removing the ones its column already records',

  inputs: {
    card: {
      type: 'ref',
      description: 'card',
      required: true,
    },
  },
  sync: true,

  fn: ({ card }, exits) => {
    try {
      const cardId = validateCardId(card.id);
      const attachments = concatAttachtToId(card);

      return exits.success(cardId + ownerSuffix(card.owner) + attachments);
    } catch (err) {
      return exits.error('Error at unpacking cards: ' + err.message);
    }
  },
};
