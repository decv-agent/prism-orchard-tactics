// Prism Orchard — canvas renderer: terrain, overlays that never hide the board, unit silhouettes.
import { COLS, ROWS, key, terrainAt, living, enemyIntent } from './engine-tactics.js';

export const TILE = 76;
const px = v => v * TILE;

function drawTileBase(ctx, state, x, y, t) {
  const ch = state.map[y][x];
  const checker = (x + y) % 2 === 0;
  const palettes = {
    '.': checker ? '#3f6b4f' : '#38634a',
    'T': checker ? '#2e5d46' : '#2a5540',
    '^': checker ? '#5b4a8a' : '#534384',
    '~': checker ? '#2a6f8e' : '#266682',
    '#': '#4a3626',
    '*': checker ? '#5d7a3a' : '#557136',
    'S': '#7a6420',
  };
  ctx.fillStyle = palettes[ch] || palettes['.'];
  ctx.fillRect(px(x), px(y), TILE, TILE);
  // deterministic speckle so tiles read as ground, not flat colour
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 4; i++) {
    const sx = px(x) + ((x * 37 + y * 17 + i * 23) % 64) + 6;
    const sy = px(y) + ((x * 13 + y * 41 + i * 19) % 64) + 6;
    ctx.fillRect(sx, sy, 3, 3);
  }
  ctx.strokeStyle = 'rgba(10,6,26,0.35)';
  ctx.strokeRect(px(x) + 0.5, px(y) + 0.5, TILE - 1, TILE - 1);
  const cx = px(x) + TILE / 2, cy = px(y) + TILE / 2;
  if (ch === 'T') drawPrismTree(ctx, cx, cy, x * 7 + y * 13);
  if (ch === '^') drawCrystal(ctx, cx, cy, 1);
  if (ch === '~') drawStream(ctx, x, y, t);
  if (ch === '#') drawRootWall(ctx, cx, cy);
  if (ch === '*') drawBloom(ctx, cx, cy);
  if (ch === 'S') drawShrine(ctx, cx, cy, t);
}

