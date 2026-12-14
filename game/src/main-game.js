// Prism Orchard — game flow: campaign, draft, skirmish, endless; input; enemy phase; panels.
import { MISSIONS, RELICS, HERO_CLASSES, ENEMY_KINDS } from './data-units-missions.js';
import { COLS, ROWS, key, manhattan, makeRng, terrainAt, unitAt, living, reachableTiles, pathTo,
  forecastAttack, resolveAttack, applyDamage, planEnemyTurn, dangerZone, makeUnit, turnOrder } from './engine-tactics.js';
import { drawBoard, TILE } from './render-board.js';
import { sfx } from './audio-synth.js';

const $ = id => document.getElementById(id);
const canvas = $('board'), ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

let G = null; // whole game state
let view = { phase: 'player', selected: null, moveTiles: null, attackTiles: null, path: null,
  cursor: { x: 1, y: 3 }, danger: null, floaters: [], state: null };
let mode = 'move'; // move | attack | ability
let hover = null;
let undoSnapshot = null;
let busy = false;
let progress = loadProgress();

function loadProgress() {
  try { return JSON.parse(localStorage.getItem('prism-orchard') || '{}'); } catch { return {}; }
}
function saveProgress() {
  try { localStorage.setItem('prism-orchard', JSON.stringify(progress)); } catch { /* private mode */ }
}

function newBattle(missionIdx, opts = {}) {
  const mission = opts.mission || MISSIONS[missionIdx];
  const seed = opts.seed || (1234567 + missionIdx * 99991 + (opts.wave || 0) * 31337);
  const state = {
    missionIdx, mission, map: mission.map, units: [], round: 1, holdCount: 0,
    relics: opts.relics || [], telegraph: [], bossSummoned: false,
    mode: opts.mode || 'campaign', wave: opts.wave || 0,
    difficulty: opts.difficulty || 1, rng: makeRng(seed), seed,
  };
  let id = 1;
  for (const [kind, x, y] of mission.heroes) state.units.push(makeUnit('hero', kind, x, y, id++, state.relics));
  for (const [kind, x, y] of mission.foes) state.units.push(makeUnit('foe', kind, x, y, id++, [], state.difficulty));
  G = state;
  view = { phase: 'player', selected: null, moveTiles: null, attackTiles: null, path: null,
    cursor: { x: mission.heroes[0][1], y: mission.heroes[0][2] }, danger: null, floaters: [], state };
  mode = 'move'; undoSnapshot = null; busy = false;
  logLines.length = 0;
  log(mission.intro);
  log(`Objective: ${mission.objective}.`);
  $('overlay').className = ''; $('overlay').innerHTML = '';
  selectUnit(living(G, 'hero')[0]);
  refreshPanels();
}

const logLines = [];
function log(text) {
  logLines.unshift(text);
  if (logLines.length > 7) logLines.pop();
  $('log').innerHTML = logLines.map(l => `<div>${l}</div>`).join('');
}

function floater(unit, text, color) {
  view.floaters.push({ x: unit.x, y: unit.y, text, color, born: performance.now() });
}

function selectUnit(u) {
  view.selected = u;
  mode = 'move';
  updateOverlays();
  refreshPanels();
}

function attackTilesFor(u, ability) {
  const range = ability && u.kind === 'mender' ? 3 : u.range;
  const tiles = [];
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= 1 && d <= range) tiles.push({ x, y });
  }
  return tiles;
}

function updateOverlays() {
  const u = view.selected;
  view.moveTiles = null; view.attackTiles = null; view.path = null;
  if (u && u.side === 'hero' && view.phase === 'player' && !busy) {
    if (!u.moved && !u.acted) view.moveTiles = reachableTiles(G, u).tiles;
    if ((mode === 'attack' || mode === 'ability') && !u.acted) view.attackTiles = attackTilesFor(u, mode === 'ability');
  }
  if (view.dangerOn) view.danger = dangerZone(G, 'foe'); else view.danger = null;
}

