// Prism Orchard — pure tactics engine: seeded RNG, pathfinding, exact forecasts, enemy AI.
// No DOM here, so the same code is playtested headlessly in tests/simulate.mjs.
import { TERRAIN, HERO_CLASSES, ENEMY_KINDS } from './data-units-missions.js';

export const COLS = 10, ROWS = 8;
export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function nextRandom() {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}
export function unitAt(state, x, y) {
  return state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function living(state, side) {
  return state.units.filter(u => u.hp > 0 && (!side || u.side === side));
}

// Dijkstra over terrain costs; occupied tiles block, allies may be passed through.
export function reachableTiles(state, unit) {
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = queue.shift();
    if (d > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const cost = terrainAt(state, nx, ny).cost;
      if (cost >= 99) continue;
      const occ = unitAt(state, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const nd = d + cost;
      if (nd > unit.move) continue;
      if (nd < (dist.get(key(nx, ny)) ?? 1e9)) {
        dist.set(key(nx, ny), nd);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nd, nx, ny]);
      }
    }
  }
  const out = new Map();
  for (const [k, d] of dist) {
    const [x, y] = k.split(',').map(Number);
    if (unitAt(state, x, y) && !(x === unit.x && y === unit.y)) continue;
    out.set(k, { x, y, cost: d });
  }
  return { tiles: out, prev };
}

export function pathTo(reach, unit, tx, ty) {
  const path = [];
  let k = key(tx, ty);
  if (!reach.tiles.has(k)) return path;
  while (k && k !== key(unit.x, unit.y)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = reach.prev.get(k);
  }
  return path;
}

export function isFlanking(state, attacker, defender) {
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  if (Math.abs(defender.x - attacker.x) + Math.abs(defender.y - attacker.y) !== 1) {
    // Ranged flank: an ally adjacent to the defender on the far side still counts.
    return living(state, attacker.side).some(u => u !== attacker &&
      Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1 &&
      Math.sign(u.x - defender.x) === Math.sign(defender.x - attacker.x) &&
      Math.sign(u.y - defender.y) === Math.sign(defender.y - attacker.y));
  }
  const ally = unitAt(state, defender.x + dx, defender.y + dy);
  return !!(ally && ally.side === attacker.side && ally !== attacker);
}

// The exact forecast the panel shows — and the exact numbers resolveAttack rolls against.
export function forecastAttack(state, attacker, defender, opts = {}) {
  const atkTerrain = terrainAt(state, attacker.x, attacker.y);
  const defTerrain = terrainAt(state, defender.x, defender.y);
  const flank = isFlanking(state, attacker, defender);
  const reasons = [];
  let hit = 90;
  if (defTerrain.cover) { hit -= defTerrain.cover; reasons.push(`${defTerrain.name} cover −${defTerrain.cover}%`); }
  if (atkTerrain.high && !defTerrain.high) { hit += 10; reasons.push('high ground +10%'); }
  if (defTerrain.high && !atkTerrain.high) { hit -= 10; reasons.push('target on high ground −10%'); }
  if (flank) { hit += 15; reasons.push('flanking +15%'); }
  hit = Math.max(35, Math.min(100, hit));
  let dmg = attacker.dmg + (opts.bonusDmg || 0);
  if (flank) { dmg += state.relics.includes('crit') ? 4 : 2; reasons.push('flank damage'); }
  if (atkTerrain.high) { dmg += 1; reasons.push('high ground +1 dmg'); }
  const armor = defender.armor + (defender.aegisArmor || 0);
  dmg = Math.max(1, dmg - armor - (defTerrain.cover ? 2 : 0));
  if (armor) reasons.push(`armor −${armor}`);
  if (defTerrain.cover) reasons.push('cover −2 dmg');
  let crit = 10 + (flank ? (state.relics.includes('crit') ? 30 : 15) : 0);
  const shield = defender.shield || 0;
  const lethal = dmg + Math.ceil(dmg / 2) >= defender.hp + shield && dmg >= defender.hp + shield;
  let counter = null;
  const dist = manhattan(attacker, defender);
  if (!opts.noCounter && defender.hp > dmg && dist <= defender.range && dist >= 1) {
    counter = { dmg: Math.max(1, Math.ceil(defender.dmg / 2) - attacker.armor), hit: 80 };
  }
  return { hit, dmg, crit, critDmg: dmg + Math.ceil(dmg / 2), flank, reasons, counter, lethal, shield };
}

export function applyDamage(state, target, amount, events, label) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
    if (absorbed) events.push({ type: 'shield', unit: target, amount: absorbed });
  }
  target.hp = Math.max(0, target.hp - left);
  events.push({ type: 'damage', unit: target, amount, label: label || '' });
  if (target.hp <= 0) events.push({ type: 'death', unit: target });
  return left;
}

