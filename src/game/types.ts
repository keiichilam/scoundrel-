export type Suit = 'clubs' | 'spades' | 'diamonds' | 'hearts';
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type CardType = 'monster' | 'weapon' | 'potion';

export interface Card {
  id: string; // unique e.g. "clubs-2"
  suit: Suit;
  rank: Rank;
  type: CardType;
}

export type Phase = 'dealing' | 'selecting' | 'gameover';

export interface GameState {
  dungeon: Card[];
  room: Card[];
  discard: Card[];
  weapon: Card | null;
  weaponMonsters: Card[];
  /** Rank of the last monster fought with the current weapon; weapon can only be used on strictly lower-ranked monsters going forward (0 = fresh weapon, usable on any monster) */
  weaponMaxMonster: number;
  health: number;
  potionUsedThisTurn: boolean;
  avoidedLastRoom: boolean;
  /** How many cards the player has faced this room turn (max 3) */
  cardsFaced: number;
  phase: Phase;
}