function drawPrismTree(ctx, cx, cy, seed) {
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(cx - 4, cy + 8, 8, 22);
  const hues = ['#2f9e6e', '#37b57f', '#27875c'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = hues[(seed + i) % 3];
    ctx.beginPath();
    ctx.arc(cx + (i - 1) * 15, cy - 6 - (i === 1 ? 12 : 0), 19 - Math.abs(i - 1) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(125,240,255,0.85)';
  ctx.beginPath(); ctx.arc(cx - 8, cy - 16, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,179,226,0.9)';
  ctx.beginPath(); ctx.arc(cx + 11, cy - 4, 3, 0, Math.PI * 2); ctx.fill();
}

function drawCrystal(ctx, cx, cy, scale) {
  const shards = [[-14, 16, 26], [0, 22, 40], [15, 14, 22]];
  for (const [ox, w, h] of shards) {
    const grad = ctx.createLinearGradient(cx + ox, cy - h, cx + ox, cy + 18);
    grad.addColorStop(0, '#a5f3fc'); grad.addColorStop(0.55, '#818cf8'); grad.addColorStop(1, '#5b21b6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx + ox - w / 2, cy + 18);
    ctx.lineTo(cx + ox, cy + 18 - h * scale);
    ctx.lineTo(cx + ox + w / 2, cy + 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
  }
}

function drawStream(ctx, x, y, t) {
  ctx.strokeStyle = 'rgba(165,243,252,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    const yy = px(y) + 24 + i * 28;
    for (let s = 0; s <= TILE; s += 8) {
      const wave = Math.sin((s + t / 300 + i * 2) * 0.18) * 4;
      if (s === 0) ctx.moveTo(px(x) + s, yy + wave); else ctx.lineTo(px(x) + s, yy + wave);
    }
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function drawRootWall(ctx, cx, cy) {
  ctx.fillStyle = '#5d4230';
  ctx.beginPath(); ctx.ellipse(cx, cy + 14, 32, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 5;
  for (const [ox, oy] of [[-22, -18], [0, -26], [22, -16]]) {
    ctx.beginPath(); ctx.moveTo(cx, cy + 16);
    ctx.quadraticCurveTo(cx + ox, cy + oy + 14, cx + ox * 1.2, cy + oy);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
  ctx.fillStyle = '#37b57f';
  ctx.beginPath(); ctx.arc(cx, cy - 24, 9, 0, Math.PI * 2); ctx.fill();
}

function drawBloom(ctx, cx, cy) {
  for (const [ox, oy, c] of [[-18, -8, '#ffb3e2'], [4, -16, '#ffe9a8'], [18, 2, '#f783ac'], [-6, 12, '#ffb3e2'], [14, 18, '#cdbcf5']]) {
    ctx.fillStyle = c;
    for (let p = 0; p < 5; p++) {
      const a = p / 5 * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cx + ox + Math.cos(a) * 6, cy + oy + Math.sin(a) * 6, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fff3bf';
    ctx.beginPath(); ctx.arc(cx + ox, cy + oy, 3.5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawShrine(ctx, cx, cy, t) {
  ctx.fillStyle = '#8a6d1f';
  ctx.fillRect(cx - 26, cy + 14, 52, 12);
  ctx.fillRect(cx - 20, cy - 24, 7, 40);
  ctx.fillRect(cx + 13, cy - 24, 7, 40);
  ctx.fillRect(cx - 26, cy - 32, 52, 9);
  const glow = 0.65 + Math.sin(t / 400) * 0.35;
  ctx.fillStyle = `rgba(255,233,168,${glow})`;
  ctx.beginPath(); ctx.arc(cx, cy - 6, 13, Math.PI, 0); ctx.lineTo(cx + 13, cy + 8); ctx.lineTo(cx - 13, cy + 8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(cx, cy + 12, 4.5, 0, Math.PI * 2); ctx.fill();
}

function drawOverlays(ctx, view) {
  const { state } = view;
  if (view.danger) {
    ctx.fillStyle = 'rgba(229,72,77,0.13)';
    for (const k of view.danger) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillRect(px(x) + 2, px(y) + 2, TILE - 4, TILE - 4);
    }
  }
  if (view.moveTiles) {
    for (const t of view.moveTiles.values()) {
      ctx.fillStyle = 'rgba(77,171,247,0.34)';
      ctx.fillRect(px(t.x) + 3, px(t.y) + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(165,216,255,0.9)';
      ctx.strokeRect(px(t.x) + 3.5, px(t.y) + 3.5, TILE - 7, TILE - 7);
    }
  }
  if (view.attackTiles) {
    for (const t of view.attackTiles) {
      ctx.fillStyle = 'rgba(255,93,122,0.30)';
      ctx.fillRect(px(t.x) + 3, px(t.y) + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = 'rgba(255,150,170,0.95)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px(t.x) + 3.5, px(t.y) + 3.5, TILE - 7, TILE - 7);
      ctx.lineWidth = 1;
    }
  }
  // Boss telegraph: marked crystal that will slam next enemy phase.
  for (const t of state.telegraph || []) {
    ctx.fillStyle = 'rgba(247,131,172,0.38)';
    ctx.fillRect(px(t.x) + 2, px(t.y) + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = '#f783ac'; ctx.lineWidth = 3;
    ctx.strokeRect(px(t.x) + 4, px(t.y) + 4, TILE - 8, TILE - 8);
    ctx.lineWidth = 1;
    ctx.fillStyle = '#fff';
    ctx.font = '900 22px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠', px(t.x) + TILE / 2, px(t.y) + 26);
  }
  if (view.path && view.path.length) {
    ctx.fillStyle = '#ffe9a8';
    for (const p of view.path) {
      ctx.beginPath(); ctx.arc(px(p.x) + TILE / 2, px(p.y) + TILE / 2, 6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.cursor) {
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
    ctx.strokeRect(px(view.cursor.x) + 2, px(view.cursor.y) + 2, TILE - 4, TILE - 4);
    ctx.lineWidth = 1;
  }
}

function drawUnit(ctx, u, view, t) {
  const cx = px(u.x) + TILE / 2, cy = px(u.y) + TILE / 2 + 4;
  const bob = Math.sin(t / 500 + u.id * 1.7) * 2;
  // ground shadow + side ring: teal keepers, magenta foes — readable at a glance
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#2ee6c8' : '#ff5d7a';
  ctx.lineWidth = u === view.selected ? 5 : 3;
  ctx.beginPath(); ctx.ellipse(cx, cy + 26, 26, 10, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1;
  const done = u.side === 'hero' && u.acted && view.phase === 'player';
  ctx.save();
  if (done) ctx.globalAlpha = 0.45;
  drawSilhouette(ctx, u, cx, cy + bob);
  ctx.restore();
  // HP bar + numbers
  const w = 52, frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(10,6,26,0.8)';
  ctx.fillRect(cx - w / 2 - 1, px(u.y) + 4, w + 2, 11);
  ctx.fillStyle = frac > 0.4 ? '#3ddc84' : '#e5484d';
  ctx.fillRect(cx - w / 2, px(u.y) + 5, w * frac, 9);
  if (u.shield > 0) { ctx.fillStyle = '#a5d8ff'; ctx.fillRect(cx - w / 2, px(u.y) + 5, Math.min(w, u.shield * 3), 4); }
  ctx.fillStyle = '#fff';
  ctx.font = '900 11px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${u.hp}`, cx, px(u.y) + 14);
  // status pips
  let pip = '';
  if (u.poison > 0) pip += '☠';
  if (u.shield > 0) pip += '⛨';
  if (u.stunned) pip += '💫';
  if (pip) { ctx.font = '13px sans-serif'; ctx.fillText(pip, cx + 26, px(u.y) + 16); }
  // enemy intent marker
  if (u.side === 'foe' && view.phase === 'player') {
    ctx.fillStyle = '#ff5d7a';
    ctx.beginPath(); ctx.arc(cx + 27, cy - 26, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '900 14px sans-serif';
    ctx.fillText('!', cx + 27, cy - 21);
  }
}

function drawSilhouette(ctx, u, cx, cy) {
  const c = u.color;
  ctx.fillStyle = c;
  ctx.strokeStyle = 'rgba(10,6,26,0.55)'; ctx.lineWidth = 2;
  const body = (w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(cx - w, cy + 24);
    ctx.lineTo(cx - w * 0.7, cy - h);
    ctx.quadraticCurveTo(cx, cy - h - r, cx + w * 0.7, cy - h);
    ctx.lineTo(cx + w, cy + 24);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  switch (u.kind) {
    case 'lancer':
      body(15, 18, 10);
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 12, cy + 22); ctx.lineTo(cx + 26, cy - 30); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath();
      ctx.moveTo(cx + 26, cy - 40); ctx.lineTo(cx + 20, cy - 26); ctx.lineTo(cx + 32, cy - 26); ctx.closePath(); ctx.fill();
      break;
    case 'archer':
      body(13, 16, 9);
      ctx.strokeStyle = '#7df0ff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx + 16, cy - 4, 22, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#e6dcff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx + 16 + Math.cos(-1.25) * 22, cy - 4 + Math.sin(-1.25) * 22);
      ctx.lineTo(cx + 16 + Math.cos(1.25) * 22, cy - 4 + Math.sin(1.25) * 22); ctx.stroke();
      break;
    case 'warden':
      body(19, 14, 8);
      ctx.fillStyle = '#2f9e6e';
      ctx.beginPath();
      ctx.moveTo(cx + 8, cy - 22); ctx.lineTo(cx + 30, cy - 14); ctx.lineTo(cx + 30, cy + 8);
      ctx.quadraticCurveTo(cx + 19, cy + 24, cx + 8, cy + 16); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe9a8'; ctx.font = '900 16px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('✿', cx + 19, cy + 2);
      break;
    case 'sapper':
      body(14, 15, 9);
      ctx.fillStyle = '#3a2a1a';
      ctx.beginPath(); ctx.arc(cx + 18, cy + 14, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx + 18, cy + 3); ctx.quadraticCurveTo(cx + 26, cy - 8, cx + 20, cy - 14); ctx.stroke();
      ctx.fillStyle = '#ff9a62'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('✸', cx + 20, cy - 16);
      break;
    case 'mender':
      body(13, 17, 10);
      ctx.strokeStyle = '#ffb3e2'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 14, cy + 22); ctx.lineTo(cx + 20, cy - 24); ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(cx + 21, cy - 30, 9, Math.PI, 0); ctx.lineTo(cx + 30, cy - 18); ctx.lineTo(cx + 12, cy - 18); ctx.closePath(); ctx.fill();
      break;
    case 'husk':
      body(14, 16, 8);
      ctx.fillStyle = 'rgba(165,243,252,0.8)';
      ctx.beginPath(); ctx.moveTo(cx - 8, cy - 26); ctx.lineTo(cx, cy - 42); ctx.lineTo(cx + 8, cy - 26); ctx.closePath(); ctx.fill();
      break;
    case 'stinger':
      ctx.beginPath(); ctx.ellipse(cx, cy - 4, 17, 13, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(cx - 8, cy - 20, 15, 7, -0.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 10, cy - 20, 13, 6, 0.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx - 16, cy + 4); ctx.lineTo(cx - 30, cy + 14); ctx.stroke();
      break;
    case 'spitter':
      body(15, 12, 12);
      ctx.fillStyle = '#2b8a3e';
      ctx.beginPath(); ctx.arc(cx, cy - 24, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d3f9d8';
      ctx.beginPath(); ctx.arc(cx + 5, cy - 28, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'brute':
      body(22, 20, 10);
      ctx.strokeStyle = '#5d4230'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(cx - 18, cy - 8); ctx.lineTo(cx - 32, cy + 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 18, cy - 8); ctx.lineTo(cx + 32, cy + 16); ctx.stroke();
      ctx.fillStyle = '#37b57f';
      ctx.beginPath(); ctx.arc(cx, cy - 32, 13, 0, Math.PI * 2); ctx.fill();
      break;
    case 'matriarch':
      body(24, 26, 14);
      drawCrystal(ctx, cx, cy - 34, 0.8);
      ctx.strokeStyle = '#f783ac'; ctx.lineWidth = 5;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx + s * 16, cy - 14);
        ctx.quadraticCurveTo(cx + s * 40, cy - 30, cx + s * 34, cy + 8); ctx.stroke();
      }
      break;
    default:
      body(14, 16, 9);
  }
  ctx.lineWidth = 1;
  // face: two eyes keep silhouettes friendly-readable
  ctx.fillStyle = 'rgba(10,6,26,0.85)';
  ctx.beginPath(); ctx.arc(cx - 5, cy - 12, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 5, cy - 12, 2.6, 0, Math.PI * 2); ctx.fill();
}

export function drawBoard(ctx, view, t) {
  const { state } = view;
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTileBase(ctx, state, x, y, t);
  drawOverlays(ctx, view);
  // intent lines from foes to their chosen keeper
  if (view.phase === 'player') {
    ctx.strokeStyle = 'rgba(255,93,122,0.35)';
    ctx.setLineDash([5, 6]); ctx.lineWidth = 2;
    for (const foe of living(state, 'foe')) {
      const intent = enemyIntent(state, foe);
      if (!intent) continue;
      ctx.beginPath();
      ctx.moveTo(px(foe.x) + TILE / 2, px(foe.y) + TILE / 2);
      ctx.lineTo(px(intent.target.x) + TILE / 2, px(intent.target.y) + TILE / 2);
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.lineWidth = 1;
  }
  const units = living(state).slice().sort((a, b) => a.y - b.y);
  for (const u of units) drawUnit(ctx, u, view, t);
  // floating combat text
  for (const f of view.floaters || []) {
    const age = (t - f.born) / 1100;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = f.color;
    ctx.font = '900 24px sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,6,26,0.9)'; ctx.lineWidth = 4;
    const fx = px(f.x) + TILE / 2, fy = px(f.y) + 30 - age * 44;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillText(f.text, fx, fy);
    ctx.globalAlpha = 1; ctx.lineWidth = 1;
  }
  if (view.phase === 'enemy') {
    ctx.fillStyle = 'rgba(87,20,46,0.16)';
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
    ctx.fillStyle = '#ffd9e4';
    ctx.font = '900 26px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('— ENEMY PHASE —', COLS * TILE / 2, 34);
  }
}
