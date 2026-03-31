// Scoundrel simulation — depth-3 skip selection (best known strategy)
// Run: node simulate.mjs

const STARTING_HEALTH = 20;
const DROP_RATIO = 0.4;
const MIN_RANK   = 3;

function buildDeck() {
  const suits = ['clubs', 'spades', 'diamonds', 'hearts'];
  const deck = [];
  for (const suit of suits) {
    const ranks = (suit === 'hearts' || suit === 'diamonds')
      ? [2,3,4,5,6,7,8,9,10]
      : [2,3,4,5,6,7,8,9,10,11,12,13,14];
    for (const rank of ranks)
      deck.push({ id: `${suit}-${rank}`, suit, rank,
                  type: suit === 'clubs' || suit === 'spades' ? 'monster'
                      : suit === 'diamonds' ? 'weapon' : 'potion' });
  }
  return deck;
}
function shuffle(arr) {
  arr = [...arr];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function canUseWeapon(wmax, monster) { return wmax === 0 || monster.rank <= wmax; }
function weaponDmg(weapon, monster)  { return Math.max(0, monster.rank - weapon.rank); }
function calcScore(health, dungeon) {
  if (health <= 0)
    return health - dungeon.filter(c => c.type === 'monster').reduce((s,c) => s + c.rank, 0);
  return health;
}

function applyCard(s, card, forceBarehanded) {
  s = { ...s };
  if (card.type === 'weapon') {
    s.discard = s.weapon ? [...s.discard, s.weapon, ...s.weaponMonsters] : s.discard;
    s.weapon = card; s.weaponMonsters = []; s.weaponMaxMonster = 0;
  } else if (card.type === 'potion') {
    if (!s.potionUsedThisTurn) s.health = Math.min(STARTING_HEALTH, s.health + card.rank);
    s.discard = [...s.discard, card];
    s.potionUsedThisTurn = true;
  } else {
    const useW = !forceBarehanded && s.weapon && canUseWeapon(s.weaponMaxMonster, card);
    s.health -= useW ? weaponDmg(s.weapon, card) : card.rank;
    if (useW) { s.weaponMonsters = [...s.weaponMonsters, card]; s.weaponMaxMonster = card.rank; }
    else        s.discard = [...s.discard, card];
  }
  return s;
}

// ── Multi-monster weapon use ──────────────────────────────────────────────────
function planRoom(state, cards) {
  const weapons  = cards.filter(c => c.type === 'weapon');
  const monsters = cards.filter(c => c.type === 'monster');
  const potions  = cards.filter(c => c.type === 'potion');

  const bestUpgrade = weapons
    .filter(w => !state.weapon || w.rank > state.weapon.rank)
    .sort((a, b) => b.rank - a.rank)[0] ?? null;
  const uselessWeapons = weapons.filter(w => w !== bestUpgrade);

  const effWeapon = bestUpgrade ?? state.weapon;
  const effWmax   = bestUpgrade ? 0 : state.weaponMaxMonster;

  const sortedDesc = [...monsters].sort((a, b) => b.rank - a.rank);
  const weaponTargetIds = new Set();
  let ceiling = effWmax;
  if (effWeapon) {
    for (const m of sortedDesc) {
      if (!canUseWeapon(ceiling, m)) continue;
      if (m.rank < MIN_RANK) continue;
      if (ceiling > 0 && m.rank < ceiling * DROP_RATIO) continue;
      weaponTargetIds.add(m.id);
      ceiling = m.rank;
    }
  }

  const weaponTargets = sortedDesc.filter(m => weaponTargetIds.has(m.id));
  const bareMonsters  = sortedDesc.filter(m => !weaponTargetIds.has(m.id));

  const order = [];
  if (bestUpgrade) order.push(bestUpgrade);

  let simHP   = state.health;
  let potPool = [...potions].sort((a, b) => b.rank - a.rank);
  let potUsed = state.potionUsedThisTurn;

  function maybePotion(dmg) {
    if (simHP - dmg <= 0 && potPool.length > 0 && !potUsed) {
      const p = potPool.shift();
      order.push(p);
      simHP = Math.min(STARTING_HEALTH, simHP + p.rank);
      potUsed = true;
    }
  }

  for (const m of weaponTargets) {
    const dmg = effWeapon ? weaponDmg(effWeapon, m) : m.rank;
    maybePotion(dmg); order.push(m); simHP -= dmg;
  }
  for (const m of bareMonsters) {
    maybePotion(m.rank); order.push(m); simHP -= m.rank;
  }
  for (const p of potPool)       order.push(p);
  for (const w of uselessWeapons) order.push(w);

  return { order, weaponTargetIds };
}

// ── State scoring ─────────────────────────────────────────────────────────────
// Weapon quality: value a fresh weapon by its rank; a used weapon by its ceiling.
function weaponBonus(s) {
  if (!s.weapon) return 0;
  if (s.weaponMaxMonster === 0) return s.weapon.rank * 1.2;
  return s.weaponMaxMonster * 0.8 + s.weapon.rank * 0.3;
}

function scoreState(s) {
  if (!s || s.health <= 0) return s ? s.health : -Infinity;
  return s.health + weaponBonus(s);
}

// ── Apply a full room of cards; returns new state (or null on death) ──────────
function applyRoomFacing(state, cards) {
  if (cards.length === 0) return state;
  const { order, weaponTargetIds } = planRoom(state, cards);
  let s = { ...state };
  for (const card of order) {
    if (card.type === 'weapon' && s.weapon && card.rank < s.weapon.rank)
      s = { ...s, health: s.health - (s.weapon.rank - card.rank) * 3 };
    s = applyCard(s, card, card.type === 'monster' && !weaponTargetIds.has(card.id));
    if (s.health <= 0) return null;
  }
  return s;
}

// ── Depth-3 skip selection ────────────────────────────────────────────────────
// For each skip candidate (level 1), simulates the current room then evaluates
// the next two rooms (levels 2 & 3) trying all skip options.
// Dungeon tracked via slice offsets — no intermediate state copying.
function chooseBestSkip(state, room) {
  const dungeon = state.dungeon;

  let bestSkip  = room[0];
  let bestScore = -Infinity;
  let bestL1HP  = -Infinity;

  for (const cand1 of room) {
    const s1 = applyRoomFacing(state, room.filter(c => c.id !== cand1.id));
    const l1HP = s1 ? s1.health : -Infinity;
    if (!s1) continue;

    const take2 = Math.min(3, dungeon.length);
    const room2 = [cand1, ...dungeon.slice(0, take2)];
    const s1r   = { ...s1, potionUsedThisTurn: false };

    if (room2.length < 4) {
      const sc = scoreState(applyRoomFacing(s1r, room2));
      if (sc > bestScore) { bestScore = sc; bestSkip = cand1; bestL1HP = l1HP; }
      continue;
    }

    for (const cand2 of room2) {
      const s2 = applyRoomFacing(s1r, room2.filter(c => c.id !== cand2.id));
      if (!s2) continue;

      const take3 = Math.min(3, dungeon.length - take2);
      const room3 = [cand2, ...dungeon.slice(take2, take2 + take3)];
      const s2r   = { ...s2, potionUsedThisTurn: false };

      if (room3.length < 4) {
        const sc = scoreState(applyRoomFacing(s2r, room3));
        if (sc > bestScore) { bestScore = sc; bestSkip = cand1; bestL1HP = l1HP; }
        continue;
      }

      for (const cand3 of room3) {
        const sc = scoreState(applyRoomFacing(s2r, room3.filter(c => c.id !== cand3.id)));
        if (sc > bestScore) { bestScore = sc; bestSkip = cand1; bestL1HP = l1HP; }
      }
    }
  }

  return { skip: bestSkip, projectedHP: bestL1HP };
}

// ── Avoid decision ────────────────────────────────────────────────────────────
function shouldAvoid(state) {
  if (state.avoidedLastRoom) return false;
  const { projectedHP } = chooseBestSkip(state, state.room);
  if (projectedHP <= 3) return true;
  const loss = state.health - projectedHP;
  if (state.health <= 10 && loss > state.health * 0.5) return true;
  return false;
}

// ── Play one full game ────────────────────────────────────────────────────────
function playGame(verbose) {
  const dungeon = shuffle(buildDeck());
  let s = {
    dungeon, room: [], discard: [],
    weapon: null, weaponMonsters: [], weaponMaxMonster: 0,
    health: STARTING_HEALTH, potionUsedThisTurn: false,
    avoidedLastRoom: false,
  };
  let avoids = 0, rooms = 0;

  while (true) {
    const needed = 4 - s.room.length;
    const count  = Math.min(needed, s.dungeon.length);
    s.room    = [...s.room, ...s.dungeon.slice(0, count)];
    s.dungeon = s.dungeon.slice(count);
    s.potionUsedThisTurn = false;
    if (s.room.length === 0) break;

    rooms++;
    if (verbose) v(`\nRoom ${rooms}: [${s.room.map(rs).join(' ')}]  HP:${s.health}  wpn:${s.weapon ? rs(s.weapon) : '-'}(≤${s.weaponMaxMonster})\n`);

    if (shouldAvoid(s)) {
      s.dungeon = [...s.dungeon, ...s.room];
      s.room = []; s.avoidedLastRoom = true; avoids++;
      if (verbose) v('  → AVOID\n');
      continue;
    }
    s.avoidedLastRoom = false;

    let carryover = null, toFace = [...s.room];
    if (s.room.length === 4) {
      const { skip } = chooseBestSkip(s, s.room);
      carryover = skip;
      toFace = s.room.filter(c => c.id !== skip.id);
    }

    const { order, weaponTargetIds } = planRoom(s, toFace);
    for (const card of order) {
      const bare = card.type === 'monster' && !weaponTargetIds.has(card.id);
      s = applyCard(s, card, bare);
      if (verbose) {
        const tag = card.type === 'monster' ? (bare ? '✊' : '⚔') : ' ';
        v(`  ${tag} ${card.type.padEnd(7)} ${rs(card)}  HP:${s.health}\n`);
      }
      if (s.health <= 0) {
        if (verbose) v('  ☠ DEAD\n');
        return { won: false, score: calcScore(s.health, s.dungeon), health: s.health, avoids, rooms };
      }
    }

    s.room = carryover ? [carryover] : [];
    if (verbose && carryover) v(`  ↩ carry ${rs(carryover)}\n`);

    if (s.dungeon.length === 0 && s.room.length === 0) {
      const score = calcScore(s.health, s.dungeon);
      if (verbose) v(`\n  ✓ WIN  HP:${s.health}  score:${score}\n`);
      return { won: true, score, health: s.health, avoids, rooms };
    }
  }
  const score = calcScore(s.health, s.dungeon);
  return { won: s.health > 0, score, health: s.health, avoids, rooms };
}

function rs(c) {
  const r = ({11:'J',12:'Q',13:'K',14:'A'})[c.rank] ?? String(c.rank);
  return `${r}${c.suit[0].toUpperCase()}`;
}
function v(msg) { process.stdout.write(msg); }

// ── Run ───────────────────────────────────────────────────────────────────────
const N = 10000;
const results = [];
for (let i = 0; i < N; i++) results.push(playGame(false));

const wins   = results.filter(r => r.won).length;
const scores = results.map(r => r.score);
const avgScore  = scores.reduce((a,b) => a+b, 0) / N;
const avgHP     = results.map(r => r.health).reduce((a,b) => a+b, 0) / N;
const avgAvoids = results.map(r => r.avoids).reduce((a,b) => a+b, 0) / N;

console.log(`=== Scoundrel — ${N} games  (depth-3 skip selection) ===`);
console.log(`Wins:            ${wins} / ${N}  (${(wins/N*100).toFixed(2)}%)`);
console.log(`Avg score:       ${avgScore.toFixed(1)}`);
console.log(`Best / Worst:    ${Math.max(...scores)} / ${Math.min(...scores)}`);
console.log(`Avg final HP:    ${avgHP.toFixed(1)}`);
console.log(`Avg avoids/game: ${avgAvoids.toFixed(1)}`);

const bc = {};
for (const r of results) {
  const b = r.won ? 'win' : r.score >= -5 ? 'near miss (≥-5)' : r.score >= -20 ? 'close loss (≥-20)' : r.score >= -50 ? 'loss (-21 to -50)' : 'heavy loss';
  bc[b] = (bc[b]||0)+1;
}
console.log('\nOutcome breakdown:');
for (const [k,v] of Object.entries(bc)) if (v) console.log(`  ${k.padEnd(24)}: ${v}`);

console.log('\nTop 5 games by score:');
[...results].sort((a,b)=>b.score-a.score).slice(0,5).forEach((r,i)=>
  console.log(`  #${i+1}: score=${r.score}  hp=${r.health}  avoids=${r.avoids}  rooms=${r.rooms}  ${r.won?'WIN':'loss'}`)
);
console.log('\n─── Sample game ───');
playGame(true);
