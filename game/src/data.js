// Dawncatch — Emberfall Lake: the lake's inhabitants, the dockside shop,
// the daily quests, and the colours the sky wears as the day goes by.
// Everything here is original: invented species, invented tackle, one lake.

export const W = 1280;
export const H = 720;
export const HORIZON = 302;          // where sky meets water
export const DAY_SECONDS = 210;      // one fishing day, dawn to dusk
export const DAY_START_HOUR = 6;     // 06:00 …
export const DAY_END_HOUR = 20;      // … to 20:00

// Rarity tiers: weight in the draw, label, colour used all over the UI.
export const RARITIES = [
  { name: 'Junk',      color: '#9aa3ad', stars: 0 },
  { name: 'Common',    color: '#7fd08c', stars: 1 },
  { name: 'Uncommon',  color: '#57b8e6', stars: 2 },
  { name: 'Rare',      color: '#b78bf0', stars: 3 },
  { name: 'Epic',      color: '#f0a35e', stars: 4 },
  { name: 'Legendary', color: '#ffd94d', stars: 5 },
];

// Each species: where it likes to lurk (depth 0 = near shore … 1 = far/deep),
// how hard it fights, its size range in kg, and coins per kg at the dock.
// `body`, `fin`, `belly` paint it; `pattern` is stripes | spots | plain | glow.
export const SPECIES = [
  { id: 'boot',    name: 'Soggy Boot',      rarity: 0, depth: [0.0, 0.5], fight: 0.05, kg: [0.4, 0.9],   perKg: 2,   body: '#6b5138', fin: '#54402c', belly: '#7d6247', pattern: 'plain',  blurb: 'Someone hopped home from this lake.' },
  { id: 'kettle',  name: 'Tin Kettle',      rarity: 0, depth: [0.1, 0.7], fight: 0.05, kg: [0.3, 0.7],   perKg: 4,   body: '#8d97a3', fin: '#6e7885', belly: '#a7b1bc', pattern: 'plain',  blurb: 'Still faintly smells of pine tea.' },
  { id: 'minnow',  name: 'Pebble Minnow',   rarity: 1, depth: [0.0, 0.45], fight: 0.25, kg: [0.1, 0.5],  perKg: 26,  body: '#a8c6b8', fin: '#7fa695', belly: '#e6f0e4', pattern: 'spots',  blurb: 'Small, brave, and always first to the bait.' },
  { id: 'sunperch',name: 'Sunperch',        rarity: 1, depth: [0.1, 0.6], fight: 0.4,  kg: [0.3, 1.4],   perKg: 34,  body: '#f2a541', fin: '#d97b2f', belly: '#ffe3ae', pattern: 'stripes',blurb: 'Wears the sunrise all day long.' },
  { id: 'darter',  name: 'Reed Darter',     rarity: 1, depth: [0.0, 0.4], fight: 0.5,  kg: [0.2, 0.9],   perKg: 38,  body: '#5f9e6e', fin: '#43784f', belly: '#d8ecc9', pattern: 'stripes',blurb: 'Lives in the reeds, darts like a thrown needle.' },
  { id: 'koi',     name: 'Ember Koi',       rarity: 2, depth: [0.25, 0.75], fight: 0.55, kg: [0.8, 3.2], perKg: 52,  body: '#e85d3d', fin: '#c7432a', belly: '#fff1dd', pattern: 'spots',  blurb: 'The lake keeps a few coals that learned to swim.' },
  { id: 'trout',   name: 'Moonfin Trout',   rarity: 2, depth: [0.4, 0.9], fight: 0.7,  kg: [0.7, 2.8],   perKg: 58,  body: '#7d94b8', fin: '#5a7196', belly: '#e8eef7', pattern: 'spots',  blurb: 'Silver as the moon it is named for.' },
  { id: 'catfish', name: 'Boulder Catfish', rarity: 2, depth: [0.5, 1.0], fight: 0.85, kg: [1.5, 6.5],   perKg: 44,  body: '#5d6b73', fin: '#46525a', belly: '#c9cfc4', pattern: 'plain',  blurb: 'Less a fish, more a slow, whiskered rock.' },
  { id: 'eel',     name: 'Glimmer Eel',     rarity: 3, depth: [0.45, 0.95], fight: 0.8, kg: [0.6, 2.4],  perKg: 96,  body: '#3f7d8c', fin: '#2c5c69', belly: '#bfe8dd', pattern: 'glow',   blurb: 'Trails a ribbon of green light through the deep.' },
  { id: 'pike',    name: 'Prism Pike',      rarity: 3, depth: [0.55, 1.0], fight: 1.0,  kg: [1.2, 5.0],   perKg: 88,  body: '#4e8f6a', fin: '#35684b', belly: '#e4f2d8', pattern: 'spots',  blurb: 'A green torpedo with rainbow teeth marks.' },
  { id: 'sturgeon',name: 'Dusk Sturgeon',   rarity: 4, depth: [0.65, 1.0], fight: 1.25, kg: [3.0, 11.0], perKg: 120, body: '#6a5a7d', fin: '#4e4160', belly: '#ddd3ea', pattern: 'stripes',blurb: 'Older than the dock, older than the village.' },
  { id: 'lantern', name: 'Old Lanternfish', rarity: 5, depth: [0.7, 1.0], fight: 1.45, kg: [2.0, 7.5],   perKg: 260, body: '#2e4a6b', fin: '#1f3550', belly: '#ffe9a8', pattern: 'glow',   blurb: 'Fishermen swear its light guides lost boats home.' },
];