function refreshPanels() {
  if (!G) return;
  const m = G.mission;
  $('mission-label').textContent = G.mode === 'endless' ? `Endless · Wave ${G.wave + 1}`
    : G.mode === 'skirmish' ? 'Skirmish · seeded orchard'
    : `Mission ${G.missionIdx + 1}/6 · ${m.name}`;
  $('round-label').textContent = `Round ${G.round}` + (m.hold ? ` · Bell ${G.holdCount}/${m.hold}` : '');
  $('objective').innerHTML = `<b>🎯 ${m.objective}</b><br>` +
    `Keepers ${living(G, 'hero').length} · Foes ${living(G, 'foe').length}` +
    (G.relics.length ? `<br>Relics: ${G.relics.map(id => RELICS.find(r => r.id === id)?.icon || '').join(' ')}` : '') +
    `<br><span style="color:#b7a6e8">Par ${m.par} rounds for ★★★</span>`;
  // turn-order rail
  $('turn-rail').innerHTML = turnOrder(G).map(u =>
    `<div class="rail-chip ${u.side} ${u.acted && u.side === 'hero' ? 'done' : ''} ${u === view.selected ? 'active' : ''}" title="${u.name} · speed ${u.speed}">${u.icon}</div>`).join('');
  const u = hover && unitAt(G, hover.x, hover.y) ? unitAt(G, hover.x, hover.y) : view.selected;
  if (u) {
    const cls = u.side === 'hero' ? HERO_CLASSES[u.kind] : ENEMY_KINDS[u.kind];
    const terr = terrainAt(G, u.x, u.y);
    $('unit-card').innerHTML =
      `<span class="uname" style="color:${u.color}">${u.icon} ${u.name}</span> <span class="uclass">${u.side === 'hero' ? cls.weapon : 'enemy'} · ${terr.name}</span>` +
      `<div class="hpbar"><div class="hpfill ${u.hp / u.maxHp < 0.4 ? 'low' : ''}" style="width:${u.hp / u.maxHp * 100}%"></div></div>` +
      `<div class="stat-row"><span>HP <b>${u.hp}/${u.maxHp}</b></span><span>Move <b>${u.move}</b></span><span>Range <b>${u.range}</b></span>` +
      `<span>Dmg <b>${u.dmg}</b></span><span>Armor <b>${u.armor + (u.aegisArmor || 0)}</b></span>` +
      (u.shield ? `<span>Shield <b>${u.shield}</b></span>` : '') + (u.poison ? `<span>☠ <b>${u.poison}</b></span>` : '') + `</div>` +
      `<div class="ability-line">${u.side === 'hero' ? '✦ ' + cls.abilityText + (u.cooldown ? ` <b>(ready in ${u.cooldown})</b>` : ' <b>(ready)</b>') : cls.note}</div>`;
  }
  refreshForecast();
  const sel = view.selected;
  const canAct = sel && sel.side === 'hero' && !sel.acted && view.phase === 'player' && !busy;
  $('btn-attack').disabled = !canAct;
  $('btn-ability').disabled = !canAct || sel.cooldown > 0;
  $('btn-ability').textContent = sel && sel.side === 'hero' ? `✦ ${HERO_CLASSES[sel.kind].ability}` : '✦ Ability';
  $('btn-wait').disabled = !canAct;
  $('btn-undo').disabled = !undoSnapshot || busy;
  $('btn-end').disabled = view.phase !== 'player' || busy;
  $('btn-attack').className = mode === 'attack' ? 'armed' : '';
  $('btn-ability').className = mode === 'ability' ? 'armed' : '';
}

