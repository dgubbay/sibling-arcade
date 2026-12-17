/* Little Empires: all balance numbers, names and History Cards live here.
   Change a number in this file and the game picks it up; no other code needs to change. */
(function (LE) {
  'use strict';
  const D = (LE.data = {});

  D.tuning = {
    gatherScale: 1.3,      // multiplies every gather rate (1 = the spec's starting values)
    speedBase: 0.9,        // tiles per second = speedBase + speedStep * unit speed (1 to 5)
    speedStep: 0.42,
    attackInterval: 1.3,   // seconds between hits
    vsBuilding: 0.6,       // soldiers hit buildings for this share of their attack (no siege until Empire Era)
    carry: 10,
    carryUpgraded: 15,
    popMax: 60,
    eraTime: 60,
    aggro: 6,              // tiles: how far soldiers look for enemies
    captureHp: 0.35,       // a captured government seat keeps this share of its hit points
    healRange: 8, healRate: 2,
    marketGive: 30, marketGet: 20,
    autosaveEvery: 120
  };

  D.resources = ['food', 'wood', 'gold', 'iron', 'stone'];
  D.resNames = { food: 'Food', wood: 'Wood', gold: 'Gold', iron: 'Iron', stone: 'Stone' };
  D.costKeys = { f: 'food', w: 'wood', g: 'gold', i: 'iron', s: 'stone' };

  D.startRes = {
    low: { food: 150, wood: 150, gold: 0, iron: 0, stone: 50 },
    normal: { food: 200, wood: 200, gold: 0, iron: 0, stone: 100 },
    high: { food: 400, wood: 400, gold: 100, iron: 100, stone: 200 }
  };

  // Things workers gather from. rate = units per worker per minute.
  D.nodes = {
    tree:  { name: 'Tree', res: 'wood', amt: 100, rate: 22, w: 1, h: 1 },
    berry: { name: 'Berry bush', res: 'food', amt: 125, rate: 20, w: 1, h: 1 },
    deer:  { name: 'Deer herd', res: 'food', amt: 150, rate: 30, w: 1, h: 1 },
    gold:  { name: 'Gold mine', res: 'gold', amt: 800, rate: 18, w: 2, h: 2 },
    iron:  { name: 'Iron mine', res: 'iron', amt: 800, rate: 18, w: 2, h: 2 },
    stone: { name: 'Quarry', res: 'stone', amt: 600, rate: 18, w: 2, h: 2 }
  };
  D.farmRate = 22;

  D.eras = {
    1: { name: 'Village Era' },
    2: { name: 'City Era', cost: { f: 400, w: 200 }, needAny2: ['barracks', 'granary', 'market'] }
  };
  D.maxEra = 2; // Empire Era arrives with the full game
  D.palette = { obsidian: '#12151C', slate: '#232B3B', bronze: '#C8963E', bone: '#EDE6D6', crimson: '#B5352A', aegean: '#2F7FC1', olive: '#6E8B3D', papyrus: '#D8C9A3' };

  /* ---------- Buildings ---------- */
  D.buildings = {
    gov: { name: 'Government Seat', era: 2, cost: { s: 600, w: 400 }, hp: 2400, time: 90, w: 3, h: 3, pop: 10, sight: 9,
      drop: ['food', 'wood', 'gold', 'iron', 'stone'], trains: ['worker', 'scout'], attack: { dmg: 5, range: 6, cd: 2 }, sign: '',
      card: 'Every city needs a place where leaders meet and decide things. Lose every government seat and the match is over, so guard it well.' },
    house: { name: 'House', era: 1, cost: { w: 30 }, hp: 300, time: 20, w: 2, h: 2, pop: 5, sight: 3, sign: '',
      card: 'Ancient houses were built around a small open courtyard. Families cooked, worked and played there.' },
    farm: { name: 'Farm', era: 1, cost: { w: 60 }, hp: 200, time: 15, w: 2, h: 2, sight: 2, walkable: true, sign: '',
      card: 'Wheat and barley were the main crops. Farmers ploughed with oxen and cut the grain by hand with curved sickles.' },
    granary: { name: 'Granary', era: 1, cost: { w: 100 }, hp: 600, time: 30, w: 2, h: 2, sight: 4, drop: ['food'], sign: '🌾',
      card: 'Grain was stored in dry buildings and big clay jars so the city had food all winter.' },
    lumber: { name: 'Lumber Camp', era: 1, cost: { w: 100 }, hp: 600, time: 30, w: 2, h: 2, sight: 4, drop: ['wood'], sign: '🌲',
      card: 'Wood built houses, ships, spears and bows. Oak and pine were the most useful trees.' },
    mine: { name: 'Mine Camp', era: 1, cost: { w: 100 }, hp: 600, time: 30, w: 2, h: 2, sight: 4, drop: ['gold', 'iron', 'stone'], sign: '⛏',
      card: 'Macedon grew rich from the gold mines of Mount Pangaion. King Philip II used that gold to pay his army.' },
    barracks: { name: 'Barracks', era: 1, cost: { w: 150 }, hp: 1200, time: 40, w: 3, h: 3, sight: 5, trains: 'barracks', sign: '⚔',
      card: 'Soldiers trained together for years. Marching in step and holding the line mattered more than being the strongest.' },
    tower: { name: 'Watchtower', era: 1, cost: { w: 50, s: 50 }, hp: 700, time: 30, w: 1, h: 1, sight: 9, attack: { dmg: 6, range: 7, cd: 1.6 }, sign: '',
      card: 'Lookouts in towers watched the roads and lit signal fires to warn the city.' },
    palisade: { name: 'Wooden Palisade', era: 1, cost: { w: 4 }, hp: 250, time: 4, w: 1, h: 1, sight: 2, wall: true, sign: '',
      card: 'A palisade is a fence of sharpened logs. Roman soldiers could build one around their camp in a single evening.' },
    market: { name: 'Market', era: 2, cost: { w: 175 }, hp: 1400, time: 45, w: 3, h: 3, sight: 5, market: true, sign: '⚖',
      card: 'The Greek agora and the Roman forum were busy open squares full of market stalls, news and arguments.' },
    range: { name: 'Archery Range', era: 2, cost: { w: 150 }, hp: 1200, time: 40, w: 3, h: 3, sight: 5, trains: 'range', sign: '🏹',
      card: 'Archers and slingers practised every day. A good slinger could hit a target the size of a person from far away.' },
    stable: { name: 'Stable', era: 2, cost: { w: 175 }, hp: 1200, time: 40, w: 3, h: 3, sight: 5, trains: 'stable', sign: '🐴',
      card: 'Riders in this age had no stirrups and often no saddle. They gripped the horse with their knees.' },
    blacksmith: { name: 'Blacksmith', era: 2, cost: { w: 150 }, hp: 1000, time: 35, w: 2, h: 2, sight: 4, research: ['weapons1', 'armor1'], sign: '🔨',
      card: 'Smiths heated iron in a charcoal fire until it glowed, then hammered it into sword blades and spear tips.' },
    school: { name: 'School', era: 2, cost: { w: 200 }, hp: 1000, time: 35, w: 2, h: 2, sight: 4, research: ['baskets', 'pickaxes', 'crops', 'builders'], sign: '📜',
      card: 'Greek and Roman children practised writing on wooden tablets covered in wax, using a pointed stick called a stylus.' },
    healer: { name: "Healer's House", era: 2, cost: { w: 150, g: 50 }, hp: 900, time: 35, w: 2, h: 2, sight: 4, heal: true, sign: '🌿',
      card: 'Hippocrates, a Greek doctor born around 460 BC, taught healers to watch their patients carefully and write down what they saw.' },
    stonewall: { name: 'Stone Wall', era: 2, cost: { s: 5 }, hp: 1500, time: 7, w: 1, h: 1, sight: 2, wall: true, sign: '',
      card: 'City walls were made of big cut stone blocks. The walls of some Greek cities were several kilometres long.' }
  };
  // Order of the worker's build menu.
  D.buildMenu = ['house', 'farm', 'granary', 'lumber', 'mine', 'barracks', 'tower', 'palisade',
    'market', 'range', 'stable', 'blacksmith', 'school', 'healer', 'stonewall', 'gov'];

  /* ---------- Research ---------- */
  D.tech = {
    weapons1: { name: 'Iron Weapons', at: 'blacksmith', cost: { f: 100, i: 100 }, time: 40, desc: '+1 attack for soldiers and cavalry' },
    armor1: { name: 'Bronze and Iron Armor', at: 'blacksmith', cost: { f: 100, i: 100 }, time: 40, desc: '+1 armor for soldiers and cavalry' },
    baskets: { name: 'Bigger Baskets', at: 'school', cost: { f: 100, w: 100 }, time: 35, desc: 'Workers carry 15 instead of 10' },
    pickaxes: { name: 'Better Pickaxes', at: 'school', cost: { f: 100, w: 75 }, time: 35, desc: 'Gold, iron and stone +20%' },
    crops: { name: 'Crop Rotation', at: 'school', cost: { f: 75, w: 100 }, time: 35, desc: 'Farms +20%' },
    builders: { name: 'Master Builders', at: 'school', cost: { f: 100, w: 100 }, time: 35, desc: 'Workers build 25% faster' }
  };

  /* ---------- Units ----------
     cls: worker, scout, spear, sword, ranged, cav
     look: how the little soldier is drawn (weapon, shield, helmet, mount) */
  const U = (D.units = {
    worker: { name: 'Worker', at: 'gov', era: 1, cost: { f: 50 }, hp: 25, atk: 2, armor: 0, range: 1, speed: 3, cls: 'worker', time: 12, sight: 5,
      look: { weapon: 'none', shield: 'none', helmet: 'hat' },
      card: 'Most people in the ancient world were farmers. They grew wheat, barley, olives and grapes.' },
    scout: { name: 'Scout Rider', at: 'gov', era: 1, cost: { f: 80 }, hp: 45, atk: 3, armor: 0, range: 1, speed: 5, cls: 'scout', time: 15, sight: 10,
      look: { weapon: 'none', shield: 'none', helmet: 'none', mount: true },
      card: 'Armies sent riders ahead to find water, food and the enemy before the soldiers arrived.' },

    // Kingdom of Macedon
    mac_javelin: { name: 'Agrianian Javelin Thrower', at: 'barracks', era: 1, cost: { f: 40, w: 30 }, hp: 35, atk: 5, armor: 0, range: 4, speed: 4, cls: 'ranged', time: 14,
      look: { weapon: 'javelin', shield: 'crescent', helmet: 'none' },
      card: 'The Agrianians were mountain people from north of Macedon. Alexander the Great trusted them as his best javelin throwers.' },
    mac_phalangite: { name: 'Pezhetairos Phalangite', at: 'barracks', era: 1, cost: { f: 50, i: 20 }, hp: 60, atk: 6, armor: 2, range: 2, speed: 2, cls: 'spear', time: 16,
      look: { weapon: 'pike', shield: 'small', helmet: 'bronze' },
      card: 'The sarissa pike was about 5.5 metres long, about as long as a giraffe is tall. Soldiers needed both hands to hold it.' },
    mac_hypaspist: { name: 'Hypaspist', at: 'barracks', era: 2, cost: { f: 60, i: 30, g: 20 }, hp: 80, atk: 9, armor: 3, range: 1, speed: 3, cls: 'sword', time: 18,
      look: { weapon: 'spear', shield: 'round', helmet: 'crest' },
      card: 'Hypaspist means "shield bearer". These royal foot guards protected the side of the pike phalanx.' },
    mac_archer: { name: 'Cretan Archer', at: 'range', era: 2, cost: { f: 30, w: 50 }, hp: 35, atk: 6, armor: 0, range: 6, speed: 3, cls: 'ranged', time: 16,
      look: { weapon: 'bow', shield: 'none', helmet: 'none' },
      card: 'The island of Crete was famous for its archers. Kings paid them to join their armies.' },
    mac_cavalry: { name: 'Thessalian Cavalry', at: 'stable', era: 2, cost: { f: 80, i: 40 }, hp: 110, atk: 8, armor: 2, range: 1, speed: 4, cls: 'cav', time: 22,
      look: { weapon: 'lance', shield: 'none', helmet: 'bronze', mount: true },
      card: 'The wide plains of Thessaly were perfect for raising horses. Its riders were among the best in the Greek world.' },

    // Roman Republic
    rom_veles: { name: 'Veles', at: 'barracks', era: 1, cost: { f: 40, w: 30 }, hp: 35, atk: 5, armor: 0, range: 4, speed: 4, cls: 'ranged', time: 14,
      look: { weapon: 'javelin', shield: 'smallround', helmet: 'none' },
      card: 'Velites were the youngest Roman soldiers. They ran ahead of the army and threw light javelins.' },
    rom_hastatus: { name: 'Hastatus', at: 'barracks', era: 1, cost: { f: 50, i: 20 }, hp: 65, atk: 7, armor: 2, range: 1, speed: 3, cls: 'sword', time: 16,
      look: { weapon: 'sword', shield: 'oval', helmet: 'crest' },
      card: 'Hastati stood in the front line of the legion. Each carried a big curved shield called a scutum and a short sword called a gladius.' },
    rom_princeps: { name: 'Princeps', at: 'barracks', era: 2, cost: { f: 60, i: 30, g: 15 }, hp: 85, atk: 9, armor: 3, range: 1, speed: 3, cls: 'sword', time: 18,
      look: { weapon: 'sword', shield: 'oval', helmet: 'crest', veteran: true },
      card: 'Principes were experienced soldiers in the second line. When the front line got tired, they stepped forward.' },
    rom_triarius: { name: 'Triarius', at: 'barracks', era: 2, cost: { f: 60, i: 30, g: 20 }, hp: 95, atk: 8, armor: 4, range: 1, speed: 2, cls: 'spear', time: 18,
      look: { weapon: 'spear', shield: 'oval', helmet: 'crest', veteran: true },
      card: 'Triarii were the oldest veterans and the only legionaries with long spears. Romans said "it has come to the triarii" when things got serious.' },
    rom_eques: { name: 'Eques', at: 'stable', era: 2, cost: { f: 80, i: 40 }, hp: 105, atk: 8, armor: 2, range: 1, speed: 4, cls: 'cav', time: 22,
      look: { weapon: 'lance', shield: 'smallround', helmet: 'crest', mount: true },
      card: 'Equites were Romans rich enough to own a horse. They scouted and guarded the sides of the legion.' },

    // Greek city-states
    grk_peltast: { name: 'Peltast', at: 'barracks', era: 1, cost: { f: 40, w: 30 }, hp: 35, atk: 5, armor: 0, range: 4, speed: 4, cls: 'ranged', time: 14,
      look: { weapon: 'javelin', shield: 'crescent', helmet: 'none' },
      card: 'Peltasts are named after their light crescent shield, the pelte. They threw javelins and dodged away.' },
    grk_hoplite: { name: 'Hoplite', at: 'barracks', era: 1, cost: { f: 50, i: 20 }, hp: 70, atk: 6, armor: 3, range: 1, speed: 2, cls: 'spear', time: 16,
      look: { weapon: 'spear', shield: 'round', helmet: 'crest' },
      card: 'Hoplites stood shoulder to shoulder. Each round shield, called an aspis, also protected the soldier standing next to it.' },
    grk_thureophoros: { name: 'Thureophoros', at: 'barracks', era: 2, cost: { f: 55, i: 25, g: 10 }, hp: 80, atk: 8, armor: 2, range: 1, speed: 3, cls: 'sword', time: 18,
      look: { weapon: 'spear', shield: 'oval', helmet: 'bronze' },
      card: 'From about 280 BC many Greek soldiers switched to a lighter oval shield called the thureos.' },
    grk_slinger: { name: 'Rhodian Slinger', at: 'range', era: 2, cost: { f: 40, s: 20 }, hp: 35, atk: 6, armor: 0, range: 6, speed: 3, cls: 'ranged', time: 16,
      look: { weapon: 'sling', shield: 'none', helmet: 'none' },
      card: 'Slingers from the island of Rhodes could throw lead bullets farther than many archers could shoot.' },
    grk_cavalry: { name: 'Tarantine Cavalry', at: 'stable', era: 2, cost: { f: 80, w: 30, i: 20 }, hp: 90, atk: 6, armor: 1, range: 4, speed: 5, cls: 'cav', time: 22,
      look: { weapon: 'javelin', shield: 'smallround', helmet: 'bronze', mount: true },
      card: 'Riders from the city of Taras in southern Italy threw javelins from horseback, then rode away before anyone could catch them.' }
  });
  for (const id in U) { U[id].id = id; if (!U[id].sight) U[id].sight = U[id].cls === 'ranged' ? 7 : 6; }
  for (const id in D.buildings) D.buildings[id].id = id;
  for (const id in D.tech) D.tech[id].id = id;

  // Counter triangle: attacker class -> defender class -> damage multiplier.
  D.counters = {
    spear: { cav: 2, scout: 2 },
    cav: { ranged: 1.75, worker: 1.25 },
    ranged: { spear: 1.5, sword: 1.5 },
    sword: { ranged: 1.5, spear: 1.15 },
    scout: {}, worker: {}
  };
  D.classNames = { worker: 'Worker', scout: 'Scout', spear: 'Spears', sword: 'Swords', ranged: 'Ranged', cav: 'Cavalry' };
  D.strongVs = { spear: 'Cavalry', cav: 'Ranged', ranged: 'Spears and swords', sword: 'Ranged up close', scout: '', worker: '' };

  /* ---------- Nations ---------- */
  D.nations = {
    grk: { name: 'Greek city-states', short: 'Greeks', level: 'Good for beginners', govName: 'Agora and Council House',
      style: 'Strong defense. Hoplites lock their shields into a wall.',
      bonus: 'Tough hoplites, and Schools research 20% faster.',
      units: { barracks: ['grk_peltast', 'grk_hoplite', 'grk_thureophoros'], range: ['grk_slinger'], stable: ['grk_cavalry'] },
      mods: { schoolSpeed: 1.2 },
      card: 'Greek city-states like Athens, Sparta and Corinth invented the hoplite phalanx. Athens ruled the sea with fast rowing ships called triremes.' },
    rom: { name: 'Roman Republic', short: 'Romans', level: 'Medium', govName: 'Forum and Senate House',
      style: 'Flexible and organised. Roman engineers build faster than anyone.',
      bonus: 'Buildings go up 20% faster, and Blacksmith upgrades cost 15% less.',
      units: { barracks: ['rom_veles', 'rom_hastatus', 'rom_princeps', 'rom_triarius'], range: [], stable: ['rom_eques'] },
      mods: { buildSpeed: 1.2, smithCost: 0.85 },
      card: 'Rome defeated Macedon at Cynoscephalae in 197 BC and at Pydna in 168 BC. Its flexible legion beat the stiff pike phalanx on rough ground.' },
    mac: { name: 'Kingdom of Macedon', short: 'Macedonians', level: 'Advanced', govName: 'Royal Palace',
      style: 'Hammer and anvil. Pikes hold the enemy while cavalry charges from the side.',
      bonus: 'Cavalry hits 15% harder and trains 10% faster, and Stables cost 25% less.',
      units: { barracks: ['mac_javelin', 'mac_phalangite', 'mac_hypaspist'], range: ['mac_archer'], stable: ['mac_cavalry'] },
      mods: { cavAttack: 1.15, stableCost: 0.75, cavTrain: 1.1 },
      card: 'Philip II rebuilt the army of Macedon around 359 BC. His son Alexander the Great led it all the way to Egypt and India.' }
  };
  D.govCards = {
    grk: 'In Athens a council of 500 citizens met in the Council House, the Bouleuterion, beside the busy agora.',
    rom: 'The Roman Senate met in a hall called the Curia, right next to the Forum in the middle of the city.',
    mac: 'The kings of Macedon ruled from great palaces at Pella and Aigai, with floors made of pebble mosaics.'
  };

  D.maps = {
    thessaly: { name: 'Plains of Thessaly', size: 96,
      tip: 'Wide open land! Build walls near the river crossings.',
      card: 'Thessaly is a wide, flat plain in northern Greece, ringed by mountains. In 197 BC the Romans and Macedonians fought on its low hills at Cynoscephalae, which means "dog heads".' }
  };

  /* ---------- Computer opponents ---------- */
  D.difficulty = {
    recruit: { name: 'Recruit', gather: 0.6, firstAttack: 900, size: [4, 6], workers: { 1: 8, 2: 12 }, interval: 240, retreatAt: 0.5, maxArmy: 12 },
    soldier: { name: 'Soldier', gather: 0.8, firstAttack: 600, size: [8, 12], workers: { 1: 11, 2: 18 }, interval: 200, retreatAt: 0, maxArmy: 22 }
  };

  // Banners: a colour plus a shape, so colour-blind players can tell teams apart.
  // Each nation flies its own; when a nation is picked twice, the later players get the spare banners.
  D.teams = {
    grk: { name: 'Blue', color: '#2F7FC1', dark: '#174A78', shape: 'circle', art: 'banner_grk' },
    rom: { name: 'Red', color: '#B5352A', dark: '#6E1B14', shape: 'square', art: 'banner_rom' },
    mac: { name: 'Gold', color: '#D9A62E', dark: '#7C5519', shape: 'star', art: 'banner_mac' },
    alt: { name: 'Green', color: '#2E9C7C', dark: '#145C47', shape: 'triangle', art: 'banner_alt' },
    alt2: { name: 'Purple', color: '#8B5FBF', dark: '#4B2E73', shape: 'diamond', art: 'banner_alt' },
    alt3: { name: 'White', color: '#D9D2C0', dark: '#7A7362', shape: 'cross', art: 'banner_alt' }
  };
  D.teamOf = function (player) { return D.teams[player.banner] || D.teams[player.nation]; };
  D.assignBanners = function (players) {
    const used = {}, spare = ['alt', 'alt2', 'alt3'];
    for (const p of players) { if (p.banner) used[p.banner] = 1; }
    for (const p of players) { if (p.banner) continue; p.banner = used[p.nation] ? spare.find(k => !used[k]) || 'alt3' : p.nation; used[p.banner] = 1; }
  };

  D.tips = [
    'Try building more spearmen to stop cavalry.',
    'Javelin throwers and archers are strong against slow soldiers with spears and swords.',
    'More workers means more food, wood and iron. Keep your Government Seat busy.',
    'A Watchtower near your Government Seat helps stop early raids.',
    'Cavalry is great for chasing archers and javelin throwers.',
    'Build houses before you run out of room for new people.'
  ];

  /* ---------- Helpers ---------- */
  D.cost = function (def, player) {
    const c = Object.assign({}, def.cost);
    const mods = D.nations[player.nation].mods;
    let k = 1;
    if (def.id === 'stable' && mods.stableCost) k = mods.stableCost;
    if (def.at === 'blacksmith' && D.tech[def.id] && mods.smithCost) k = mods.smithCost;
    if (k !== 1) for (const key in c) c[key] = Math.round(c[key] * k);
    return c;
  };
  D.costText = function (c) {
    return Object.keys(c).map(k => c[k] + ' ' + D.resNames[D.costKeys[k]]).join(', ');
  };
  D.trainList = function (bdef, player) {
    if (!bdef.trains) return [];
    const list = Array.isArray(bdef.trains) ? bdef.trains : (D.nations[player.nation].units[bdef.trains] || []);
    return list;
  };
})(globalThis.LE = globalThis.LE || {});
