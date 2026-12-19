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
 * @param {{ faceCards?: { rank: number }[] } | null} player
 * @returns {number} how many Kings the player has among their Royals
 */
export function kingCount(player) {
  return player?.faceCards?.filter((card) => card.rank === 13).length ?? 0;
}