function refreshForecast() {
  const u = view.selected;
  const target = hover ? unitAt(G, hover.x, hover.y) : null;
  const box = $('forecast');
  if (u && target && target.side !== u.side && manhattan(u, target) <= u.range && manhattan(u, target) >= 1 && !u.acted) {
    const fc = forecastAttack(G, u, target);
    box.innerHTML = `<div class="ftitle">⚔ FORECAST — ${u.name} → ${target.name}</div>` +
      `<span class="big">${fc.hit}% hit · ${fc.dmg} dmg</span> · crit ${fc.crit}% (${fc.critDmg})` +
      (fc.lethal ? ' <span class="kill">☠ LETHAL</span>' : '') +
      (fc.shield ? `<br>Shield absorbs ${Math.min(fc.shield, fc.dmg)} first.` : '') +
      `<br>${fc.counter ? `Counter: ${fc.counter.hit}% for ${fc.counter.dmg} dmg.` : 'No counterattack.'}` +
      `<br><span class="why">${fc.reasons.length ? fc.reasons.join(' · ') : 'clean shot, no modifiers'} — exact numbers, no hidden rolls.</span>`;
  } else if (u && target && target.side === u.side && u.kind === 'mender' && mode === 'ability') {
    box.innerHTML = `<div class="ftitle">✚ BLOOM MEND — ${target.name}</div><span class="big">Heal 12 HP</span> and cleanse poison/stun.`;
  } else if (u && u.side === 'hero') {
    const terr = hover ? terrainAt(G, hover.x, hover.y) : null;
    box.innerHTML = `<div class="ftitle">◎ ${u.name} — ${u.acted ? 'done this round' : u.moved ? 'now attack, use an ability, or wait' : 'blue tiles are reachable'}</div>` +
      (terr ? `${terr.name}: move cost ${terr.cost >= 99 ? 'impassable' : terr.cost}${terr.cover ? `, cover −${terr.cover}% to be hit` : ''}${terr.high ? ', high ground +10% hit +1 dmg' : ''}.` : '') +
      `<br><span class="why">Hover a foe in range for the exact forecast. Dashed lines show enemy intent; D shows the danger zone.</span>`;
  } else {
    box.innerHTML = `<div class="ftitle">◎ Select a keeper</div><span class="why">Teal rings are your keepers, magenta rings are foes. ! marks enemy intent.</span>`;
  }
}

function snapshotForUndo(u) {
  undoSnapshot = { unit: u, x: u.x, y: u.y, moved: u.moved };
}

function doMove(u, tx, ty) {
  snapshotForUndo(u);
  u.x = tx; u.y = ty; u.moved = true;
  sfx.move();
  log(`${u.name} moves to ${terrainAt(G, tx, ty).name}.`);
  mode = 'attack';
  updateOverlays(); refreshPanels();
}

function showEvents(events, attacker) {
  for (const e of events) {
    if (e.type === 'damage') { floater(e.unit, `-${e.amount}${e.label ? ' ' + e.label : ''}`, e.label === 'CRIT' ? '#ffe066' : '#ff8787'); }
    if (e.type === 'miss') { floater(e.unit, 'MISS', '#cdbcf5'); log(`Miss — ${e.why}.`); sfx.miss(); }
    if (e.type === 'shield') floater(e.unit, `⛨-${e.amount}`, '#a5d8ff');
    if (e.type === 'poison') { floater(e.unit, '☠ POISON', '#8ce99a'); log(`${e.unit.name} is poisoned.`); }
    if (e.type === 'death') { floater(e.unit, '� Shattered', '#fff'); log(`${e.unit.name} shatters into light.`); sfx.death(); }
  }
  if (events.some(e => e.type === 'damage' && e.label === 'CRIT')) sfx.crit();
  else if (events.some(e => e.type === 'damage')) sfx.hit();
}

function finishAction(u) {
  u.acted = true; u.moved = true;
  undoSnapshot = null;
  mode = 'move';
  const next = living(G, 'hero').find(h => !h.acted);
  if (next) selectUnit(next); else { updateOverlays(); refreshPanels(); }
  checkEnd();
}

