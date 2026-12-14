// Prism Orchard — unit classes, enemy kinds, terrain, missions, relics.
// Terrain legend: . orchard floor · T prism grove (cover) · ^ crystal rise (high ground)
//                 ~ glass stream (slow) · # root wall (blocks) · * bloom bed (heals) · S shrine
export const TERRAIN = {
  '.': { name: 'Orchard floor', cost: 1, cover: 0, high: false },
  'T': { name: 'Prism grove', cost: 2, cover: 20, high: false },
  '^': { name: 'Crystal rise', cost: 2, cover: 0, high: true },
  '~': { name: 'Glass stream', cost: 3, cover: 0, high: false },
  '#': { name: 'Root wall', cost: 99, cover: 0, high: false },
  '*': { name: 'Bloom bed', cost: 1, cover: 10, high: false },
  'S': { name: 'Ninth-bell shrine', cost: 1, cover: 10, high: false },
};

export const HERO_CLASSES = {
  lancer: { name: 'Lancer', icon: '♞', color: '#ffd166', hp: 26, move: 5, range: 1, dmg: 9, armor: 2, speed: 7,
    weapon: 'Sunlance', ability: 'Shove Strike', abilityText: 'Shove Strike: hit for full damage and push the foe 1 tile. Pushed into a wall or another unit: +4 slam damage. Cooldown 2.' },
  archer: { name: 'Archer', icon: '➶', color: '#7df0ff', hp: 19, move: 4, range: 3, dmg: 8, armor: 0, speed: 8,
    weapon: 'Prism bow', ability: 'Piercing Volley', abilityText: 'Piercing Volley: the shot continues through the target to the foe directly behind it. Cooldown 3.' },
  warden: { name: 'Warden', icon: '⛨', color: '#b6f09c', hp: 34, move: 3, range: 1, dmg: 7, armor: 4, speed: 4,
    weapon: 'Root maul', ability: 'Aegis Bloom', abilityText: 'Aegis Bloom: give yourself or an adjacent ally a 10-point shield and +2 armor until next round. Cooldown 3.' },
  sapper: { name: 'Sapper', icon: '✸', color: '#ff9a62', hp: 21, move: 4, range: 2, dmg: 7, armor: 1, speed: 6,
    weapon: 'Seed mortar', ability: 'Cluster Bomb', abilityText: 'Cluster Bomb: splash every foe in a 3×3 around the target for half damage. Cooldown 3.' },
  mender: { name: 'Mender', icon: '✚', color: '#ffb3e2', hp: 20, move: 4, range: 2, dmg: 6, armor: 1, speed: 9,
    weapon: 'Bell chime', ability: 'Bloom Mend', abilityText: 'Bloom Mend: heal an ally 12 HP and cleanse poison and stun. Range 3. Cooldown 2.' },
};

export const ENEMY_KINDS = {
  husk: { name: 'Glass Husk', icon: '♟', color: '#c9b8ff', hp: 16, move: 4, range: 1, dmg: 7, armor: 1, speed: 5, note: 'Shambles at the nearest keeper.' },
  stinger: { name: 'Wasp Stinger', icon: '♝', color: '#ffe066', hp: 13, move: 6, range: 1, dmg: 6, armor: 0, speed: 10, note: 'Fast. Its sting poisons for 3 a round.' },
  spitter: { name: 'Sap Spitter', icon: '♜', color: '#8ce99a', hp: 15, move: 3, range: 3, dmg: 7, armor: 0, speed: 6, note: 'Lobs sap from range 3; splash hurts neighbours.' },
  brute: { name: 'Root Brute', icon: '♜', color: '#ff8787', hp: 34, move: 3, range: 1, dmg: 11, armor: 3, speed: 3, note: 'Slow wall of bark. Slam shakes adjacent tiles.' },
  matriarch: { name: 'Prism Matriarch', icon: '♛', color: '#f783ac', hp: 62, move: 3, range: 2, dmg: 10, armor: 3, speed: 6, note: 'Boss. Telegraphed crystal slam; calls husks at half health.' },
};

export const RELICS = [
  { id: 'boots', icon: '🥾', name: 'Pollen Boots', desc: '+1 move for every keeper, forever.' },
  { id: 'lens', icon: '🔭', name: 'Far Lens', desc: '+1 range for Archer, Sapper and Mender.' },
  { id: 'heart', icon: '💚', name: 'Orchard Heart', desc: '+6 max HP for every keeper, healed now.' },
  { id: 'edge', icon: '🗡', name: 'Whetstone Bell', desc: '+2 damage on every keeper weapon.' },
  { id: 'aegis', icon: '🛡', name: 'Bark Aegis', desc: '+1 armor for every keeper.' },
  { id: 'swift', icon: '🌀', name: 'Second Wind', desc: 'Abilities cool down 1 round faster (min 1).' },
  { id: 'crit', icon: '🎯', name: 'Flank Charm', desc: 'Flanking hits crit twice as often and +2 more damage.' },
  { id: 'bloom', icon: '🌸', name: 'Bloom Sap', desc: 'Bloom beds and the shrine heal 6 instead of 3.' },
];