// Relative draw weights per rarity before bait/luck/depth adjustments.
export const RARITY_WEIGHTS = [7, 46, 27, 13, 5, 1.6];

// The dockside shop: four lines of tackle, three tiers each. Tier 0 is what
// you start the first morning with; the rest is bought with fish money.
export const SHOP = [
  {
    id: 'rod', label: 'Rod', icon: 'rod',
    tiers: [
      { name: 'Bamboo Rod',    price: 0,   note: 'Reels at a gentle pace.' },
      { name: 'Willow Rod',    price: 140, note: 'Reels 35% faster, kinder tension.' },
      { name: 'Moonwood Rod',  price: 420, note: 'Reels 80% faster, forgiving.' },
    ],
  },
  {
    id: 'bait', label: 'Bait', icon: 'bait',
    tiers: [
      { name: 'Garden Worms',  price: 0,   note: 'Honest worms. Fish take their time.' },
      { name: 'Glow Grubs',    price: 110, note: 'Sooner bites, rarer fish.' },
      { name: 'Royal Roe',     price: 360, note: 'Fast bites, legendary nose.' },
    ],
  },
  {
    id: 'line', label: 'Line', icon: 'line',
    tiers: [
      { name: 'Hemp Twine',    price: 0,   note: 'Snaps if you bully it.' },
      { name: 'Braided Line',  price: 120, note: 'Holds far more tension.' },
      { name: 'Spider Silk',   price: 380, note: 'Nearly unbreakable. Nearly.' },
    ],
  },
  {
    id: 'charm', label: 'Charm', icon: 'charm',
    tiers: [
      { name: 'Pebble Charm',  price: 0,   note: 'A lucky pebble. Probably.' },
      { name: 'Copper Bell',   price: 160, note: 'Fish are worth 25% more.' },
      { name: 'Dawn Pearl',    price: 480, note: 'Fish are worth 60% more.' },
    ],
  },
];

// What each tier actually does, read by the game logic.
export const TACKLE = {
  rod:   [{ reel: 1.0, calm: 1.0 }, { reel: 1.35, calm: 0.82 }, { reel: 1.8, calm: 0.66 }],
  bait:  [{ bite: 1.0, rare: 1.0 }, { bite: 0.68, rare: 1.5 }, { bite: 0.45, rare: 2.3 }],
  line:  [{ snap: 100, grace: 0.55 }, { snap: 118, grace: 0.9 }, { snap: 140, grace: 1.4 }],
  charm: [{ worth: 1.0 }, { worth: 1.25 }, { worth: 1.6 }],
};

// Daily quests: three are dealt each morning. `kind` says what to count,
// `goal` how much of it, `reward` the coins the dockmaster pays.
export const QUEST_POOL = [
  { kind: 'catch',  goal: 5,   reward: 60,  text: 'Catch 5 fish' },
  { kind: 'catch',  goal: 9,   reward: 120, text: 'Catch 9 fish' },
  { kind: 'rare',   goal: 1,   reward: 90,  text: 'Catch a Rare+ fish' },
  { kind: 'rare',   goal: 2,   reward: 170, text: 'Catch 2 Rare+ fish' },
  { kind: 'kg',     goal: 8,   reward: 90,  text: 'Land 8 kg of fish' },
  { kind: 'kg',     goal: 16,  reward: 180, text: 'Land 16 kg of fish' },
  { kind: 'coins',  goal: 300, reward: 80,  text: 'Earn 300¢ from fish' },
  { kind: 'coins',  goal: 650, reward: 170, text: 'Earn 650¢ from fish' },
  { kind: 'species',goal: 4,   reward: 110, text: 'Catch 4 species' },
  { kind: 'big',    goal: 3,   reward: 130, text: 'Land a fish over 3 kg' },
];

// Sky keyframes across the day (t: 0 = 06:00 … 1 = 20:00). The renderer
// blends between neighbours, so the lake really does change its mood.
export const SKY = [
  { t: 0.00, top: '#3a4a7d', mid: '#c96f8e', low: '#ffb36b', sun: '#ffd9a0', waterTop: '#7d6a8f', waterDeep: '#2e3d5c', hillFar: '#5b5f8a', hillNear: '#3d4a63', tree: '#2c3a4d' },
  { t: 0.18, top: '#5d8fc4', mid: '#a8c8e0', low: '#ffe3b3', sun: '#fff0c4', waterTop: '#6fa8c4', waterDeep: '#2f5d78', hillFar: '#7d9bb0', hillNear: '#4d7263', tree: '#33503f' },
  { t: 0.50, top: '#4a90d9', mid: '#8fc3e8', low: '#d8eef7', sun: '#fff7d6', waterTop: '#5fa8c9', waterDeep: '#25607f', hillFar: '#86aeb8', hillNear: '#55806a', tree: '#38604a' },
  { t: 0.78, top: '#5d7fb8', mid: '#e0a06a', low: '#ffc98a', sun: '#ffe0a3', waterTop: '#7d8fa8', waterDeep: '#33496b', hillFar: '#7d7d96', hillNear: '#4d5d57', tree: '#33473d' },
  { t: 1.00, top: '#2c3557', mid: '#8a5570', low: '#e88a5e', sun: '#ffb37d', waterTop: '#5d5578', waterDeep: '#232c47', hillFar: '#4d4d6e', hillNear: '#333f52', tree: '#232f3d' },
];