function doAttack(u, target, ability) {
  const events = [];
  if (ability) {
    const cd = Math.max(1, { lancer: 2, archer: 3, warden: 3, sapper: 3, mender: 2 }[u.kind] - (G.relics.includes('swift') ? 1 : 0));
    u.cooldown = cd;
    if (u.kind === 'mender') {
      const healed = Math.min(12, target.maxHp - target.hp);
      target.hp += healed; target.poison = 0; target.stunned = false;
      floater(target, `+${healed} ✚`, '#8ce99a'); sfx.heal();
      log(`${u.name} mends ${target.name} for ${healed} and cleanses them.`);
      finishAction(u); return;
    }
    if (u.kind === 'warden') {
      target.shield += 10; target.aegisArmor = 2;
      floater(target, '⛨ +10', '#a5d8ff'); sfx.bell();
      log(`${u.name} blooms an aegis over ${target.name}: +10 shield, +2 armor.`);
      finishAction(u); return;
    }
    const res = resolveAttack(G, u, target, G.rng);
    events.push(...res.events);
    if (res.hit && u.kind === 'lancer' && target.hp > 0) {
      const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
      const nx = target.x + dx, ny = target.y + dy;
      const blocked = nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || terrainAt(G, nx, ny).cost >= 99 || unitAt(G, nx, ny);
      if (blocked) { applyDamage(G, target, 4, events, 'SLAM'); log(`${target.name} slams into what is behind it: +4.`); }
      else { target.x = nx; target.y = ny; log(`${u.name} shoves ${target.name} back a tile.`); }
    }
    if (res.hit && u.kind === 'archer') {
      const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
      const behind = unitAt(G, target.x + dx, target.y + dy);
      if (behind && behind.side === 'foe') { applyDamage(G, behind, Math.ceil(u.dmg / 2), events, 'pierce'); log(`The volley pierces through into ${behind.name}.`); }
    }
    if (u.kind === 'sapper') {
      for (const foe of living(G, 'foe')) {
        if (foe !== target && Math.abs(foe.x - target.x) <= 1 && Math.abs(foe.y - target.y) <= 1) {
          applyDamage(G, foe, Math.ceil(u.dmg / 2), events, 'cluster');
        }
      }
      log(`${u.name}'s cluster bomb bursts over the 3×3.`);
    }
  } else {
    const res = resolveAttack(G, u, target, G.rng);
    events.push(...res.events);
    log(res.hit ? `${u.name} hits ${target.name} for ${res.forecast.dmg}${res.crit ? ' (crit!)' : ''}.`
      : `${u.name} misses ${target.name} (${res.forecast.hit}% shot).`);
  }
  showEvents(events, u);
  finishAction(u);
}

function onTileClick(x, y) {
  if (!G || busy || view.phase !== 'player') return;
  const clicked = unitAt(G, x, y);
  const u = view.selected;
  if (u && u.side === 'hero' && !u.acted) {
    if (mode === 'move' && !u.moved && view.moveTiles && view.moveTiles.has(key(x, y)) && !(x === u.x && y === u.y)) {
      doMove(u, x, y); return;
    }
    if ((mode === 'attack' || mode === 'ability') && clicked) {
      const d = manhattan(u, clicked);
      if (mode === 'ability' && u.kind === 'mender' && clicked.side === 'hero' && d <= 3) { doAttack(u, clicked, true); return; }
      if (mode === 'ability' && u.kind === 'warden' && clicked.side === 'hero' && d <= 1) { doAttack(u, clicked, true); return; }
      if (clicked.side === 'foe' && d >= 1 && d <= u.range) { doAttack(u, clicked, mode === 'ability'); return; }
    }
  }
  if (clicked) { selectUnit(clicked); sfx.select(); }
}

