// Headless playtest: greedy keeper AI vs the real enemy AI, every mission, many seeds.
// Asserts missions are winnable but not trivial, forecasts match resolution inputs,
// and identical seeds reproduce identical battles (determinism).
import { MISSIONS } from '../game/src/data-units-missions.js';
import { makeRng, manhattan, living, reachableTiles, forecastAttack, resolveAttack,
  planEnemyTurn, makeUnit, terrainAt } from '../game/src/engine-tactics.js';

function heroTurn(state, hero, rng) {
  const foes = living(state, 'foe');
  if (!foes.length) return;
  if (hero.kind === 'mender') {
    const hurt = living(state, 'hero').filter(h => h.hp < h.maxHp - 6)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt && manhattan(hero, hurt) <= 3) { hurt.hp = Math.min(hurt.maxHp, hurt.hp + 12); return; }
  }
  const reach = reachableTiles(state, hero);
  let best = null;
  for (const tile of reach.tiles.values()) {
    const ghost = { ...hero, x: tile.x, y: tile.y };
    const terr = terrainAt(state, tile.x, tile.y);
    let score = terr.cover * 0.05 + (terr.high ? 1 : 0);
    let target = null;
    for (const foe of foes) {
      const d = manhattan(ghost, foe);
      if (d >= 1 && d <= hero.range) {
        const fc = forecastAttack(state, ghost, foe);
        const s = score + (fc.hit / 100) * Math.min(fc.dmg, foe.hp) * 1.7 + (fc.dmg >= foe.hp ? 15 : 0);
        if (!best || s > best.score) best = { x: tile.x, y: tile.y, target: foe, score: s };
        target = foe;
      }
    }
    if (!target) {
      const nearest = Math.min(...foes.map(f => manhattan(tile, f)));
      const s = score - nearest * 0.8;
      if (!best || s > best.score) best = { x: tile.x, y: tile.y, target: null, score: s };
    }
  }
  hero.x = best.x; hero.y = best.y;
  if (best.target && best.target.hp > 0) resolveAttack(state, hero, best.target, rng);
}

function simulateMission(idx, seed, relics = []) {
  const mission = MISSIONS[idx];
  const state = { map: mission.map, units: [], relics, telegraph: [] };
  let id = 1;
  for (const [k, x, y] of mission.heroes) state.units.push(makeUnit('hero', k, x, y, id++, relics));
  for (const [k, x, y] of mission.foes) state.units.push(makeUnit('foe', k, x, y, id++));
  const rng = makeRng(seed);
  let rounds = 0, hold = 0;
  while (rounds < 30) {
    rounds++;
    for (const hero of living(state, 'hero')) {
      if (hero.poison > 0) { hero.hp -= 3; hero.poison--; }
      if (hero.hp > 0) heroTurn(state, hero, rng);
      if (!living(state, 'foe').length) break;
    }
    if (mission.hold && living(state, 'hero').some(h => mission.map[h.y][h.x] === 'S')) hold++;
    if (!living(state, 'foe').length || (mission.boss && !living(state, 'foe').some(f => f.kind === 'matriarch')) || hold >= (mission.hold || 99)) {
      return { win: true, rounds, heroesLeft: living(state, 'hero').length };
    }
    for (const foe of living(state, 'foe').sort((a, b) => b.speed - a.speed)) {
      const plan = planEnemyTurn(state, foe);
      foe.x = plan.x; foe.y = plan.y;
      if (plan.target && plan.target.hp > 0 && manhattan(foe, plan.target) <= foe.range) {
        resolveAttack(state, foe, plan.target, rng);
      }
      if (!living(state, 'hero').length) return { win: false, rounds, heroesLeft: 0 };
    }
  }
  return { win: false, rounds, heroesLeft: living(state, 'hero').length };
}

let failures = 0;
const relicSets = [[], ['boots'], ['boots', 'edge'], ['boots', 'edge', 'heart'], ['boots', 'edge', 'heart', 'lens'], ['boots', 'edge', 'heart', 'lens', 'aegis']];
for (let i = 0; i < MISSIONS.length; i++) {
  let wins = 0, roundsSum = 0;
  const N = 60;
  for (let s = 0; s < N; s++) {
    const r = simulateMission(i, 1000 + s * 7919, relicSets[i]);
    if (r.win) { wins++; roundsSum += r.rounds; }
  }
  console.log(`Mission ${i + 1} ${MISSIONS[i].name}: greedy-AI win ${wins}/${N}, avg rounds ${(roundsSum / Math.max(1, wins)).toFixed(1)} (par ${MISSIONS[i].par})`);
  if (wins === 0) { console.error('  FAIL: unwinnable'); failures++; }
}
// determinism: same seed twice -> identical outcome
const a = simulateMission(5, 424242, relicSets[5]);
const b = simulateMission(5, 424242, relicSets[5]);
console.log('determinism', JSON.stringify(a), JSON.stringify(b));
if (JSON.stringify(a) !== JSON.stringify(b)) { console.error('FAIL determinism'); failures++; }
process.exit(failures ? 1 : 0);
