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
  const name = usernameOf(pNum) ?? '';
  return { pNum, initial: initialOf(name), color: seatColor(pNum, viewerPNum, seatCount), name };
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
