// A face-up card as the server sends it
export interface CardData {
  createdAt?: string;
  updatedAt?: string;
  id: string;
  suit: number;
  rank: number;
  isFrozen?: boolean;
  owner?: number | null;
  isRevealed?: boolean;
  knownBy?: number[];
  attachments?: CardData[];
}

// A card whose identity the server withholds, e.g. in an opponent's hand
export interface HiddenCard {
  isHidden: true;
}

const RANK_NAMES: Record<number, string> = {
  1: 'A',
  11: 'J',
  12: 'Q',
  13: 'K',
};
const SUIT_NAMES = [ '♣️', '♦️', '♥️', '♠️' ];

export class GameCard {
  createdAt?: string;
  updatedAt?: string;
  id: string;
  suit: number;
  rank: number;
  isFrozen?: boolean;
  // The pNum of the player who played the card, e.g. whose Two a counter is
  owner?: number | null;
  // Both players have seen this card, so it shows face up in a hidden hand or on the deck
  isRevealed?: boolean;
  // The pNums of the players who have privately seen this card, through Glasses. Only sent for your
  // own hand (every hand for a spectator), and never at two players
  knownBy?: number[];
  name: string;
  attachments?: GameCard[];

  constructor(card: CardData) {
    this.createdAt = card.createdAt;
    this.updatedAt = card.updatedAt;
    this.id = card.id;
    this.suit = card.suit;
    this.rank = card.rank;
    this.isFrozen = card.isFrozen;
    this.owner = card.owner;
    this.isRevealed = card.isRevealed;
    this.knownBy = card.knownBy;
    this.name = `${RANK_NAMES[card.rank] ?? card.rank}${SUIT_NAMES[card.suit]}`;
    this.attachments = card.attachments?.map((attachment) => new GameCard(attachment));
  }
}

export const createGameCard = (card: CardData | HiddenCard | null | undefined): GameCard | HiddenCard | null => {
  if (!card) {
    return null;
  }
  // Short-circuit hidden cards to leave them as-is
  if ('isHidden' in card) {
    return card;
  }
  return new GameCard(card);
};
