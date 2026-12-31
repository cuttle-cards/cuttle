import { SeatRole, seatRole } from '@/routes/game/three-player/seats';

/**
 * Where each card on the three-player board came from and is going, so a card can enter from and
 * leave toward the seat or pile on the other end of its move rather than a fixed direction
 */

export const Pile = Object.freeze({
  DECK: 'deck',
  SCRAP: 'scrap',
});

// How far a card slides as it fades in or out, as in the two-player board's transitions
export const SLIDE_DISTANCE = 32;

// The board's rows, top to bottom: next seat, previous seat, then the deck and scrap, then you.
// Phone and desktop stack them in the same order, except that a wide window puts the deck and scrap
// beside you, on your right
const ROW_BY_ROLE = {
  [SeatRole.NEXT]: 0,
  [SeatRole.PREV]: 1,
  [SeatRole.YOU]: 3,
};
const PILE_ROW = 2;
// The deck sits left of the scrap
const PILE_COLUMN = {
  [Pile.DECK]: -1,
  [Pile.SCRAP]: 1,
};
// On your right, the deck sits above the scrap, so both are the same way from every seat
const SIDE_PILE_POSITION = { row: ROW_BY_ROLE[SeatRole.YOU], column: 1 };

/**
 * @param {Array} players the store's players, each with hand, points and faceCards (and the stealers on them)
 * @param {Array} scrap the scrap pile
 * @param {Array} deck the deck, whose cards have ids only once revealed
 * @returns {Map<string, number | string>} each card id that can be seen, to the seat (pNum) holding
 * it or the pile it sits in
 */
export function cardLocations(players = [], scrap = [], deck = []) {
  const locations = new Map();
  const place = (card, location) => {
    if (card?.id !== undefined && card?.id !== null) {
      // Keyed as strings, to match the data-card-id an element carries
      locations.set(String(card.id), location);
    }
  };
  deck.forEach((card) => place(card, Pile.DECK));
  scrap.forEach((card) => place(card, Pile.SCRAP));
  players.forEach((player) => {
    if (!player) {
      return;
    }
    player.hand?.forEach((card) => place(card, player.pNum));
    // Field cards and the stealers (jacks and jokers) stacked on them
    [ ...(player.points ?? []), ...(player.faceCards ?? []) ].forEach((card) => {
      place(card, player.pNum);
      card.attachments?.forEach((stealer) => place(stealer, player.pNum));
    });
  });
  return locations;
}

/**
 * The cards that changed place between two sets of locations.
 *
 * A card that turns up with no known origin came off the deck when a Seven is being played, and
 * otherwise from a hand nobody could see. A card that disappears is on its way to the deck when a
 * Nine is topdecking it, and otherwise somewhere nobody can see. Cards that stay with the same seat
 * (from hand to field, say) are left out, so their lists keep their usual direction.
 *
 * @param {Map} before cardLocations before the change
 * @param {Map} after cardLocations after it
 * @param {{ topdeckedCardId?: number | string | null, lastEventChange?: string | null }} context
 * @returns {Map<string, { from: number | string, to: number | string }>} keyed by card id, as a string
 */
export function diffMoves(before, after, { topdeckedCardId = null, lastEventChange = null } = {}) {
  const moves = new Map();
  const topdeckedId = topdeckedCardId === null ? null : String(topdeckedCardId);
  const fromDeck = typeof lastEventChange === 'string' && lastEventChange.startsWith('seven');
  const ids = new Set([ ...before.keys(), ...after.keys() ]);
  ids.forEach((id) => {
    const from = before.has(id) ? before.get(id) : fromDeck ? Pile.DECK : null;
    const to = after.has(id) ? after.get(id) : id === topdeckedId ? Pile.DECK : null;
    if (from === to || from === null || to === null) {
      return;
    }
    moves.set(id, { from, to });
  });
  return moves;
}

function position(location, viewerPNum, seatCount, sidePiles) {
  if (location === Pile.DECK || location === Pile.SCRAP) {
    return sidePiles ? SIDE_PILE_POSITION : { row: PILE_ROW, column: PILE_COLUMN[location] };
  }
  return { row: ROW_BY_ROLE[seatRole(location, viewerPNum, seatCount)], column: 0 };
}

/**
 * Which way to slide from one place on the board toward another
 *
 * @param {number | string} from a seat's pNum, or a Pile
 * @param {number | string} to a seat's pNum, or a Pile
 * @param {number} viewerPNum the seat the board is viewed from
 * @param {number} seatCount how many seats the game has
 * @param {boolean} sidePiles whether the deck and scrap sit beside your panel rather than above it
 * @returns {{ x: number, y: number } | null} the offset in px, or null when the two places share a row
 * and column (the same seat)
 */
export function slideToward(from, to, viewerPNum, seatCount, sidePiles = false) {
  const start = position(from, viewerPNum, seatCount, sidePiles);
  const end = position(to, viewerPNum, seatCount, sidePiles);
  const x = Math.sign(end.column - start.column) * SLIDE_DISTANCE;
  const y = Math.sign(end.row - start.row) * SLIDE_DISTANCE;
  if (x === 0 && y === 0) {
    return null;
  }
  return { x, y };
}

/**
 * Which side a scuttling card slides in from, over the point card it scuttles: the side the
 * scuttling seat sits on
 *
 * @param {number} scuttlerPNum the seat that played the scuttle
 * @param {number} victimPNum the seat whose point card it scuttles
 * @returns {'above' | 'below'}
 */
export function scuttledFrom(scuttlerPNum, victimPNum, viewerPNum, seatCount) {
  const offset = slideToward(victimPNum, scuttlerPNum, viewerPNum, seatCount);
  return offset && offset.y < 0 ? 'above' : 'below';
}