export const MISSIONS = [
  { name: 'First Light Rows', objective: 'Defeat every glass foe', par: 6,
    intro: 'Dawn. The glass wasps have nested in the first rows. Drive them out.',
    map: ['..........', '.TT....TT.', '.T..^^..T.', '....^^....', '..~~..~~..', '..~~..~~..', '.TT....TT.', '..........'],
    heroes: [['lancer', 1, 3], ['archer', 0, 2], ['warden', 1, 4], ['mender', 0, 5]],
    foes: [['husk', 8, 2], ['husk', 8, 5], ['stinger', 7, 4], ['spitter', 9, 3]] },
  { name: 'The Drowned Trellis', objective: 'Defeat every glass foe', par: 7,
    intro: 'The stream took the trellis. Cross where the crystal rises, or wade slow.',
    map: ['...T~~T...', '..T.~~.T..', '....~~....', '.^^.~~.^^.', '.^^....^^.', '....~~....', '..T.~~.T..', '...T~~T...'],
    heroes: [['lancer', 1, 3], ['archer', 0, 1], ['sapper', 0, 6], ['warden', 1, 4], ['mender', 0, 4]],
    foes: [['husk', 8, 3], ['stinger', 7, 1], ['stinger', 7, 6], ['spitter', 9, 4], ['brute', 8, 5]] },
  { name: 'Hold the Ninth Bell', objective: 'Hold the shrine: end 3 rounds with a keeper on S — or rout the foe', par: 7, hold: 3,
    intro: 'Ring the ninth bell three rounds running and the orchard remembers itself.',
    map: ['.TT....TT.', '.T..##..T.', '....##....', '..T.S...T.', '..T....T..', '....##....', '.T..##..T.', '.TT....TT.'],
    heroes: [['warden', 2, 3], ['lancer', 1, 4], ['archer', 0, 2], ['sapper', 0, 5], ['mender', 1, 6]],
    foes: [['husk', 8, 2], ['husk', 8, 5], ['stinger', 9, 3], ['stinger', 9, 4], ['spitter', 7, 0], ['brute', 8, 4]] },
  { name: 'Sap and Cinder', objective: 'Defeat every glass foe', par: 6,
    intro: 'Spitters have soured the sap. Their splash punishes a tight formation — spread out.',
    map: ['..*....*..', '.TT.##.TT.', '....##....', '.^......^.', '.^..TT..^.', '....TT....', '.TT....TT.', '..*....*..'],
    heroes: [['lancer', 1, 3], ['archer', 0, 2], ['sapper', 1, 5], ['warden', 2, 4], ['mender', 0, 4]],
    foes: [['spitter', 8, 1], ['spitter', 8, 6], ['husk', 7, 3], ['husk', 7, 4], ['stinger', 9, 4], ['brute', 8, 4]] },
  { name: 'The Rootwall Breach', objective: 'Defeat every glass foe', par: 7,
    intro: 'A brute tore the rootwall open. The breach is one tile wide — own it, or flank through the groves.',
    map: ['.TT.##.TT.', '....##....', '.T..##..T.', '....##....', '..T....T..', '.T..##..T.', '....##....', '.TT.##.TT.'],
    heroes: [['warden', 3, 4], ['lancer', 2, 3], ['archer', 0, 1], ['sapper', 1, 6], ['mender', 0, 4]],
    foes: [['brute', 6, 4], ['husk', 7, 2], ['husk', 7, 5], ['stinger', 8, 3], ['spitter', 9, 1], ['spitter', 9, 6]] },
  { name: 'Matriarch of the Prism', objective: 'Shatter the Prism Matriarch', par: 7, boss: true,
    intro: 'She wears the orchard’s stolen light. Her slam is telegraphed — never end a turn on marked crystal.',
    map: ['.^..TT..^.', '....TT....', '.T......T.', '...^^^^...', '...^..^...', '.T......T.', '....TT....', '.^..**..^.'],
    heroes: [['lancer', 1, 3], ['archer', 0, 2], ['warden', 1, 4], ['sapper', 0, 5], ['mender', 0, 4]],
    foes: [['matriarch', 8, 3], ['stinger', 7, 1], ['stinger', 7, 6], ['spitter', 9, 5], ['husk', 7, 4]] },
];
