export type Category = 'star' | 'planet' | 'dwarf' | 'exoplanet';
export type MapView = 'solar' | 'beyond';
export type MazeTheme = 'solar' | 'rocky' | 'gas' | 'ice' | 'kuiper' | 'nebula';
export type ActiveKind = 'flare' | 'dash' | 'cloak' | 'freeze' | 'boost' | 'scatter';

export interface Spot {
  /** Position on the sphere, -1..1 (x) and -1..1 (y). */
  x: number;
  y: number;
  /** Radius as a fraction of the body radius. */
  r: number;
  color: string;
  alpha?: number;
}

export interface Visual {
  base: string;
  shade: string;
  bands?: string[];
  spots?: Spot[];
  /** How fast surface features drift across the face (units per second). */
  spin?: number;
  rings?: { color: string; tilt: number };
  glow?: string;
  /** Horizontal stretch (Haumea is egg-shaped). */
  stretch?: number;
  moon?: boolean;
  heart?: boolean;
}

export interface Orbit {
  /** Id of the body or host star it orbits. Omitted = orbits the Sun. */
  parent?: string;
  radius: number;
  /** Seconds for one lap on the map. */
  period: number;
  phase: number;
  ecc?: number;
  /** Rotation of the ellipse, radians. */
  peri?: number;
}

export interface ActiveAbility {
  kind: ActiveKind;
  /** Seconds between uses. */
  cooldown: number;
  /** Flare: radius in tiles. Dash: tiles. Others: duration in seconds. */
  power: number;
}

export interface Ability {
  name: string;
  description: string;
  speed: number;
  magnet?: number;
  shields?: number;
  extraLives?: number;
  powerMult?: number;
  scoreMult?: number;
  active?: ActiveAbility;
}

export interface Fact {
  label: string;
  value: string;
}

export interface Body {
  id: string;
  name: string;
  category: Category;
  view: MapView;
  /** Radius on the map, in map units. */
  size: number;
  visual: Visual;
  /** Moving bodies orbit something. */
  orbit?: Orbit;
  /** Fixed bodies (stars in the Beyond view) sit at a point. */
  home?: { x: number; y: number };
  distance?: string;
  blurb: string;
  facts: Fact[];
  funFact: string;
  ability: Ability;
  theme: MazeTheme;
}

/** Non-playable stars drawn in the Beyond view so their planets have something to orbit. */
export interface HostStar {
  id: string;
  name: string;
  home: { x: number; y: number };
  size: number;
  visual: Visual;
  distance: string;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  star: 'Star',
  planet: 'Planet',
  dwarf: 'Dwarf planet',
  exoplanet: 'Exoplanet',
};

