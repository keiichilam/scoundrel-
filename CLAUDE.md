# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Scoundrel** — a single-player roguelike card game by Zach Gage and Kurt Bieg, implemented as a React + TypeScript SPA.

Stack: **Vite + React + TypeScript**, CSS Modules for styling, no backend.

## Commands

```bash
npm run dev        # start dev server
npm run build      # production build (outputs to dist/)
npm run preview    # preview production build
npm run lint       # run ESLint
```

Initial scaffold (run once):
```bash
npm create vite@latest . -- --template react-ts
npm install
```

## Game Rules Summary

**Deck (44 cards):** Standard deck minus Jokers, red face cards (J/Q/K of ♥♦), and red Aces (A♥, A♦).
- **Monsters** — all 26 Clubs + Spades. Values: 2–10 face value, J=11, Q=12, K=13, A=14.
- **Weapons** — Diamonds 2–10 (9 cards). Value = damage dealt per hit.
- **Potions** — Hearts 2–10 (9 cards). Value = HP restored (max 20, one per room).

**Turn flow:**
1. Deal 4 cards face-up → the **Room**.
2. Player may **avoid** the room (place all 4 at bottom of dungeon) — but not two rooms in a row.
3. Otherwise, player must **face 3 of the 4 cards**, one at a time.

**Card interactions:**
- **Weapon:** Equip it; previous weapon + its monsters go to discard.
- **Potion:** Restore HP (capped at 20); second potion in a turn is discarded with no effect.
- **Monster (barehanded):** Take full monster value as damage.
- **Monster (with weapon):** Damage = `max(0, monster_value - weapon_value)`. Monster is placed on the weapon. After using the weapon on a monster of value N, the weapon can only be used against monsters with value ≤ N going forward (degradation). The weapon is **not** discarded — it just can't be used on stronger monsters.

**End conditions:**
- Health ≤ 0 → lose. Score = current health minus sum of all remaining monsters in dungeon (negative).
- Dungeon exhausted → win. Score = current health (if health is 20 and last card was a potion, score = 20 + that potion's value).

## Architecture

### Component tree
```
App
├── GameBoard
│   ├── DungeonPile       # face-down deck (shows count)
│   ├── Room              # 4 face-up cards; click to select
│   │   └── Card          # reusable card display
│   ├── WeaponSlot        # equipped weapon with stacked monster cards
│   ├── HealthDisplay     # current HP
│   ├── DiscardPile       # face-down discard (shows count)
│   └── ActionBar         # Avoid button, cards-faced counter
└── ScoreScreen           # end-game result
```

### State (`useGameState` hook or React context)
```ts
type Suit = 'clubs' | 'spades' | 'diamonds' | 'hearts';
type Rank = 2|3|4|5|6|7|8|9|10|11|12|13|14; // J=11, Q=12, K=13, A=14
type CardType = 'monster' | 'weapon' | 'potion';

interface Card {
  suit: Suit;
  rank: Rank;
  type: CardType;
}

interface GameState {
  dungeon: Card[];
  room: Card[];              // up to 4 cards
  discard: Card[];
  weapon: Card | null;
  weaponMonsters: Card[];    // monsters stacked on current weapon
  weaponMaxMonster: number;  // highest monster value used (degradation ceiling)
  health: number;            // starts at 20
  potionUsedThisTurn: boolean;
  avoidedLastRoom: boolean;
  cardsFaced: number;        // 0–3; room ends when this reaches 3
  phase: 'dealing' | 'selecting' | 'gameover';
}
```

### Game logic utilities (pure functions in `src/game/`)
- `buildDeck(): Card[]` — constructs the 44-card Scoundrel deck
- `shuffle(deck: Card[]): Card[]` — Fisher-Yates shuffle
- `canUseWeaponOn(weaponMaxMonster: number, monster: Card): boolean`
- `calcWeaponDamage(weapon: Card, monster: Card): number`
- `calcScore(health: number, dungeon: Card[]): number`

Keep all game logic in pure functions so they can be tested independently of React.