export function resolveAttack(state, attacker, defender, rng, opts = {}) {
  const events = [];
  const fc = forecastAttack(state, attacker, defender, opts);
  const roll = Math.floor(rng() * 100);
  if (roll >= fc.hit) {
    events.push({ type: 'miss', unit: defender, why: fc.reasons.join(', ') || 'clean dodge' });
    return { events, hit: false, forecast: fc };
  }
  const crit = rng() * 100 < fc.crit;
  const dmg = crit ? fc.critDmg : fc.dmg;
  applyDamage(state, defender, dmg, events, crit ? 'CRIT' : '');
  if (attacker.kind === 'stinger' && defender.hp > 0) {
    defender.poison = Math.max(defender.poison || 0, 2);
    events.push({ type: 'poison', unit: defender });
  }
  if (attacker.kind === 'spitter' || attacker.kind === 'sapper') {
    for (const u of living(state, defender.side)) {
      if (u !== defender && manhattan(u, defender) === 1) applyDamage(state, u, Math.ceil(dmg / 2), events, 'splash');
    }
  }
  if (fc.counter && defender.hp > 0 && attacker.hp > 0) {
    if (rng() * 100 < fc.counter.hit) applyDamage(state, attacker, fc.counter.dmg, events, 'counter');
    else events.push({ type: 'miss', unit: attacker, why: 'counter missed' });
  }
  return { events, hit: true, crit, forecast: fc };
}

// Enemy intent: where each foe wants to strike next, shown to the player as telegraphs.
export function enemyIntent(state, foe) {
  const heroes = living(state, 'hero');
  if (!heroes.length) return null;
  let best = null;
  for (const h of heroes) {
    const d = manhattan(foe, h);
    const score = d - (h.hp <= foe.dmg ? 4 : 0) - (h.kind === 'mender' ? 1.5 : 0);
    if (!best || score < best.score) best = { target: h, score, dist: d };
  }
  return best;
}

// Scoring AI: evaluates every reachable tile × every target in range, picks the best trade.
// Values kills, damage, cover, high ground, and not standing in the heroes' danger zone.
export function planEnemyTurn(state, foe) {
  const reach = reachableTiles(state, foe);
  const heroes = living(state, 'hero');
  let best = { x: foe.x, y: foe.y, target: null, score: -1e9 };
  const danger = dangerZone(state, 'hero');
  for (const tile of reach.tiles.values()) {
    const ghost = { ...foe, x: tile.x, y: tile.y };
    const terr = terrainAt(state, tile.x, tile.y);
    let base = terr.cover * 0.06 + (terr.high ? 1.2 : 0) - (danger.has(key(tile.x, tile.y)) ? 2.2 : 0);
    const intent = enemyIntent(state, foe);
    if (intent) base -= manhattan(tile, intent.target) * 0.55;
    let acted = false;
    for (const h of heroes) {
      const d = manhattan(ghost, h);
      if (d < 1 || d > foe.range) continue;
      acted = true;
      const fc = forecastAttack(state, ghost, h);
      let score = base + (fc.hit / 100) * Math.min(fc.dmg, h.hp + (h.shield || 0)) * 1.6;
      if (fc.dmg >= h.hp + (h.shield || 0)) score += 14;
      if (h.kind === 'mender') score += 2;
      if (fc.counter) score -= fc.counter.dmg * 0.7;
      if (score > best.score) best = { x: tile.x, y: tile.y, target: h, score };
    }
    if (!acted && base > best.score) best = { x: tile.x, y: tile.y, target: null, score: base };
  }
  return best;
}

export function dangerZone(state, side) {
  const zone = new Set();
  for (const u of living(state, side)) {
    const reach = reachableTiles(state, u);
    for (const t of reach.tiles.values()) {
      for (let dx = -u.range; dx <= u.range; dx++) {
        for (let dy = -u.range; dy <= u.range; dy++) {
          if (Math.abs(dx) + Math.abs(dy) > u.range || (dx === 0 && dy === 0)) continue;
          if (inBounds(t.x + dx, t.y + dy)) zone.add(key(t.x + dx, t.y + dy));
        }
      }
    }
  }
  return zone;
}

export function makeUnit(side, kind, x, y, id, relics = [], difficulty = 1) {
  const base = side === 'hero' ? HERO_CLASSES[kind] : ENEMY_KINDS[kind];
  const u = { id, side, kind, x, y, name: base.name, icon: base.icon, color: base.color,
    hp: base.hp, maxHp: base.hp, move: base.move, range: base.range, dmg: base.dmg,
    armor: base.armor, speed: base.speed, acted: false, moved: false, cooldown: 0,
    poison: 0, shield: 0, aegisArmor: 0, stunned: false };
  if (side === 'hero') {
    if (relics.includes('boots')) u.move += 1;
    if (relics.includes('lens') && ['archer', 'sapper', 'mender'].includes(kind)) u.range += 1;
    if (relics.includes('heart')) { u.maxHp += 6; u.hp += 6; }
    if (relics.includes('edge')) u.dmg += 2;
    if (relics.includes('aegis')) u.armor += 1;
  } else if (difficulty !== 1) {
    u.hp = u.maxHp = Math.round(base.hp * difficulty);
    u.dmg = Math.round(base.dmg * (0.85 + difficulty * 0.15));
  }
  return u;
}

export function turnOrder(state) {
  return living(state).slice().sort((a, b) => b.speed - a.speed || (a.side === 'hero' ? -1 : 1));
}