async function endTurn() {
  if (busy || view.phase !== 'player') return;
  busy = true; view.phase = 'enemy';
  view.moveTiles = null; view.attackTiles = null;
  refreshPanels();
  await wait(450);
  // Boss telegraph from last round resolves first.
  if (G.telegraph.length) {
    const events = [];
    for (const t of G.telegraph) {
      const victim = unitAt(G, t.x, t.y);
      if (victim && victim.side === 'hero') applyDamage(G, victim, 12, events, 'SLAM');
    }
    if (events.length) { log('The Matriarch’s telegraphed slam lands!'); showEvents(events); }
    else log('The telegraphed slam cracks empty crystal — well dodged.');
    G.telegraph = [];
    await wait(550);
  }
  const foes = living(G, 'foe').sort((a, b) => b.speed - a.speed);
  for (const foe of foes) {
    if (foe.hp <= 0 || !living(G, 'hero').length) continue;
    if (foe.stunned) { foe.stunned = false; log(`${foe.name} is stunned and loses its turn.`); continue; }
    const plan = planEnemyTurn(G, foe);
    if (plan.x !== foe.x || plan.y !== foe.y) {
      foe.x = plan.x; foe.y = plan.y; sfx.move();
      refreshPanels(); await wait(340);
    }
    if (plan.target && plan.target.hp > 0 && manhattan(foe, plan.target) <= foe.range) {
      const res = resolveAttack(G, foe, plan.target, G.rng);
      log(res.hit ? `${foe.name} hits ${plan.target.name}.` : `${foe.name} misses ${plan.target.name}.`);
      showEvents(res.events, foe);
      if (foe.kind === 'brute') {
        const ev = [];
        for (const h of living(G, 'hero')) if (h !== plan.target && manhattan(h, foe) === 1) applyDamage(G, h, 3, ev, 'shake');
        if (ev.length) { log('The brute’s slam shakes adjacent keepers.'); showEvents(ev); }
      }
      refreshPanels(); await wait(480);
    }
    if (checkEnd()) return;
  }
  // Boss: telegraph next slam + summon at half health.
  const boss = living(G, 'foe').find(f => f.kind === 'matriarch');
  if (boss) {
    const heroes = living(G, 'hero');
    if (heroes.length) {
      const anchor = heroes.slice().sort((a, b) => manhattan(boss, a) - manhattan(boss, b))[0];
      G.telegraph = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const x = anchor.x + dx, y = anchor.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) G.telegraph.push({ x, y });
      }
      log('⚠ The Matriarch marks a 3×3 crystal slam — move off the pink tiles!');
      sfx.bell();
    }
    if (!G.bossSummoned && boss.hp <= boss.maxHp / 2) {
      G.bossSummoned = true;
      let summoned = 0;
      for (const [x, y] of [[boss.x - 1, boss.y - 1], [boss.x - 1, boss.y + 1], [boss.x, boss.y - 2]]) {
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS && !unitAt(G, x, y) && terrainAt(G, x, y).cost < 99) {
          G.units.push(makeUnit('foe', 'husk', x, y, 100 + G.round * 3 + summoned, [], G.difficulty));
          summoned++;
        }
      }
      if (summoned) log(`The Matriarch calls ${summoned} glass husks from the crystal!`);
    }
  }
  startPlayerRound();
}

function startPlayerRound() {
  G.round++;
  const events = [];
  for (const u of living(G)) {
    if (u.poison > 0) { applyDamage(G, u, 3, events, 'poison'); u.poison--; }
    if (u.side === 'hero') {
      u.acted = false; u.moved = false;
      if (u.cooldown > 0) u.cooldown--;
      u.aegisArmor = 0;
      const ch = G.map[u.y][u.x];
      if (ch === '*' || ch === 'S') {
        const heal = Math.min(G.relics.includes('bloom') ? 6 : 3, u.maxHp - u.hp);
        if (heal > 0) { u.hp += heal; floater(u, `+${heal} 🌸`, '#8ce99a'); }
      }
    }
  }
  if (events.length) { log('Poison ticks.'); showEvents(events); }
  if (G.mission.hold) {
    const onShrine = living(G, 'hero').some(h => G.map[h.y][h.x] === 'S');
    if (onShrine) { G.holdCount++; sfx.bell(); log(`🔔 The ninth bell rings: ${G.holdCount}/${G.mission.hold}.`); }
  }
  view.phase = 'player'; busy = false;
  log(`Round ${G.round} — your move.`);
  const first = living(G, 'hero')[0];
  if (first) selectUnit(first);
  refreshPanels();
  checkEnd();
}

function checkEnd() {
  if (!G) return true;
  const heroes = living(G, 'hero'), foes = living(G, 'foe');
  const bossDead = G.mission.boss && !foes.some(f => f.kind === 'matriarch');
  const held = G.mission.hold && G.holdCount >= G.mission.hold;
  if (!heroes.length) { showDefeat(); return true; }
  if (!foes.length || bossDead || held) { showVictory(held); return true; }
  return false;
}

function starsFor() {
  const par = G.mission.par;
  return G.round <= par ? 3 : G.round <= par + 3 ? 2 : 1;
}

