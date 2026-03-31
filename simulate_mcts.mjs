// Scoundrel — Monte Carlo Tree Search strategy
// Run: node simulate_mcts.mjs
//
// MCTS structure:
//   SELECT   — walk tree with UCB1 until an unexplored node
//   EXPAND   — try one untried action, add child node
//   SIMULATE — fast stochastic rollout to game end
//   BACKPROP — propagate win/loss up the tree
//
// The rollout shuffles the remaining deck and plays greedily,
// giving MCTS the variance it needs to compare action branches.

const STARTING_HEALTH = 20;
const DROP_RATIO = 0.4;
const MIN_RANK   = 3;
const UCB_C      = 1.0;   // exploration constant
const MCTS_ITER  = 500;   // iterations per room decision

// ── Game logic (identical to simulate.mjs) ───────────────────────────────────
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
function canUseWeapon(wmax, m) { return wmax === 0 || m.rank <= wmax; }
function weaponDmg(w, m)       { return Math.max(0, m.rank - w.rank); }
function calcScore(health, dungeon) {
  if (health <= 0)
    return health - dungeon.filter(c => c.type === 'monster').reduce((s,c) => s + c.rank, 0);
  return health;
}
function applyCard(s, card, fb) {
  s = { ...s };
  if (card.type === 'weapon') {
    s.discard = s.weapon ? [...s.discard, s.weapon, ...s.weaponMonsters] : s.discard;
    s.weapon = card; s.weaponMonsters = []; s.weaponMaxMonster = 0;
  } else if (card.type === 'potion') {
    if (!s.potionUsedThisTurn) s.health = Math.min(STARTING_HEALTH, s.health + card.rank);
    s.discard = [...s.discard, card]; s.potionUsedThisTurn = true;
  } else {
    const useW = !fb && s.weapon && canUseWeapon(s.weaponMaxMonster, card);
    s.health -= useW ? weaponDmg(s.weapon, card) : card.rank;
    if (useW) { s.weaponMonsters = [...s.weaponMonsters, card]; s.weaponMaxMonster = card.rank; }
    else        s.discard = [...s.discard, card];
  }
  return s;
}
function planRoom(state, cards) {
  const weapons  = cards.filter(c => c.type === 'weapon');
  const monsters = cards.filter(c => c.type === 'monster');
  const potions  = cards.filter(c => c.type === 'potion');
  const bestUpgrade = weapons.filter(w => !state.weapon || w.rank > state.weapon.rank)
                             .sort((a,b) => b.rank - a.rank)[0] ?? null;
  const uselessWeapons = weapons.filter(w => w !== bestUpgrade);
  const effWeapon = bestUpgrade ?? state.weapon;
  const effWmax   = bestUpgrade ? 0 : state.weaponMaxMonster;
  const sortedDesc = [...monsters].sort((a,b) => b.rank - a.rank);
  const wt = new Set(); let ceiling = effWmax;
  if (effWeapon) {
    for (const m of sortedDesc) {
      if (!canUseWeapon(ceiling, m) || m.rank < MIN_RANK) continue;
      if (ceiling > 0 && m.rank < ceiling * DROP_RATIO) continue;
      wt.add(m.id); ceiling = m.rank;
    }
  }
  const order = []; if (bestUpgrade) order.push(bestUpgrade);
  let simHP = state.health, potPool = [...potions].sort((a,b) => b.rank-a.rank), potUsed = state.potionUsedThisTurn;
  function mp(d) { if (simHP-d<=0 && potPool.length>0 && !potUsed) { const p=potPool.shift(); order.push(p); simHP=Math.min(STARTING_HEALTH,simHP+p.rank); potUsed=true; } }
  for (const m of sortedDesc.filter(m => wt.has(m.id)))  { const d=effWeapon?weaponDmg(effWeapon,m):m.rank; mp(d); order.push(m); simHP-=d; }
  for (const m of sortedDesc.filter(m => !wt.has(m.id))) { mp(m.rank); order.push(m); simHP-=m.rank; }
  for (const p of potPool) order.push(p);
  for (const w of uselessWeapons) order.push(w);
  return { order, weaponTargetIds: wt };
}
function weaponBonus(s) {
  if (!s.weapon) return 0;
  if (s.weaponMaxMonster === 0) return s.weapon.rank * 1.2;
  return s.weaponMaxMonster * 0.8 + s.weapon.rank * 0.3;
}
function scoreState(s) {
  if (!s || s.health <= 0) return s ? s.health : -Infinity;
  return s.health + weaponBonus(s);
}
function applyRoomFacing(state, cards) {
  if (!cards.length) return state;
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
// Depth-3 skip selection (heuristic baseline — also used in playGameHeuristic)
function chooseBestSkip(state, room) {
  const dng = state.dungeon;
  let bestSkip = room[0], bestScore = -Infinity, bestL1HP = -Infinity;
  for (const c1 of room) {
    const s1 = applyRoomFacing(state, room.filter(c => c.id !== c1.id));
    const l1HP = s1 ? s1.health : -Infinity;
    if (!s1) continue;
    const t2 = Math.min(3, dng.length), r2 = [c1, ...dng.slice(0,t2)], s1r = {...s1,potionUsedThisTurn:false};
    if (r2.length < 4) { const sc = scoreState(applyRoomFacing(s1r,r2)); if (sc>bestScore){bestScore=sc;bestSkip=c1;bestL1HP=l1HP;} continue; }
    for (const c2 of r2) {
      const s2 = applyRoomFacing(s1r, r2.filter(c=>c.id!==c2.id));
      if (!s2) continue;
      const t3=Math.min(3,dng.length-t2), r3=[c2,...dng.slice(t2,t2+t3)], s2r={...s2,potionUsedThisTurn:false};
      if (r3.length < 4) { const sc=scoreState(applyRoomFacing(s2r,r3)); if(sc>bestScore){bestScore=sc;bestSkip=c1;bestL1HP=l1HP;} continue; }
      for (const c3 of r3) { const sc=scoreState(applyRoomFacing(s2r,r3.filter(c=>c.id!==c3.id))); if(sc>bestScore){bestScore=sc;bestSkip=c1;bestL1HP=l1HP;} }
    }
  }
  return { skip: bestSkip, projectedHP: bestL1HP };
}
function shouldAvoid(state) {
  if (state.avoidedLastRoom) return false;
  const { projectedHP } = chooseBestSkip(state, state.room);
  if (projectedHP <= 3) return true;
  const loss = state.health - projectedHP;
  if (state.health <= 10 && loss > state.health * 0.5) return true;
  return false;
}

// ── MCTS state representation ─────────────────────────────────────────────────
// A "decision state" has room filled and is ready for a choice.
// Terminal fields: gameOver:bool, won:bool

function fillRoom(s) {
  const count = Math.min(4 - s.room.length, s.dungeon.length);
  const room  = [...s.room, ...s.dungeon.slice(0, count)];
  const dungeon = s.dungeon.slice(count);
  if (room.length === 0) return { ...s, dungeon, room, gameOver: true, won: true };
  return { ...s, dungeon, room, potionUsedThisTurn: false };
}

// Actions: 'avoid', 'faceAll', or a card.id string (= skip that card)
function getActions(s) {
  if (s.gameOver) return [];
  const acts = [];
  if (!s.avoidedLastRoom) acts.push('avoid');
  if (s.room.length === 4) {
    for (const c of s.room) acts.push(c.id);
  } else {
    acts.push('faceAll');
  }
  return acts;
}

function applyMCTSAction(s, action) {
  // Use slim state (empty discard) to avoid expensive spreading in tree
  const slim = { ...s, discard: [] };

  if (action === 'avoid') {
    return fillRoom({ ...slim, dungeon: [...slim.dungeon, ...slim.room], room: [], avoidedLastRoom: true });
  }

  let toFace, carry;
  if (action === 'faceAll') {
    toFace = slim.room; carry = null;
  } else {
    carry  = slim.room.find(c => c.id === action);
    toFace = slim.room.filter(c => c.id !== action);
  }

  const s1 = applyRoomFacing(slim, toFace);
  if (!s1 || s1.health <= 0) {
    return { ...(s1 ?? slim), gameOver: true, won: false };
  }
  return fillRoom({ ...s1, room: carry ? [carry] : [], avoidedLastRoom: false });
}

// ── Fast stochastic rollout ───────────────────────────────────────────────────
// Groups remaining cards into virtual rooms of 4, skips the highest-rank monster
// in each room, and plays the rest greedily (weapon + potions).
// The deck is SHUFFLED before grouping → different result each call → variance.
function fastRollout(s) {
  if (s.gameOver) return s.won ? 1 : 0;

  const cards = shuffle([...s.dungeon, ...s.room]);
  let hp = s.health;
  let weapRank = s.weapon ? s.weapon.rank : 0;
  let wmax     = s.weaponMaxMonster;

  // Group into rooms of 4 (last group may be smaller)
  for (let i = 0; i < cards.length; i += 4) {
    const room = cards.slice(i, i + 4);

    // Skip: the highest-rank monster (or first card if no monster)
    let skipIdx = 0, skipRank = -1;
    for (let j = 0; j < room.length; j++) {
      const c = room[j];
      const r = c.type === 'monster' ? c.rank : -1;
      if (r > skipRank) { skipRank = r; skipIdx = j; }
    }
    const toFace = room.filter((_, j) => j !== skipIdx);

    let potUsed = false;

    for (const c of toFace) {
      if (c.type === 'weapon' && c.rank > weapRank) {
        weapRank = c.rank; wmax = 0;
      } else if (c.type === 'potion' && !potUsed) {
        hp = Math.min(STARTING_HEALTH, hp + c.rank);
        potUsed = true;
      } else if (c.type === 'monster') {
        const canBlock = weapRank > 0 && canUseWeapon(wmax, c) && c.rank >= MIN_RANK &&
                         (wmax === 0 || c.rank >= wmax * DROP_RATIO);
        const dmg = canBlock ? Math.max(0, c.rank - weapRank) : c.rank;
        if (hp - dmg <= 0) {
          // Use a potion from remaining room cards if available
          const potInRoom = toFace.find(p => p.type === 'potion' && !potUsed);
          if (potInRoom) { hp = Math.min(STARTING_HEALTH, hp + potInRoom.rank); potUsed = true; }
        }
        hp -= dmg;
        if (canBlock) wmax = c.rank;
        if (hp <= 0) return 0;
      }
    }
  }
  return 1;
}

// ── MCTS core ─────────────────────────────────────────────────────────────────
function mcts(state, iters) {
  // Nodes as plain objects for speed
  const root = { state, action: null, parent: null, children: [], visits: 0, wins: 0,
                  untried: getActions(state) };

  const ucb = (n) => n.visits === 0 ? Infinity
    : n.wins / n.visits + UCB_C * Math.sqrt(Math.log(n.parent.visits) / n.visits);

  for (let i = 0; i < iters; i++) {
    // SELECT
    let node = root;
    while (!node.state.gameOver && node.untried.length === 0 && node.children.length > 0) {
      node = node.children.reduce((b, c) => ucb(c) > ucb(b) ? c : b);
    }

    // EXPAND
    if (!node.state.gameOver && node.untried.length > 0) {
      const idx = Math.floor(Math.random() * node.untried.length);
      const action = node.untried.splice(idx, 1)[0];
      const child = { state: applyMCTSAction(node.state, action), action,
                      parent: node, children: [], visits: 0, wins: 0,
                      untried: getActions(applyMCTSAction(node.state, action)) };
      // Avoid computing applyMCTSAction twice:
      child.untried = getActions(child.state);
      node.children.push(child);
      node = child;
    }

    // SIMULATE
    const result = fastRollout(node.state);

    // BACKPROPAGATE
    for (let n = node; n !== null; n = n.parent) { n.visits++; n.wins += result; }
  }

  if (root.children.length === 0) return getActions(state)[0] ?? null;
  // Return most-visited child's action
  return root.children.reduce((b, c) => c.visits > b.visits ? c : b).action;
}

// ── Play one game (MCTS decisions) ───────────────────────────────────────────
function playGameMCTS() {
  const dungeon = shuffle(buildDeck());
  let s = fillRoom({
    dungeon, room: [], discard: [],
    weapon: null, weaponMonsters: [], weaponMaxMonster: 0,
    health: STARTING_HEALTH, potionUsedThisTurn: false, avoidedLastRoom: false,
  });
  let avoids = 0, rooms = 0;

  while (!s.gameOver) {
    rooms++;
    const action = mcts(s, MCTS_ITER);
    if (!action) break;
    if (action === 'avoid') avoids++;
    s = applyMCTSAction(s, action);
  }

  const score = calcScore(s.health, s.dungeon ?? []);
  return { won: s.won ?? false, score, health: s.health, avoids, rooms };
}

// ── Play one game (heuristic decisions, for comparison) ──────────────────────
function playGameHeuristic() {
  const dungeon = shuffle(buildDeck());
  let s = {
    dungeon, room: [], discard: [],
    weapon: null, weaponMonsters: [], weaponMaxMonster: 0,
    health: STARTING_HEALTH, potionUsedThisTurn: false, avoidedLastRoom: false,
  };
  let avoids = 0, rooms = 0;

  while (true) {
    const count = Math.min(4 - s.room.length, s.dungeon.length);
    s.room    = [...s.room, ...s.dungeon.slice(0, count)];
    s.dungeon = s.dungeon.slice(count);
    s.potionUsedThisTurn = false;
    if (!s.room.length) break;
    rooms++;

    if (shouldAvoid(s)) {
      s.dungeon = [...s.dungeon, ...s.room]; s.room = []; s.avoidedLastRoom = true; avoids++;
      continue;
    }
    s.avoidedLastRoom = false;
    let carryover = null, toFace = [...s.room];
    if (s.room.length === 4) {
      const { skip } = chooseBestSkip(s, s.room);
      carryover = skip; toFace = s.room.filter(c => c.id !== skip.id);
    }
    const { order, weaponTargetIds } = planRoom(s, toFace);
    for (const card of order) {
      s = applyCard(s, card, card.type === 'monster' && !weaponTargetIds.has(card.id));
      if (s.health <= 0) return { won: false, score: calcScore(s.health, s.dungeon), health: s.health, avoids, rooms };
    }
    s.room = carryover ? [carryover] : [];
    if (!s.dungeon.length && !s.room.length) return { won: true, score: s.health, health: s.health, avoids, rooms };
  }
  return { won: s.health > 0, score: calcScore(s.health, s.dungeon), health: s.health, avoids, rooms };
}

function rs(c) { return `${({11:'J',12:'Q',13:'K',14:'A'})[c.rank]??c.rank}${c.suit[0].toUpperCase()}`; }

// ── Run ───────────────────────────────────────────────────────────────────────
const N = 1000;

console.log(`Running ${N} games with MCTS (${MCTS_ITER} iterations/decision)...`);
const t0 = Date.now();
const mResults = [];
for (let i = 0; i < N; i++) {
  mResults.push(playGameMCTS());
  if ((i+1) % 100 === 0) process.stdout.write(`  ${i+1}/${N} (${((Date.now()-t0)/1000).toFixed(0)}s)\n`);
}
const mctsDone = Date.now();

console.log(`\nRunning ${N} games with heuristic (depth-3) for comparison...`);
const hResults = [];
for (let i = 0; i < N; i++) hResults.push(playGameHeuristic());
const hDone = Date.now();

function report(label, results, ms) {
  const wins = results.filter(r => r.won).length;
  const scores = results.map(r => r.score);
  const avg = scores.reduce((a,b)=>a+b,0)/results.length;
  const avoidAvg = results.map(r=>r.avoids).reduce((a,b)=>a+b,0)/results.length;
  console.log(`\n=== ${label} — ${results.length} games  (${(ms/1000).toFixed(1)}s) ===`);
  console.log(`Wins:            ${wins} / ${results.length}  (${(wins/results.length*100).toFixed(2)}%)`);
  console.log(`Avg score:       ${avg.toFixed(1)}`);
  console.log(`Best / Worst:    ${Math.max(...scores)} / ${Math.min(...scores)}`);
  console.log(`Avg final HP:    ${(results.map(r=>r.health).reduce((a,b)=>a+b,0)/results.length).toFixed(1)}`);
  console.log(`Avg avoids/game: ${avoidAvg.toFixed(1)}`);
  const bc = {};
  for (const r of results) {
    const b = r.won ? 'win' : r.score>=-5?'near miss (≥-5)':r.score>=-20?'close loss (≥-20)':r.score>=-50?'loss (-21 to -50)':'heavy loss';
    bc[b] = (bc[b]||0)+1;
  }
  console.log('Outcome breakdown:');
  for (const [k,v] of Object.entries(bc)) if (v) console.log(`  ${k.padEnd(24)}: ${v}`);
}

report(`MCTS (${MCTS_ITER} iter/decision)`, mResults, mctsDone - t0);
report('Heuristic (depth-3)',               hResults, hDone - mctsDone);
