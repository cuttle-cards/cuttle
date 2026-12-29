/**
 * Where each seat sits relative to the seat the board is viewed from, and the colour that marks it.
 * Colours follow the viewer, not p0, p1 and p2: you are always pink, whoever acts after you cyan and
 * whoever acts before you violet, so the same player can be cyan on one screen and violet on another
 */
export const SeatRole = Object.freeze({
  YOU: 'you',
  NEXT: 'next',
  PREV: 'prev',
});

export const SEAT_COLORS = Object.freeze({
  [SeatRole.YOU]: '#E1306C',
  [SeatRole.NEXT]: '#4DD0E1',
  [SeatRole.PREV]: '#C5A3FF',
});

/**
 * @param {number} pNum the seat to describe
 * @param {number} viewerPNum the seat the board is viewed from
 * @param {number} seatCount how many seats the game has
 * @returns {string} a SeatRole: you, the next seat clockwise, or the previous one
 */
export function seatRole(pNum, viewerPNum, seatCount) {
  const seatsAfterViewer = (pNum - viewerPNum + seatCount) % seatCount;
  if (seatsAfterViewer === 0) {
    return SeatRole.YOU;
  }
  return seatsAfterViewer === 1 ? SeatRole.NEXT : SeatRole.PREV;
}

/** A seat's place in the turn order. Unlike its SeatRole, this changes every turn */
export const TurnStatus = Object.freeze({
  CURRENT: 'current',
  NEXT: 'next',
  PREV: 'prev',
});

/**
 * @param {number} pNum the seat to describe
 * @param {number} turnPNum the seat whose turn it is
 * @param {number} seatCount how many seats the game has
 * @returns {string} a TurnStatus: whether it is this seat's turn, or it acts next or acted previously
 */
export function turnStatusOf(pNum, turnPNum, seatCount) {
  const seatsAfterTurn = (pNum - turnPNum + seatCount) % seatCount;
  if (seatsAfterTurn === 0) {
    return TurnStatus.CURRENT;
  }
  return seatsAfterTurn === 1 ? TurnStatus.NEXT : TurnStatus.PREV;
}

export function seatColor(pNum, viewerPNum, seatCount) {
  return SEAT_COLORS[seatRole(pNum, viewerPNum, seatCount)];
}

/**
 * The first letter of a username, capitalised, for the disc that marks a player
 * @param {string | null | undefined} username
 * @returns {string}
 */
export function initialOf(username) {
  return username ? Array.from(username)[0].toLocaleUpperCase() : '?';
}

// How a mark on a card names a player: their initial, in their seat colour as seen from viewerPNum
function playerMark(pNum, viewerPNum, seatCount, usernameOf) {
  const name = usernameOf(pNum) ?? '';
  return { pNum, initial: initialOf(name), color: seatColor(pNum, viewerPNum, seatCount), name };
}

/**
 * The mark for a hand card only some players know (the server's knownBy), in the colour of the player
 * who knows it as seen from viewerPNum. At three players only one other player can privately know a
 * card: once both players who don't hold it know it, it is revealed to everyone instead, so one mark
 * always suffices
 * @param {{ knownBy?: number[], isRevealed?: boolean }} card
 * @param {number} viewerPNum the seat the board is viewed from
 * @param {number} seatCount how many seats the game has
 * @param {(pNum: number) => string | null | undefined} usernameOf
 * @returns {{ pNum: number, initial: string, color: string, name: string } | null} null for a card
 *   nobody privately knows, or one everyone knows, which shows the eye instead
 */
export function knownByMark(card, viewerPNum, seatCount, usernameOf) {
  const pNum = card?.knownBy?.[0];
  if (pNum === undefined || card.isRevealed) {
    return null;
  }
  return playerMark(pNum, viewerPNum, seatCount, usernameOf);
}

/**
 * The mark for each card in a stack that isn't on top, naming the player who owns it. The one nearest
 * the top gets the stack if the top stealer is removed; the base's gets it once every stealer is. The
 * top stealer needs no mark, since its owner is whoever's field the stack sits in
 * @param {{ id: string, owner?: number, attachments?: { id: string, owner?: number }[] }} base a point
 *   card or a Royal, with its stealers bottom to top
 * @param {number} viewerPNum the seat the board is viewed from
 * @param {number} seatCount how many seats the game has
 * @param {(pNum: number) => string | null | undefined} usernameOf
 * @returns {Map<string, { pNum: number, initial: string, color: string, name: string }>} by card id;
 *   empty for a card nobody has stolen
 */
export function stackOwnerMarks(base, viewerPNum, seatCount, usernameOf) {
  const buried = [ base, ...(base.attachments ?? []) ].slice(0, -1);
  return new Map(
    buried
      .filter(({ owner }) => owner !== null && owner !== undefined)
      .map(({ id, owner }) => [ id, playerMark(owner, viewerPNum, seatCount, usernameOf) ]),
  );
}