function showVictory(held) {
  busy = true; sfx.victory();
  const stars = starsFor();
  if (G.mode === 'campaign') {
    progress.stars = progress.stars || {};
    progress.stars[G.missionIdx] = Math.max(progress.stars[G.missionIdx] || 0, stars);
    progress.unlocked = Math.max(progress.unlocked || 0, G.missionIdx + 1);
    saveProgress();
  }
  const last = G.missionIdx >= MISSIONS.length - 1;
  const title = G.mode === 'endless' ? `Wave ${G.wave + 1} cleared!`
    : last && G.mode === 'campaign' ? '🌸 The orchard blooms again'
    : 'Victory!';
  $('overlay').innerHTML = `<div class="sheet"><div class="sub">${held ? 'THE BELL HAS RUNG' : 'MISSION COMPLETE'}</div>` +
    `<h2>${title}</h2><div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>` +
    `<p>${G.mission.name} cleared in ${G.round} rounds (par ${G.mission.par}). ` +
    `${living(G, 'hero').length} keepers standing.</p>` +
    `<div class="menu-btns">` +
    (G.mode === 'campaign' && !last ? `<button id="ov-next">✦ Choose a relic & continue</button>` : '') +
    (G.mode === 'endless' ? `<button id="ov-next">🌊 Next wave (harder)</button>` : '') +
    `<button id="ov-menu">⌂ Orchard gate (menu)</button></div></div>`;
  $('overlay').className = 'show';
  const next = $('ov-next');
  if (next) next.onclick = () => { if (G.mode === 'endless') nextWave(); else showDraft(); };
  $('ov-menu').onclick = showMenu;
  refreshPanels();
}

function showDefeat() {
  busy = true; sfx.defeat();
  $('overlay').innerHTML = `<div class="sheet"><div class="sub">THE GLASS PREVAILS</div><h2>Defeat</h2>` +
    `<p>Your keepers shatter on round ${G.round} of ${G.mission.name}. ` +
    `Watch the dashed intent lines, end turns out of the danger zone (D), and flank for +15% hit.</p>` +
    `<div class="menu-btns"><button id="ov-retry">↻ Retry mission</button><button id="ov-menu">⌂ Orchard gate (menu)</button></div></div>`;
  $('overlay').className = 'show';
  $('ov-retry').onclick = () => newBattle(G.missionIdx, { relics: G.relics, mode: G.mode, wave: G.wave, difficulty: G.difficulty, mission: G.mode === 'campaign' ? undefined : G.mission });
  $('ov-menu').onclick = showMenu;
}

function showDraft() {
  const rng = makeRng(G.seed + G.missionIdx * 777);
  const pool = RELICS.filter(r => !G.relics.includes(r.id));
  const picks = [];
  while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  $('overlay').innerHTML = `<div class="sheet"><div class="sub">RELIC DRAFT</div><h2>Choose one relic</h2>` +
    `<p>It stays with your keepers for the rest of the campaign. Next: <b>${MISSIONS[G.missionIdx + 1].name}</b> — ${MISSIONS[G.missionIdx + 1].objective}.</p>` +
    `<div class="draft-row">${picks.map(r =>
      `<div class="relic" data-id="${r.id}"><div class="ricon">${r.icon}</div><div class="rname">${r.name}</div><div class="rdesc">${r.desc}</div></div>`).join('')}</div></div>`;
  $('overlay').className = 'show';
  for (const el of document.querySelectorAll('.relic')) {
    el.onclick = () => {
      const relics = [...G.relics, el.dataset.id];
      newBattle(G.missionIdx + 1, { relics });
      log(`Relic taken: ${RELICS.find(r => r.id === el.dataset.id).name}.`);
    };
  }
}

function seededSkirmishMission(seed) {
  const rng = makeRng(seed);
  const chars = ['.', '.', '.', '.', 'T', 'T', '^', '~', '*'];
  const map = [];
  for (let y = 0; y < ROWS; y++) {
    let row = '';
    for (let x = 0; x < COLS; x++) row += (x < 2 || x > 7) ? '.' : chars[Math.floor(rng() * chars.length)];
    map.push(row);
  }
  const kinds = ['husk', 'stinger', 'spitter', 'brute', 'husk', 'stinger'];
  return { name: 'Seeded Skirmish', objective: 'Defeat every glass foe', par: 7,
    intro: `Skirmish seed ${seed}: same seed, same orchard, every time.`,
    map, heroes: [['lancer', 1, 3], ['archer', 0, 2], ['warden', 1, 4], ['sapper', 0, 5], ['mender', 0, 4]],
    foes: kinds.map((k, i) => [k, 8 + (i % 2), 1 + i]) };
}