export const BODIES: Body[] = [
  // ───────────────────────── The Sun ─────────────────────────
  {
    id: 'sun',
    name: 'The Sun',
    category: 'star',
    view: 'solar',
    size: 30,
    home: { x: 0, y: 0 },
    visual: {
      base: '#ffc93c',
      shade: '#ff7300',
      glow: 'rgba(255,190,60,0.55)',
      spin: 0.05,
      spots: [
        { x: -0.4, y: 0.5, r: 0.1, color: '#e86a00', alpha: 0.5 },
        { x: 0.5, y: -0.55, r: 0.08, color: '#e86a00', alpha: 0.5 },
        { x: 0.9, y: 0.3, r: 0.12, color: '#ffe27a', alpha: 0.6 },
      ],
    },
    blurb: 'Our home star — a giant ball of glowing hydrogen and helium that keeps every planet in line.',
    facts: [
      { label: 'Type', value: 'Yellow dwarf star (G-type)' },
      { label: 'Size', value: '109 × wider than Earth' },
      { label: 'Age', value: 'About 4.6 billion years' },
      { label: 'Surface', value: 'About 5,500 °C' },
    ],
    funFact: 'The Sun holds 99.8% of all the mass in the Solar System.',
    ability: {
      name: 'Solar Flare',
      description: 'Big and a little slow, but press the ability key to blast every enemy near you back to the nebula.',
      speed: 0.85,
      active: { kind: 'flare', cooldown: 15, power: 3.5 },
    },
    theme: 'solar',
  },

  // ───────────────────────── Planets ─────────────────────────
  {
    id: 'mercury',
    name: 'Mercury',
    category: 'planet',
    view: 'solar',
    size: 5,
    orbit: { radius: 62, period: 9, phase: 0.6 },
    visual: {
      base: '#b6aba1',
      shade: '#665d55',
      spin: 0.04,
      spots: [
        { x: -0.45, y: -0.5, r: 0.16, color: '#8a8078' },
        { x: 0.55, y: 0.45, r: 0.12, color: '#8a8078' },
        { x: 0.75, y: -0.3, r: 0.09, color: '#8a8078' },
        { x: -0.7, y: 0.4, r: 0.1, color: '#8a8078' },
      ],
    },
    blurb: 'The smallest planet and the closest to the Sun. It zips around faster than any other planet.',
    facts: [
      { label: 'Size', value: '0.38 × Earth' },
      { label: 'Year', value: '88 Earth days' },
      { label: 'Distance', value: '58 million km from the Sun' },
      { label: 'Moons', value: 'None' },
    ],
    funFact: 'From sunrise to sunrise, one day on Mercury lasts 176 Earth days — two of its years!',
    ability: {
      name: 'Quicksilver',
      description: 'The fastest chomper in the Solar System: moves 25% faster than normal.',
      speed: 1.25,
    },
    theme: 'rocky',
  },
  {
    id: 'venus',
    name: 'Venus',
    category: 'planet',
    view: 'solar',
    size: 8,
    orbit: { radius: 88, period: 15, phase: 2.2 },
    visual: {
      base: '#f0d49a',
      shade: '#c08a44',
      bands: ['#e6c27e', '#f7e3b8', '#ddb06a'],
      spin: -0.03,
    },
    blurb: 'Wrapped in thick, toxic clouds that trap heat, Venus is the hottest planet of all.',
    facts: [
      { label: 'Size', value: '0.95 × Earth' },
      { label: 'Year', value: '225 Earth days' },
      { label: 'Surface', value: 'About 465 °C' },
      { label: 'Moons', value: 'None' },
    ],
    funFact: 'Venus spins backwards, and one spin takes longer than its whole year.',
    ability: {
      name: 'Cloud Cover',
      description: 'Press the ability key to vanish into thick clouds for 4 seconds. Enemies lose track of you and pass straight through.',
      speed: 1,
      active: { kind: 'cloak', cooldown: 18, power: 4 },
    },
    theme: 'rocky',
  },
  {
    id: 'earth',
    name: 'Earth',
    category: 'planet',
    view: 'solar',
    size: 8.5,
    orbit: { radius: 116, period: 21, phase: 4.1 },
    visual: {
      base: '#3b7dd8',
      shade: '#173a78',
      spin: 0.12,
      moon: true,
      spots: [
        { x: -0.45, y: -0.15, r: 0.32, color: '#4caf50' },
        { x: -0.25, y: 0.35, r: 0.22, color: '#5cbf5f' },
        { x: 0.5, y: -0.3, r: 0.28, color: '#4caf50' },
        { x: 1.2, y: 0.25, r: 0.3, color: '#7cb342' },
        { x: 0.05, y: -0.85, r: 0.22, color: '#ffffff', alpha: 0.85 },
        { x: 0.2, y: 0.1, r: 0.18, color: '#ffffff', alpha: 0.45 },
      ],
    },
    blurb: 'Our home planet — the only world we know of with oceans on its surface and life.',
    facts: [
      { label: 'Size', value: '12,742 km across' },
      { label: 'Year', value: '365.25 days' },
      { label: 'Distance', value: '150 million km from the Sun' },
      { label: 'Moons', value: '1 — the Moon' },
    ],
    funFact: 'The Moon is slowly drifting away from Earth — about 3.8 cm every year.',
    ability: {
      name: 'Moon Guard',
      description: 'The Moon orbits you and blocks one enemy hit each level.',
      speed: 1,
      shields: 1,
    },
    theme: 'rocky',
  },
  {
    id: 'mars',
    name: 'Mars',
    category: 'planet',
    view: 'solar',
    size: 6.5,
    orbit: { radius: 146, period: 30, phase: 1.1 },
    visual: {
      base: '#d9603b',
      shade: '#6e2412',
      spin: 0.1,
      spots: [
        { x: 0, y: -0.92, r: 0.3, color: '#ffffff', alpha: 0.9 },
        { x: -0.4, y: 0.2, r: 0.25, color: '#a3402a' },
        { x: 0.6, y: 0.4, r: 0.18, color: '#a3402a' },
        { x: 1.3, y: -0.2, r: 0.22, color: '#b24a30' },
      ],
    },
    blurb: 'The rusty red planet, home to giant volcanoes, deep canyons and planet-wide dust storms.',
    facts: [
      { label: 'Size', value: '0.53 × Earth' },
      { label: 'Year', value: '687 Earth days' },
      { label: 'Distance', value: '228 million km from the Sun' },
      { label: 'Moons', value: '2 — Phobos and Deimos' },
    ],
    funFact: 'Olympus Mons on Mars is about 22 km tall — two and a half times the height of Mount Everest.',
    ability: {
      name: 'Dust Storm',
      description: 'A little quick on its feet. Press the ability key to hide in a dust storm for 3 seconds.',
      speed: 1.05,
      active: { kind: 'cloak', cooldown: 14, power: 3 },
    },
    theme: 'rocky',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    category: 'planet',
    view: 'solar',
    size: 18,
    orbit: { radius: 236, period: 60, phase: 3.3 },
    visual: {
      base: '#d9b78c',
      shade: '#86603c',
      bands: ['#c4895a', '#f1ddc0', '#b06f44', '#eed3ae', '#c4895a'],
      spin: 0.08,
      spots: [{ x: 0.35, y: 0.35, r: 0.2, color: '#c1502e', alpha: 0.95 }],
    },
    blurb: 'The king of the planets — a gas giant so big that all the other planets could fit inside it.',
    facts: [
      { label: 'Size', value: '11 × wider than Earth' },
      { label: 'Year', value: '11.9 Earth years' },
      { label: 'Distance', value: '778 million km from the Sun' },
      { label: 'Moons', value: '95+' },
    ],
    funFact: 'The Great Red Spot is a storm wider than Earth that has raged for hundreds of years.',
    ability: {
      name: 'Gravity Well',
      description: 'Jupiter\u2019s huge gravity pulls in stardust from 2.5 tiles away.',
      speed: 0.95,
      magnet: 2.5,
    },
    theme: 'gas',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    category: 'planet',
    view: 'solar',
    size: 15.5,
    orbit: { radius: 296, period: 85, phase: 5.2 },
    visual: {
      base: '#ead292',
      shade: '#a3803f',
      bands: ['#d8b874', '#f4e3b5', '#cfae68'],
      spin: 0.06,
      rings: { color: '#d9c18b', tilt: -0.35 },
    },
    blurb: 'The jewel of the Solar System, famous for its huge, sparkling rings of ice and rock.',
    facts: [
      { label: 'Size', value: '9.1 × wider than Earth' },
      { label: 'Year', value: '29.4 Earth years' },
      { label: 'Distance', value: '1.4 billion km from the Sun' },
      { label: 'Moons', value: '270+' },
    ],
    funFact: 'Saturn is less dense than water — in a big enough bathtub, it would float!',
    ability: {
      name: 'Ring Shield',
      description: 'Saturn\u2019s rings absorb one enemy hit each level.',
      speed: 1,
      shields: 1,
    },
    theme: 'gas',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    category: 'planet',
    view: 'solar',
    size: 11.5,
    orbit: { radius: 352, period: 115, phase: 0.3 },
    visual: {
      base: '#a4e6ea',
      shade: '#4c9fac',
      rings: { color: '#cfefff', tilt: 1.35 },
      spin: 0.02,
    },
    blurb: 'An icy giant that spins on its side, like a ball rolling around the Sun.',
    facts: [
      { label: 'Size', value: '4 × wider than Earth' },
      { label: 'Year', value: '84 Earth years' },
      { label: 'Tilt', value: 'About 98° — on its side' },
      { label: 'Coldest air', value: 'About −224 °C' },
    ],
    funFact: 'Each pole of Uranus gets about 42 years of sunlight, then 42 years of darkness.',
    ability: {
      name: 'Sideways Roll',
      description: 'Press the ability key to roll up to 4 tiles in an instant, eating stardust on the way.',
      speed: 1,
      active: { kind: 'dash', cooldown: 6, power: 4 },
    },
    theme: 'ice',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    category: 'planet',
    view: 'solar',
    size: 11,
    orbit: { radius: 404, period: 140, phase: 2.6 },
    visual: {
      base: '#4170ee',
      shade: '#182a86',
      bands: ['#5a85f5', '#3460d8'],
      spin: 0.1,
      spots: [
        { x: -0.3, y: 0.3, r: 0.2, color: '#1b2f8f', alpha: 0.9 },
        { x: 0.4, y: -0.5, r: 0.1, color: '#ffffff', alpha: 0.6 },
      ],
    },
    blurb: 'The farthest planet from the Sun — a deep-blue ice giant with the wildest winds around.',
    facts: [
      { label: 'Size', value: '3.9 × wider than Earth' },
      { label: 'Year', value: '165 Earth years' },
      { label: 'Distance', value: '4.5 billion km from the Sun' },
      { label: 'Winds', value: 'Up to about 2,000 km/h' },
    ],
    funFact: 'Neptune was found in 1846 using maths, before anyone had seen it through a telescope.',
    ability: {
      name: 'Supersonic Winds',
      description: 'Press the ability key to ride the wind at 60% extra speed for 3 seconds.',
      speed: 1,
      active: { kind: 'boost', cooldown: 12, power: 3 },
    },
    theme: 'ice',
  },

  // ───────────────────────── Dwarf planets ─────────────────────────
  {
    id: 'ceres',
    name: 'Ceres',
    category: 'dwarf',
    view: 'solar',
    size: 4,
    orbit: { radius: 184, period: 42, phase: 0.9 },
    visual: {
      base: '#8e8b86',
      shade: '#46443f',
      spin: 0.05,
      spots: [
        { x: 0.3, y: -0.2, r: 0.08, color: '#ffffff', alpha: 0.95 },
        { x: -0.5, y: 0.4, r: 0.18, color: '#6f6c67' },
      ],
    },
    blurb: 'The biggest object in the asteroid belt between Mars and Jupiter, and the closest dwarf planet to the Sun.',
    facts: [
      { label: 'Size', value: 'About 940 km across' },
      { label: 'Year', value: '4.6 Earth years' },
      { label: 'Home', value: 'The asteroid belt' },
      { label: 'Found', value: '1801' },
    ],
    funFact: 'The bright spots in Ceres\u2019 Occator crater are salty deposits left behind by briny water.',
    ability: {
      name: 'Belt Survivor',
      description: 'Tough enough to survive the asteroid belt: starts with an extra life.',
      speed: 1,
      extraLives: 1,
    },
    theme: 'rocky',
  },
  {
    id: 'pluto',
    name: 'Pluto',
    category: 'dwarf',
    view: 'solar',
    size: 4.5,
    orbit: { radius: 452, period: 170, phase: 4.6, ecc: 0.12, peri: 0.8 },
    visual: {
      base: '#d7bd9c',
      shade: '#77604b',
      heart: true,
      spots: [{ x: 0.55, y: -0.45, r: 0.2, color: '#8c6a50', alpha: 0.7 }],
    },
    blurb: 'Once called the ninth planet, Pluto is an icy world in the Kuiper Belt with a giant heart on its surface.',
    facts: [
      { label: 'Size', value: 'About 2,377 km across' },
      { label: 'Year', value: '248 Earth years' },
      { label: 'Home', value: 'The Kuiper Belt' },
      { label: 'Moons', value: '5 — the biggest is Charon' },
    ],
    funFact: 'Pluto\u2019s famous \u201cheart\u201d is a huge plain of frozen nitrogen ice.',
    ability: {
      name: 'Icy Heart',
      description: 'Supernova cores last 60% longer, so you have more time to chase enemies.',
      speed: 1,
      powerMult: 1.6,
    },
    theme: 'kuiper',
  },
  {
    id: 'haumea',
    name: 'Haumea',
    category: 'dwarf',
    view: 'solar',
    size: 4,
    orbit: { radius: 470, period: 185, phase: 1.7, ecc: 0.1, peri: 2.4 },
    visual: {
      base: '#e9eef5',
      shade: '#8e9bad',
      stretch: 1.35,
      spin: 0.35,
      spots: [{ x: 0.3, y: 0.1, r: 0.22, color: '#a84646', alpha: 0.8 }],
    },
    blurb: 'An egg-shaped dwarf planet that spins so fast it has stretched itself out.',
    facts: [
      { label: 'Size', value: 'About 2,100 km at its longest' },
      { label: 'Day', value: 'Under 4 hours' },
      { label: 'Year', value: '284 Earth years' },
      { label: 'Moons', value: '2, plus a thin ring' },
    ],
    funFact: 'Haumea is one of the fastest-spinning big objects in the Solar System.',
    ability: {
      name: 'Spin Bonus',
      description: 'Spins up extra points: every score is worth 50% more.',
      speed: 1.05,
      scoreMult: 1.5,
    },
    theme: 'kuiper',
  },
  {
    id: 'makemake',
    name: 'Makemake',
    category: 'dwarf',
    view: 'solar',
    size: 4,
    orbit: { radius: 488, period: 200, phase: 3.0, ecc: 0.08, peri: 4.0 },
    visual: {
      base: '#cf9168',
      shade: '#6a3f2c',
      spin: 0.04,
      spots: [{ x: -0.4, y: -0.3, r: 0.22, color: '#e3b28f', alpha: 0.7 }],
    },
    blurb: 'A reddish-brown dwarf planet in the far, freezing Kuiper Belt.',
    facts: [
      { label: 'Size', value: 'About 1,430 km across' },
      { label: 'Year', value: 'About 305 Earth years' },
      { label: 'Surface', value: 'Around −240 °C' },
      { label: 'Moons', value: '1 small moon' },
    ],
    funFact: 'Makemake was spotted just after Easter in 2005, so its team nicknamed it \u201cEasterbunny\u201d.',
    ability: {
      name: 'Deep Freeze',
      description: 'Press the ability key to freeze every enemy solid for 4 seconds.',
      speed: 1,
      active: { kind: 'freeze', cooldown: 18, power: 4 },
    },
    theme: 'kuiper',
  },
  {
    id: 'eris',
    name: 'Eris',
    category: 'dwarf',
    view: 'solar',
    size: 4.5,
    orbit: { radius: 540, period: 240, phase: 5.6, ecc: 0.22, peri: 5.4 },
    visual: {
      base: '#eef0f4',
      shade: '#949ba6',
      spin: 0.03,
      spots: [{ x: 0.4, y: 0.5, r: 0.16, color: '#c9ced6' }],
    },
    blurb: 'A bright, icy dwarf planet far beyond Pluto — and a little heavier than Pluto, too.',
    facts: [
      { label: 'Size', value: 'About 2,326 km across' },
      { label: 'Year', value: 'About 557 Earth years' },
      { label: 'Found', value: '2005' },
      { label: 'Moons', value: '1 — Dysnomia' },
    ],
    funFact: 'Finding Eris made astronomers decide what a \u201cplanet\u201d is — and Pluto became a dwarf planet in 2006.',
    ability: {
      name: 'Discord',
      description: 'Named after the goddess of discord. Press the ability key to make every enemy panic and become chompable for 3.5 seconds.',
      speed: 1,
      active: { kind: 'scatter', cooldown: 22, power: 3.5 },
    },
    theme: 'kuiper',
  },

  // ───────────────────────── Beyond: other stars and exoplanets ─────────────────────────
  {
    id: 'proxima-centauri',
    name: 'Proxima Centauri',
    category: 'star',
    view: 'beyond',
    size: 9,
    home: { x: -150, y: -60 },
    distance: '4.2 light-years',
    visual: {
      base: '#ff6a3d',
      shade: '#a3221a',
      glow: 'rgba(255,90,50,0.5)',
      spin: 0.06,
      spots: [{ x: -0.3, y: 0.4, r: 0.15, color: '#c73a22', alpha: 0.6 }],
    },
    blurb: 'A small red dwarf star, and the closest star to the Sun.',
    facts: [
      { label: 'Type', value: 'Red dwarf star' },
      { label: 'Distance', value: '4.2 light-years' },
      { label: 'Size', value: 'About 0.15 × the Sun' },
      { label: 'Planets', value: 'At least 2' },
    ],
    funFact: 'Proxima is a \u201cflare star\u201d: sudden outbursts can make it many times brighter for a few minutes.',
    ability: {
      name: 'Flare Star',
      description: 'Small flares that recharge fast: blast nearby enemies every 8 seconds.',
      speed: 0.95,
      active: { kind: 'flare', cooldown: 8, power: 2.2 },
    },
    theme: 'nebula',
  },
  {
    id: 'proxima-b',
    name: 'Proxima b',
    category: 'exoplanet',
    view: 'beyond',
    size: 4,
    orbit: { parent: 'proxima-centauri', radius: 26, period: 7, phase: 1 },
    visual: {
      base: '#a0704f',
      shade: '#3e241a',
      spin: 0.03,
      spots: [{ x: -0.5, y: 0, r: 0.5, color: '#c9a07a', alpha: 0.5 }],
    },
    blurb: 'The closest known exoplanet to Earth, circling in its star\u2019s habitable zone.',
    facts: [
      { label: 'Mass', value: 'At least 1.07 × Earth' },
      { label: 'Year', value: '11.2 Earth days' },
      { label: 'Distance', value: '4.2 light-years' },
      { label: 'Found', value: '2016' },
    ],
    funFact: 'Proxima b is probably tidally locked: one side always faces its star, the other is in endless night.',
    ability: {
      name: 'Tidal Lock',
      description: 'Braced against its star: blocks one enemy hit each level, and cores last 20% longer.',
      speed: 1,
      shields: 1,
      powerMult: 1.2,
    },
    theme: 'nebula',
  },
  {
    id: 'sirius',
    name: 'Sirius',
    category: 'star',
    view: 'beyond',
    size: 16,
    home: { x: 150, y: 90 },
    distance: '8.6 light-years',
    visual: {
      base: '#e9f3ff',
      shade: '#86aef5',
      glow: 'rgba(170,210,255,0.7)',
      spin: 0.05,
    },
    blurb: 'The brightest star in the night sky, in the constellation Canis Major — the \u201cDog Star\u201d.',
    facts: [
      { label: 'Type', value: 'Hot white star (A-type)' },
      { label: 'Distance', value: '8.6 light-years' },
      { label: 'Brightness', value: 'About 25 × the Sun' },
      { label: 'Companion', value: 'Sirius B, a white dwarf' },
    ],
    funFact: 'Sirius has a tiny partner, Sirius B: a white dwarf about the size of Earth but almost as heavy as the Sun.',
    ability: {
      name: 'Dazzle',
      description: 'Press the ability key to dazzle every enemy so they freeze for 3 seconds.',
      speed: 1,
      active: { kind: 'freeze', cooldown: 16, power: 3 },
    },
    theme: 'nebula',
  },
  {
    id: 'trappist-1',
    name: 'TRAPPIST-1',
    category: 'star',
    view: 'beyond',
    size: 8,
    home: { x: 300, y: -150 },
    distance: '40 light-years',
    visual: {
      base: '#d83a2e',
      shade: '#5e0d0d',
      glow: 'rgba(230,60,40,0.5)',
      spin: 0.04,
    },
    blurb: 'A tiny, cool red star with a family of seven Earth-sized planets.',
    facts: [
      { label: 'Type', value: 'Ultra-cool red dwarf' },
      { label: 'Distance', value: 'About 40 light-years' },
      { label: 'Size', value: 'Only a bit bigger than Jupiter' },
      { label: 'Planets', value: '7 rocky worlds' },
    ],
    funFact: 'All seven TRAPPIST-1 planets orbit closer to their star than Mercury does to our Sun.',
    ability: {
      name: 'Seven Worlds',
      description: 'Its planet family helps out: pulls in stardust from 1.8 tiles away and earns 20% more points.',
      speed: 1,
      magnet: 1.8,
      scoreMult: 1.2,
    },
    theme: 'nebula',
  },
  {
    id: 'trappist-1e',
    name: 'TRAPPIST-1e',
    category: 'exoplanet',
    view: 'beyond',
    size: 3.6,
    orbit: { parent: 'trappist-1', radius: 30, period: 9, phase: 2.5 },
    visual: {
      base: '#4f8fa8',
      shade: '#1c3a48',
      spin: 0.08,
      spots: [
        { x: -0.3, y: -0.2, r: 0.25, color: '#7aa36a', alpha: 0.8 },
        { x: 0.6, y: 0.4, r: 0.2, color: '#ffffff', alpha: 0.5 },
      ],
    },
    blurb: 'A rocky world in TRAPPIST-1\u2019s habitable zone — one of the best places to look for liquid water.',
    facts: [
      { label: 'Size', value: 'About 0.92 × Earth' },
      { label: 'Year', value: '6.1 Earth days' },
      { label: 'Distance', value: 'About 40 light-years' },
      { label: 'Found', value: '2017' },
    ],
    funFact: 'From TRAPPIST-1e, the other planets would look as big as our Moon — or bigger — in the sky.',
    ability: {
      name: 'Habitable Zone',
      description: 'Just right for survival: starts with an extra life and moves 5% faster.',
      speed: 1.05,
      extraLives: 1,
    },
    theme: 'nebula',
  },
  {
    id: '51-pegasi-b',
    name: '51 Pegasi b',
    category: 'exoplanet',
    view: 'beyond',
    size: 6,
    orbit: { parent: '51-pegasi', radius: 24, period: 3, phase: 0 },
    visual: {
      base: '#e0642c',
      shade: '#6e1a08',
      bands: ['#f08a4a', '#b8441a', '#f5a066'],
      glow: 'rgba(255,120,60,0.25)',
      spin: 0.25,
    },
    blurb: 'The first planet ever found circling a Sun-like star — a scorching \u201chot Jupiter\u201d.',
    facts: [
      { label: 'Mass', value: 'About half of Jupiter' },
      { label: 'Year', value: '4.2 Earth days' },
      { label: 'Distance', value: 'About 50 light-years' },
      { label: 'Found', value: '1995' },
    ],
    funFact: 'Its discovery won the 2019 Nobel Prize in Physics.',
    ability: {
      name: 'Four-Day Year',
      description: 'It whips around its star every 4 days: moves 30% faster.',
      speed: 1.3,
    },
    theme: 'nebula',
  },
  {
    id: 'kepler-452b',
    name: 'Kepler-452b',
    category: 'exoplanet',
    view: 'beyond',
    size: 6,
    orbit: { parent: 'kepler-452', radius: 46, period: 26, phase: 3.9 },
    visual: {
      base: '#5aa58a',
      shade: '#1f4c3b',
      spin: 0.07,
      spots: [
        { x: -0.4, y: -0.3, r: 0.25, color: '#ffffff', alpha: 0.5 },
        { x: 0.4, y: 0.3, r: 0.3, color: '#3d7d5f', alpha: 0.9 },
      ],
    },
    blurb: 'Nicknamed \u201cEarth\u2019s cousin\u201d: a bigger world circling a Sun-like star in its habitable zone.',
    facts: [
      { label: 'Size', value: 'About 1.6 × Earth' },
      { label: 'Year', value: '385 Earth days' },
      { label: 'Distance', value: 'About 1,400 light-years' },
      { label: 'Found', value: '2015 (still being checked)' },
    ],
    funFact: 'Its star is about 1.5 billion years older than our Sun.',
    ability: {
      name: 'Earth\u2019s Cousin',
      description: 'Big and sturdy: blocks one hit each level and starts with an extra life, but moves 5% slower.',
      speed: 0.95,
      shields: 1,
      extraLives: 1,
    },
    theme: 'nebula',
  },
  {
    id: 'betelgeuse',
    name: 'Betelgeuse',
    category: 'star',
    view: 'beyond',
    size: 55,
    home: { x: -380, y: -250 },
    distance: '550–700 light-years',
    visual: {
      base: '#ff5a2a',
      shade: '#8e1709',
      glow: 'rgba(255,80,40,0.6)',
      spin: 0.02,
      spots: [
        { x: -0.4, y: -0.3, r: 0.3, color: '#ff8a4a', alpha: 0.5 },
        { x: 0.5, y: 0.4, r: 0.25, color: '#c3300f', alpha: 0.6 },
      ],
    },
    blurb: 'A red supergiant in the shoulder of Orion — one of the biggest stars you can see with your own eyes.',
    facts: [
      { label: 'Type', value: 'Red supergiant' },
      { label: 'Distance', value: 'About 550–700 light-years' },
      { label: 'Size', value: 'Hundreds of times wider than the Sun' },
      { label: 'Future', value: 'Will explode as a supernova' },
    ],
    funFact: 'If Betelgeuse took the Sun\u2019s place, it would swallow Mercury, Venus, Earth and Mars.',
    ability: {
      name: 'Supergiant Blast',
      description: 'Very slow, but its huge flare blasts every enemy within 5 tiles.',
      speed: 0.75,
      active: { kind: 'flare', cooldown: 18, power: 5 },
    },
    theme: 'nebula',
  },
];

export const HOST_STARS: HostStar[] = [
  {
    id: '51-pegasi',
    name: '51 Pegasi',
    home: { x: -320, y: 180 },
    size: 12,
    distance: '50 light-years',
    visual: { base: '#ffe08a', shade: '#e0a030', glow: 'rgba(255,220,120,0.5)' },
  },
  {
    id: 'kepler-452',
    name: 'Kepler-452',
    home: { x: 400, y: 280 },
    size: 13,
    distance: '1,400 light-years',
    visual: { base: '#ffe7a0', shade: '#dba640', glow: 'rgba(255,225,140,0.5)' },
  },
];

const BY_ID = new Map(BODIES.map((b) => [b.id, b]));

export function getBody(id: string): Body | undefined {
  return BY_ID.get(id);
}