/**
 * When a card's owner gets the stack it's in. StackMenu words each with the translation of the same
 * name under game.board.stack, so keep the two in step
 */
export const StackOwnership = Object.freeze({
  // Its card is on top, so the stack is theirs now
  NOW: 'now',
  // Once the top card is removed
  NEXT: 'next',
  // Once each card above theirs is removed, one after another
  THEN: 'then',
  // Once every stealer is gone, as a Six does all at once
  ALL_SCRAPPED: 'allScrapped',
});

/**
 * Who gets a stack, in order: each of its cards from the top down, with its owner and when they get it.
 * A Six scraps every stealer at once and returns a point card to its owner, but it scraps a Royal along
 * with its jokers, so a Royal's owner only gets it back one joker at a time
 * @param {object} base a point card or a Royal, with its stealers in attachments, bottom to top
 * @param {boolean} isPoints whether the base is a point card
 * @param {number} viewerPNum the seat the board is viewed from
 * @param {number} seatCount how many seats the game has
 * @param {(pNum: number) => string | null | undefined} usernameOf
 * @returns {{
 *   card: object,
 *   ownership: string,
 *   owner: { pNum: number, initial: string, color: string, name: string },
 * }[]} ownership is a StackOwnership
 */
export function stackOrder(base, isPoints, viewerPNum, seatCount, usernameOf) {
  const cards = [ base, ...(base.attachments ?? []) ].reverse();
  const ownershipAt = (index) => {
    if (index === 0) {
      return StackOwnership.NOW;
    }
    if (index === 1) {
      return StackOwnership.NEXT;
    }
    return isPoints && index === cards.length - 1 ? StackOwnership.ALL_SCRAPPED : StackOwnership.THEN;
  };
  return cards.map((card, index) => ({
    card,
    ownership: ownershipAt(index),
    owner: playerMark(card.owner, viewerPNum, seatCount, usernameOf),
  }));
}

/**
 * Whether a player holds Glasses: an Eight among their Royals that isn't being topdecked by a Nine
 * @param {{ faceCards?: { id: string, rank: number }[] } | null} player
 * @param {string | null} topdeckedCardId the card a Nine is putting on top of the deck, if any
 * @returns {boolean}
 */
export function hasGlasses(player, topdeckedCardId = null) {
  return player?.faceCards?.some((card) => card.rank === 8 && card.id !== topdeckedCardId) ?? false;
}

/**
 * @param {{ faceCards?: { rank: number }[] } | null} player
 * @returns {number} how many Kings the player has among their Royals
 */
export function kingCount(player) {
  return player?.faceCards?.filter((card) => card.rank === 13).length ?? 0;
}

/**
 * Stacks: a base (a point card or a Royal) with its stealers (jacks and jokers) attached bottom to top.
 * These mirror the server's rules in utils/game-utils.js, which is CommonJS and so can't be imported
 * here; keep the two in step
 */

const fieldOf = (player) => [ ...(player?.points ?? []), ...(player?.faceCards ?? []) ];

// The top stealer of each stack on a player's field, points and Royals
const topStealers = (player) =>
  fieldOf(player)
    .filter((card) => card.attachments?.length > 0)
    .map((card) => card.attachments.at(-1));

/**
 * @param {{ points?: Array, faceCards?: Array } | null} player
 * @returns {string[]} the id of the top stealer of each stack on the player's field, points and Royals
 */
export function topStealerIds(player) {
  return topStealers(player).map(({ id }) => id);
}

/**
 * Whether a card on a player's field can be targeted: only the top stealer of a stack can be, and
 * Queens protect their controller's field -- with one, only she can be targeted; with more, nothing
 * @param {{ points?: Array, faceCards?: Array } | null} player the player whose field holds the card
 * @param {{ id: string, rank: number }} card a base on the field, or a stealer in a stack
 * @returns {boolean}
 */
export function isTargetable(player, card) {
  const stack = fieldOf(player).find((base) => base.attachments?.some(({ id }) => id === card.id));
  if (stack && stack.attachments.at(-1).id !== card.id) {
    return false;
  }
  const queens = player?.faceCards?.filter(({ rank }) => rank === 12).length ?? 0;
  return queens === 0 || (queens === 1 && card.rank === 12);
}

/**
 * The cards on a player's field a stealer can be played on. A jack steals a point card; a joker steals
 * a Royal, which is a Royal base (a face card) or the top stealer of any stack
 * @param {{ points?: Array, faceCards?: Array } | null} player the player whose field to search
 * @param {{ rank: number }} stealer a jack or a joker
 * @returns {string[]} ids of the cards it can target
 */
export function stealTargetIds(player, stealer) {
  const candidates =
    stealer.rank === 11 ? (player?.points ?? []) : [ ...(player?.faceCards ?? []), ...topStealers(player) ];
  return candidates.filter((card) => isTargetable(player, card)).map(({ id }) => id);
}