function nextWave() {
  const wave = G.wave + 1;
  const mission = seededSkirmishMission(4242 + wave * 101);
  mission.name = `Endless Wave ${wave + 1}`;
  mission.intro = `Wave ${wave + 1}: the glass grows bolder (+${Math.round(wave * 18)}% foe strength).`;
  const heroes = living(G, 'hero').map(h => [h.kind, h.x < 2 ? h.x : 1, h.y]);
  mission.heroes = heroes.length ? heroes : mission.heroes;
  newBattle(0, { mission, mode: 'endless', wave, relics: G.relics, difficulty: 1 + wave * 0.18, seed: 9000 + wave });
}

function showMenu() {
  busy = true;
  const unlocked = progress.unlocked || 0;
  const stars = progress.stars || {};
  $('overlay').innerHTML = `<div class="sheet"><div class="sub">A TURN-BASED TACTICS GAME</div>` +
    `<h1>◆ PRISM ORCHARD</h1>` +
    `<p>Five keepers. Six missions. Exact forecasts, telegraphed enemy intent, flanking, cover, ` +
    `high ground, relic drafts — and a Matriarch who marks her slam a round early.</p>` +
    `<div class="mission-grid">${MISSIONS.map((m, i) =>
      `<button data-mission="${i}" ${i > unlocked ? 'disabled' : ''}>${i + 1}. ${m.name} ${'★'.repeat(stars[i] || 0)}<small>${m.objective}${i > unlocked ? ' · locked' : ''}</small></button>`).join('')}</div>` +
    `<div class="menu-btns"><button id="menu-skirmish">🎲 Seeded skirmish</button>` +
    `<button id="menu-endless">🌊 Endless waves</button></div>` +
    `<p style="font-size:13px;color:#b7a6e8">Mouse or arrows+Enter · Tab cycles keepers · 1 attack · 2 ability · D danger zone · E end turn</p></div>`;
  $('overlay').className = 'show';
  for (const el of document.querySelectorAll('[data-mission]')) {
    el.onclick = () => newBattle(Number(el.dataset.mission), { relics: [] });
  }
  $('menu-skirmish').onclick = () => {
    const seed = 1000 + Math.floor(Math.random() * 9000);
    newBattle(0, { mission: seededSkirmishMission(seed), mode: 'skirmish', seed });
  };
  $('menu-endless').onclick = () => {
    const mission = seededSkirmishMission(4242);
    mission.name = 'Endless Wave 1';
    newBattle(0, { mission, mode: 'endless', wave: 0, difficulty: 1, seed: 9000 });
  };
}

const wait = ms => new Promise(r => setTimeout(r, ms));

// ---- input ----
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / TILE), y = Math.floor((e.clientY - r.top) / TILE);
  hover = (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
  if (hover) view.cursor = hover;
  const u = view.selected;
  view.path = null;
  if (u && mode === 'move' && view.moveTiles && hover && view.moveTiles.has(key(x, y))) {
    view.path = pathTo(reachableTiles(G, u), u, x, y);
  }
  refreshPanels();
});
canvas.addEventListener('click', e => {
  const r = canvas.getBoundingClientRect();
  onTileClick(Math.floor((e.clientX - r.left) / TILE), Math.floor((e.clientY - r.top) / TILE));
});
$('btn-attack').onclick = () => { mode = 'attack'; updateOverlays(); refreshPanels(); };
$('btn-ability').onclick = () => { mode = 'ability'; updateOverlays(); refreshPanels(); };
$('btn-wait').onclick = () => { if (view.selected) { log(`${view.selected.name} waits, braced.`); finishAction(view.selected); } };
$('btn-undo').onclick = () => {
  if (!undoSnapshot) return;
  const u = undoSnapshot.unit;
  u.x = undoSnapshot.x; u.y = undoSnapshot.y; u.moved = undoSnapshot.moved;
  undoSnapshot = null; mode = 'move'; selectUnit(u);
  log(`Undid ${u.name}'s move.`);
};
$('btn-danger').onclick = () => { view.dangerOn = !view.dangerOn; updateOverlays(); refreshPanels(); };
$('btn-end').onclick = endTurn;

