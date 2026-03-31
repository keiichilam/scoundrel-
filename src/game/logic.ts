import { Card, CardType, GameState, Rank, Suit } from './types';

export const STARTING_HEALTH = 20;

function cardType(suit: Suit): CardType {
  if (suit === 'clubs' || suit === 'spades') return 'monster';
  if (suit === 'diamonds') return 'weapon';
  return 'potion';
}

export function buildDeck(): Card[] {
  const suits: Suit[] = ['clubs', 'spades', 'diamonds', 'hearts'];
  // All ranks 2-14 (14 = Ace)
  const allRanks: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  // Red suits only get ranks 2-10 (remove J=11, Q=12, K=13, A=14)
  const redRanks: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10];
  const deck: Card[] = [];

  for (const suit of suits) {
    const ranks = suit === 'hearts' || suit === 'diamonds' ? redRanks : allRanks;
    for (const rank of ranks) {
      deck.push({ id: `${suit}-${rank}`, suit, rank, type: cardType(suit) });
    }
  }
  return deck;
}

export function shuffle(deck: Card[]): Card[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function canUseWeaponOn(weaponMaxMonster: number, monster: Card): boolean {
  return weaponMaxMonster === 0 || monster.rank <= weaponMaxMonster;
}

export function calcWeaponDamage(weapon: Card, monster: Card): number {
  return Math.max(0, monster.rank - weapon.rank);
}

export function calcScore(health: number, dungeon: Card[]): number {
  if (health <= 0) {
    const monsterSum = dungeon
      .filter(c => c.type === 'monster')
      .reduce((sum, c) => sum + c.rank, 0);
    return health - monsterSum;
  }
  return health;
}

export function createInitialState(): GameState {
  const dungeon = shuffle(buildDeck());
  return {
    dungeon,
    room: [],
    discard: [],
    weapon: null,
    weaponMonsters: [],
    weaponMaxMonster: 0,
    health: STARTING_HEALTH,
    potionUsedThisTurn: false,
    avoidedLastRoom: false,
    cardsFaced: 0,
    phase: 'dealing',
  };
}

export function dealRoom(state: GameState): GameState {
  // state.room may already contain a carryover card from the previous room
  const needed = 4 - state.room.length;
  const count = Math.min(needed, state.dungeon.length);
  const room = [...state.room, ...state.dungeon.slice(0, count)];
  const dungeon = state.dungeon.slice(count);
  if (room.length === 0) {
    return { ...state, phase: 'gameover' };
  }
  return {
    ...state,
    dungeon,
    room,
    potionUsedThisTurn: false,
    cardsFaced: 0,
    phase: 'selecting',
  };
}

export function avoidRoom(state: GameState): GameState {
  // Move all room cards to the bottom of the dungeon
  const dungeon = [...state.dungeon, ...state.room];
  return {
    ...state,
    dungeon,
    room: [],
    avoidedLastRoom: true,
    phase: 'dealing',
  };
}

function removeFromRoom(room: Card[], card: Card): Card[] {
  return room.filter(c => c.id !== card.id);
}

function endRoomIfNeeded(state: GameState): GameState {
  // Trigger when 3 cards have been faced, or when the room is fully exhausted (small end-game rooms)
  if (state.cardsFaced >= 3 || state.room.length === 0) {
    // The leftover room card (if any) carries over to the next room — do NOT discard it
    const next: GameState = { ...state, avoidedLastRoom: false, phase: 'dealing' };
    if (next.dungeon.length === 0 && next.room.length === 0) {
      return { ...next, phase: 'gameover' };
    }
    return next;
  }
  return state;
}

export function faceWeapon(state: GameState, card: Card): GameState {
  // Equip new weapon; discard old weapon and its monsters
  const room = removeFromRoom(state.room, card);
  let next: GameState = {
    ...state,
    room,
    discard: state.weapon ? [...state.discard, state.weapon, ...state.weaponMonsters] : state.discard,
    weapon: card,
    weaponMonsters: [],
    weaponMaxMonster: 0,
    cardsFaced: state.cardsFaced + 1,
  };
  next = endRoomIfNeeded(next);
  return next;
}

export function facePotion(state: GameState, card: Card): GameState {
  let health = state.health;
  if (!state.potionUsedThisTurn) {
    health = Math.min(STARTING_HEALTH, state.health + card.rank);
  }
  const room = removeFromRoom(state.room, card);
  let next: GameState = {
    ...state,
    room,
    discard: [...state.discard, card],
    health,
    potionUsedThisTurn: true,
    cardsFaced: state.cardsFaced + 1,
  };
  next = endRoomIfNeeded(next);
  return next;
}

export function faceMonsterBareHanded(state: GameState, card: Card): GameState {
  const health = state.health - card.rank;
  const room = removeFromRoom(state.room, card);
  let next: GameState = {
    ...state,
    room,
    discard: [...state.discard, card],
    health,
    cardsFaced: state.cardsFaced + 1,
  };
  if (health <= 0) {
    return { ...next, phase: 'gameover' };
  }
  next = endRoomIfNeeded(next);
  return next;
}

export function faceMonsterWithWeapon(state: GameState, card: Card): GameState {
  if (!state.weapon) return state;
  const damage = calcWeaponDamage(state.weapon, card);
  const health = state.health - damage;
  const room = removeFromRoom(state.room, card);
  let next: GameState = {
    ...state,
    room,
    health,
    weaponMonsters: [...state.weaponMonsters, card],
    weaponMaxMonster: card.rank,
    cardsFaced: state.cardsFaced + 1,
  };
  if (health <= 0) {
    return { ...next, phase: 'gameover' };
  }
  next = endRoomIfNeeded(next);
  return next;
}