document.addEventListener('keydown', e => {
  if (!G || busy) return;
  const c = view.cursor;
  if (e.key === 'ArrowLeft') c.x = Math.max(0, c.x - 1);
  else if (e.key === 'ArrowRight') c.x = Math.min(COLS - 1, c.x + 1);
  else if (e.key === 'ArrowUp') c.y = Math.max(0, c.y - 1);
  else if (e.key === 'ArrowDown') c.y = Math.min(ROWS - 1, c.y + 1);
  else if (e.key === 'Enter' || e.key === ' ') { onTileClick(c.x, c.y); e.preventDefault(); return; }
  else if (e.key === 'Tab') {
    e.preventDefault();
    const heroes = living(G, 'hero').filter(h => !h.acted);
    if (heroes.length) {
      const i = heroes.indexOf(view.selected);
      selectUnit(heroes[(i + 1) % heroes.length]);
      view.cursor = { x: view.selected.x, y: view.selected.y };
    }
    return;
  }
  else if (e.key === '1') $('btn-attack').click();
  else if (e.key === '2') $('btn-ability').click();
  else if (e.key.toLowerCase() === 'w') $('btn-wait').click();
  else if (e.key.toLowerCase() === 'u') $('btn-undo').click();
  else if (e.key.toLowerCase() === 'd') $('btn-danger').click();
  else if (e.key.toLowerCase() === 'e') endTurn();
  else if (e.key === 'Escape') { mode = 'move'; updateOverlays(); }
  else return;
  hover = { ...c };
  refreshPanels();
});

// ---- screenshot scenes: deterministic mid-battle states, real game code ----
function setupScene(name) {
  if (name === 'menu') { newBattle(0, {}); showMenu(); return; }
  if (name === 'cover') {
    newBattle(1, { relics: ['boots', 'edge'] });
    G.round = 3;
    const [lancer, archer, sapper, warden, mender] = living(G, 'hero');
    lancer.x = 4; lancer.y = 4; lancer.hp = 19;
    archer.x = 2; archer.y = 3;
    sapper.x = 2; sapper.y = 6;
    warden.x = 3; warden.y = 4; warden.shield = 6;
    mender.x = 1; mender.y = 4;
    const foes = living(G, 'foe');
    foes[0].x = 5; foes[0].y = 3; foes[0].hp = 9;
    foes[1].x = 6; foes[1].y = 1;
    foes[4].hp = 21;
    selectUnit(archer);
    mode = 'attack'; updateOverlays();
    hover = { x: 5, y: 3 }; view.cursor = hover;
    log('Archer on the crystal rise: high ground +10% hit.');
    log('Wasp Stinger intends the Archer — dashed line shows it.');
    refreshPanels();
    return;
  }
  if (name === 'boss') {
    newBattle(5, { relics: ['boots', 'edge', 'heart', 'lens'] });
    G.round = 4;
    const heroes = living(G, 'hero');
    heroes[0].x = 5; heroes[0].y = 3; heroes[0].hp = 17;
    heroes[1].x = 3; heroes[1].y = 1;
    heroes[2].x = 5; heroes[2].y = 4; heroes[2].shield = 8;
    heroes[3].x = 3; heroes[3].y = 6;
    heroes[4].x = 2; heroes[4].y = 4;
    const boss = living(G, 'foe').find(f => f.kind === 'matriarch');
    boss.x = 6; boss.y = 3; boss.hp = 34;
    G.telegraph = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) G.telegraph.push({ x: 5 + dx, y: 3 + dy });
    selectUnit(heroes[0]);
    mode = 'attack'; updateOverlays();
    hover = { x: 6, y: 3 }; view.cursor = hover;
    log('⚠ Telegraphed slam: the pink 3×3 lands next enemy phase.');
    log('Lancer can shove the Matriarch off the crystal rise.');
    refreshPanels();
    return;
  }
  if (name === 'draft') {
    newBattle(2, { relics: ['boots'] });
    G.round = 6;
    const heroes = living(G, 'hero');
    heroes[0].x = 4; heroes[0].y = 3;
    showDraft();
    return;
  }
  newBattle(0, {});
}

const scene = params.get('scene');
if (scene) setupScene(scene);
else { newBattle(0, {}); showMenu(); }

function frame(t) {
  if (G) { view.state = G; drawBoard(ctx, view, t); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
