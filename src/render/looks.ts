/**
 * A look is the scenery of a stage: sky, haze, the three lights, ground, silhouettes, landmark, weather and the
 * sound bed. `aurora` is the night desert the game always had; every number below is the one it used to hard-code.
 */

/** Linear RGB, 0..1: the sky and haze keep the exact floats of the original scene. */
export type RGB = [number, number, number];
export type Vec3 = [number, number, number];

/** The three first looks, then one of its own for each campaign phase 4-10 (named after the stage ids). */
export type LookId = 'aurora' | 'salt' | 'canyon' | 'mine' | 'grove' | 'marsh' | 'plateau' | 'city' | 'ash' | 'nest';

export interface Look {
  id: LookId;
  sky: {
    /** Colour at the horizon; the fog takes it too, so the terrain edge melts into it. */
    horizon: RGB;
    /** Colour a little above the horizon, and straight up. */
    low: RGB;
    zenith: RGB;
    /** Wind-blown bands near the horizon. */
    band: RGB;
    /** The far silhouette that rings the basin. */
    far: RGB;
    /** 0 none, 1 the original star field. */
    stars: number;
    sun: { dir: Vec3; color: RGB; size: number } | null;
    moons: { dir: Vec3; size: number; tone: RGB }[];
    /** A pale streak across the sky: the wreck of something that fell from orbit. */
    debris?: { dir: Vec3; length: number; tone: RGB };
  };
  fog: { color: RGB; nearScale: number };
  exposure: number;
  /** Intensities are [desktop, phone]: small screens get more fill so dark metal stands off the plates. */
  lights: {
    hemiSky: number; hemiGround: number; hemi: [number, number];
    key: { color: number; intensity: [number, number]; pos: Vec3 };
    rim: { color: number; intensity: number; pos: Vec3 };
  };
  ground: { sand: number; rust: number; pale: number; trodden: number };
  /** 0..1: shallow puddles in the ground that take the sky (campaign marsh). */
  wet?: number;
  /** 0..1: cracked plaza paving over the ground, slabs of three tiles, some torn up (campaign city). */
  paved?: number;
  /** 'biome': the look's module dresses the board's blocked lane tiles itself (no outpost clutter on them). */
  blockedTiles?: 'biome';
  /** 0..1: the floor set in organic cells with dark veins between them (campaign nest). */
  cells?: number;
  /** The lane road's bed and banks, when the look wants its own (the first looks keep the brown earth road). */
  road?: { bed: number; bank: number };
  rocks: { tone: number; dark: number };
  /** 'biome': the look's own module (src/render/biomes/) draws the horizon. */
  backdrop: 'mesas' | 'salt' | 'canyon' | 'biome';
  landmark: 'bunker' | 'pump' | 'bridge' | 'headframe' | 'sheds' | 'station' | 'antenna' | 'plaza' | 'chimney-trunk' | 'nest-chimney';
  /** Where a campaign landmark stands, and its height in world units (the Meshy model is scaled to it). */
  place?: { x: number; z: number; yaw: number; height: number };
  weather: 'none' | 'heat' | 'dust' | 'mist' | 'snow' | 'rain' | 'ash' | 'spores' | 'pollen' | 'embers';
  /** Gains 0..1 of the synthesized sound bed under the music. */
  ambience: { wind: number; hum: number };
}

const FIRST: Record<'aurora' | 'salt' | 'canyon', Look> = {
  aurora: {
    id: 'aurora',
    sky: {
      horizon: [0.062, 0.031, 0.022], low: [0.012, 0.012, 0.03], zenith: [0.003, 0.005, 0.017],
      band: [0.05, 0.022, 0.012], far: [0.03, 0.014, 0.013], stars: 1, sun: null,
      moons: [
        { dir: [-0.42, 0.17, -0.89], size: 0.055, tone: [0.62, 0.64, 0.7] },
        { dir: [0.16, 0.25, -0.95], size: 0.024, tone: [0.58, 0.4, 0.3] },
      ],
    },
    fog: { color: [0.062, 0.031, 0.022], nearScale: 1.2 },
    exposure: 1.22,
    lights: {
      hemiSky: 0x9aa8d8, hemiGround: 0x8a5a36, hemi: [1.15, 1.9],
      key: { color: 0xffd2a4, intensity: [3, 3.7], pos: [-8, 11, 7] },
      rim: { color: 0x7f9dff, intensity: 1.5, pos: [7, 5, -10] },
    },
    ground: { sand: 0x7d4527, rust: 0x4a2316, pale: 0xb27a4c, trodden: 0x54362a },
    rocks: { tone: 0x6d4430, dark: 0x472c20 },
    backdrop: 'mesas',
    landmark: 'bunker',
    weather: 'none',
    ambience: { wind: 0, hum: 0 },
  },
  // Salt Flats: sun at noon, bleached cracked ground, pale far rock, a giant water pump on the horizon.
  salt: {
    id: 'salt',
    sky: {
      horizon: [0.74, 0.71, 0.64], low: [0.42, 0.6, 0.84], zenith: [0.2, 0.4, 0.78],
      band: [0.05, 0.04, 0.025], far: [0.6, 0.55, 0.48], stars: 0,
      sun: { dir: [-0.25, 0.62, -0.55], color: [1, 0.95, 0.8], size: 0.05 },
      moons: [],
    },
    fog: { color: [0.74, 0.71, 0.64], nearScale: 1.7 },
    exposure: 0.92,
    lights: {
      hemiSky: 0xbfd6f2, hemiGround: 0xe3d7bd, hemi: [1.25, 1.9],
      key: { color: 0xfff1d6, intensity: [3.6, 4.2], pos: [-4, 14, 5] },
      rim: { color: 0xaecdf5, intensity: 0.7, pos: [7, 5, -10] },
    },
    ground: { sand: 0xcdc4b0, rust: 0xa89c86, pale: 0xeee9dc, trodden: 0x9a917e },
    rocks: { tone: 0xb7ab97, dark: 0x8a7e6b },
    backdrop: 'salt',
    landmark: 'pump',
    weather: 'heat',
    ambience: { wind: 0.5, hum: 0.15 },
  },
  // Echo Canyon: late afternoon, a low red sun, long shadows, rust cliffs, a collapsed bridge across the far side.
  canyon: {
    id: 'canyon',
    sky: {
      horizon: [0.62, 0.3, 0.16], low: [0.46, 0.2, 0.15], zenith: [0.12, 0.1, 0.2],
      band: [0.16, 0.06, 0.02], far: [0.2, 0.07, 0.05], stars: 0,
      sun: { dir: [0.62, 0.17, -0.5], color: [1, 0.62, 0.3], size: 0.06 },
      moons: [],
    },
    fog: { color: [0.5, 0.24, 0.14], nearScale: 1.35 },
    exposure: 1.05,
    lights: {
      hemiSky: 0xd89a7a, hemiGround: 0x7a3d24, hemi: [1.0, 1.7],
      key: { color: 0xff9a55, intensity: [3.8, 4.4], pos: [-13, 5.2, 6] },
      rim: { color: 0xff7a40, intensity: 1.0, pos: [7, 4, -10] },
    },
    ground: { sand: 0xa9582f, rust: 0x6a2f1b, pale: 0xd08a58, trodden: 0x5e3524 },
    rocks: { tone: 0x8a4a30, dark: 0x522a1c },
    backdrop: 'canyon',
    landmark: 'bridge',
    weather: 'dust',
    ambience: { wind: 0.6, hum: 0 },
  },
};

// The campaign looks start as copies of the look their phase wore before (plan 2026-12-08-cenarios-4-10); each phase's task
// replaces its copy with the look of its own, and only then does the phase point at it.
export const LOOKS: Record<LookId, Look> = {
  ...FIRST,
  // Mine Seven: dusk closing over a worked-out mine. Cold white light from the work floodlights, amber lamps only as points up high, dark
  // spoil ground with a lighter trodden field, rails and carts beyond the wall, the old headframe over an abandoned shaft.
  mine: {
    id: 'mine',
    sky: {
      horizon: [0.22, 0.17, 0.16], low: [0.1, 0.09, 0.11], zenith: [0.03, 0.035, 0.06],
      band: [0.06, 0.035, 0.025], far: [0.065, 0.055, 0.055], stars: 0.25, sun: null, moons: [],
    },
    fog: { color: [0.2, 0.16, 0.15], nearScale: 1.25 },
    exposure: 1.42,
    lights: {
      hemiSky: 0x8390a2, hemiGround: 0x4a3c30, hemi: [1.15, 1.85],
      key: { color: 0xcfe0ea, intensity: [4.0, 4.5], pos: [10, 7, 8] },
      rim: { color: 0xffb050, intensity: 0.8, pos: [-7, 4, -10] },
    },
    ground: { sand: 0x26231c, rust: 0x15130f, pale: 0x3a3730, trodden: 0x38342e },
    rocks: { tone: 0x4a4640, dark: 0x2a2724 },
    wet: 0.35,
    backdrop: 'biome',
    landmark: 'headframe',
    place: { x: -2.5, z: 11.5, yaw: 0, height: 5 },
    weather: 'dust',
    ambience: { wind: 0.35, hum: 0.3 },
  },
  // Fungus Grove: a humid half-light under giant caps, diffuse grey-green light with no sun, near-black loam with a pale trodden trail so the
  // swarm reads, bone and grey-ochre fungi with a cream glow under the caps at the far edge and the sides, spores drifting, the sheds up the road.
  grove: {
    id: 'grove',
    sky: {
      horizon: [0.36, 0.39, 0.33], low: [0.24, 0.27, 0.23], zenith: [0.08, 0.1, 0.09],
      band: [0.02, 0.025, 0.02], far: [0.16, 0.18, 0.15], stars: 0, sun: null, moons: [],
    },
    fog: { color: [0.32, 0.35, 0.3], nearScale: 1.1 },
    exposure: 1.12,
    lights: {
      hemiSky: 0xb8c2b0, hemiGround: 0x3a3a2e, hemi: [1.3, 1.9],
      key: { color: 0xe6ead8, intensity: [2.8, 3.3], pos: [-8, 9, 7] },
      rim: { color: 0xd8cfae, intensity: 0.8, pos: [8, 5, -10] },
    },
    ground: { sand: 0x242920, rust: 0x161a14, pale: 0x464a3c, trodden: 0x6e6c5c },
    rocks: { tone: 0x4c4a40, dark: 0x26261f },
    wet: 0.25,
    road: { bed: 0x8a7f62, bank: 0x3e3a2c },
    backdrop: 'biome',
    landmark: 'sheds',
    place: { x: 0, z: -8.8, yaw: 0, height: 1.9 },
    weather: 'spores',
    ambience: { wind: 0.2, hum: 0.2 },
  },
  // Acid Marsh: a pearl-grey morning over a flooded plain, low warm light through the mist, dark mud with a mid-grey trodden field so the
  // swarm reads, yellow crust only around the acid, teal fans and silver moss beyond the wall, the half-sunken station to the north-east.
  marsh: {
    id: 'marsh',
    sky: {
      horizon: [0.62, 0.66, 0.64], low: [0.5, 0.58, 0.6], zenith: [0.3, 0.4, 0.47],
      band: [0.03, 0.035, 0.03], far: [0.25, 0.31, 0.28], stars: 0, sun: null, moons: [],
    },
    fog: { color: [0.62, 0.66, 0.64], nearScale: 1.05 },
    exposure: 1.0,
    lights: {
      hemiSky: 0xc9d6cf, hemiGround: 0x4e5a44, hemi: [1.2, 1.85],
      key: { color: 0xfff2d8, intensity: [3.2, 3.8], pos: [-11, 7, 6] },
      rim: { color: 0xb8d0c8, intensity: 0.9, pos: [7, 5, -10] },
    },
    ground: { sand: 0x3a4633, rust: 0x1e261a, pale: 0x6e7a66, trodden: 0x8e9786 },
    wet: 0.8,
    rocks: { tone: 0x4d5448, dark: 0x2c322a },
    backdrop: 'biome',
    landmark: 'station',
    place: { x: 7, z: -14.2, yaw: 0, height: 3.5 },
    weather: 'pollen',
    ambience: { wind: 0.3, hum: 0.25 },
  },
  // Ice Plateau: a windy day, cold white light, snow with blue ice where the wind swept it, sastrugi along the roads, fumarole seracs at the far
  // edge and the sides, the storm opening on the two big moons, the relay antenna by the base with its small red light.
  plateau: {
    id: 'plateau',
    sky: {
      horizon: [0.7, 0.76, 0.82], low: [0.52, 0.63, 0.74], zenith: [0.2, 0.33, 0.5],
      band: [0.02, 0.025, 0.03], far: [0.56, 0.64, 0.72], stars: 0, sun: null,
      moons: [
        { dir: [-0.42, 0.3, -0.86], size: 0.085, tone: [0.86, 0.88, 0.92] },
        { dir: [0.2, 0.36, -0.91], size: 0.04, tone: [0.82, 0.72, 0.64] },
      ],
    },
    fog: { color: [0.72, 0.78, 0.84], nearScale: 1.3 },
    exposure: 0.9,
    lights: {
      hemiSky: 0xd8e4f0, hemiGround: 0x8fa4b4, hemi: [1.2, 1.8],
      key: { color: 0xe6eef5, intensity: [3.2, 3.8], pos: [-7, 12, 6] },
      rim: { color: 0xbcd4ec, intensity: 0.8, pos: [7, 5, -10] },
    },
    ground: { sand: 0xc4d0da, rust: 0x8fb3cc, pale: 0xe9eef2, trodden: 0x9aa9b6 },
    rocks: { tone: 0x8a9cab, dark: 0x41566a },
    road: { bed: 0xb0bcc8, bank: 0x6a7886 },
    backdrop: 'biome',
    landmark: 'antenna',
    place: { x: 6, z: -8.4, yaw: 0, height: 6 },
    weather: 'snow',
    ambience: { wind: 0.6, hum: 0.1 },
  },
  // Fallen City: a rainy night in a colony town that fell. Bluish slate (not black) underfoot with puddles that catch the transport's white
  // floodlights, concrete shells with rebar beyond the wall, the teal fans and sage moss of Hadra in the gaps, the plaza by the north-east corner.
  city: {
    id: 'city',
    sky: {
      horizon: [0.13, 0.15, 0.18], low: [0.06, 0.075, 0.1], zenith: [0.015, 0.02, 0.035],
      band: [0.02, 0.02, 0.025], far: [0.07, 0.085, 0.1], stars: 0.05, sun: null, moons: [],
    },
    fog: { color: [0.13, 0.15, 0.18], nearScale: 1.2 },
    exposure: 0.9,
    lights: {
      hemiSky: 0x6f7c8c, hemiGround: 0x2a3038, hemi: [0.9, 1.4],
      key: { color: 0xe9eef0, intensity: [3.4, 4.0], pos: [9, 10, 7] },
      rim: { color: 0x9fb4c8, intensity: 0.9, pos: [-7, 5, -10] },
    },
    ground: { sand: 0x3f4b55, rust: 0x2a3239, pale: 0x56626b, trodden: 0x6c757c },
    rocks: { tone: 0x5a646c, dark: 0x30383f },
    wet: 0.45,
    paved: 0.9,
    backdrop: 'biome',
    landmark: 'plaza',
    place: { x: 8, z: -12.5, yaw: 0, height: 3.5 },
    weather: 'rain',
    ambience: { wind: 0.3, hum: 0.2 },
  },
  // Ash Fields: an overcast warm-grey day over a dead basalt plain under ash, a pale orange sun disc, lava fissures in the blocked ground with
  // dark lips of bare basalt, pale regrowth, ash falling, the burnt trunk of a giant chimney-tree at the top edge.
  ash: {
    id: 'ash',
    sky: {
      horizon: [0.42, 0.38, 0.34], low: [0.35, 0.32, 0.29], zenith: [0.2, 0.19, 0.18],
      band: [0.03, 0.025, 0.02], far: [0.3, 0.28, 0.26], stars: 0,
      sun: { dir: [-0.3, 0.32, -0.9], color: [1, 0.64, 0.4], size: 0.045 },
      moons: [],
    },
    fog: { color: [0.4, 0.37, 0.33], nearScale: 1.2 },
    exposure: 1.05,
    lights: {
      hemiSky: 0xb0a89c, hemiGround: 0x3a302a, hemi: [1.15, 1.8],
      key: { color: 0xf0c8a0, intensity: [3.0, 3.5], pos: [-8, 9, -4] },
      rim: { color: 0xc8a888, intensity: 0.7, pos: [7, 5, -10] },
    },
    ground: { sand: 0x6e6a65, rust: 0x1a1918, pale: 0x8b8681, trodden: 0x5a5652 },
    rocks: { tone: 0x4a4744, dark: 0x1a1918 },
    road: { bed: 0xaaa59c, bank: 0x3a3632 },
    blockedTiles: 'biome',
    backdrop: 'biome',
    landmark: 'chimney-trunk',
    place: { x: 2, z: -8.6, yaw: 0, height: 5.5 },
    weather: 'ash',
    ambience: { wind: 0.3, hum: 0.35 },
  },
  // Mother Nest: a cavern with no sky. Dark unsaturated floor, a cold point of light from above, cold rim light on the swarm, amber only in the
  // veins high on the breathing walls, threads hanging from a ceiling out of frame, dust in the air, the nest chimney to the north-east.
  nest: {
    id: 'nest',
    sky: {
      horizon: [0.035, 0.026, 0.022], low: [0.03, 0.022, 0.02], zenith: [0.01, 0.008, 0.008],
      band: [0, 0, 0], far: [0.05, 0.036, 0.03], stars: 0, sun: null, moons: [],
    },
    fog: { color: [0.05, 0.038, 0.032], nearScale: 1.3 },
    exposure: 1.3,
    lights: {
      hemiSky: 0x7a8a94, hemiGround: 0x3a2a22, hemi: [1.0, 1.6],
      key: { color: 0xa9c4cc, intensity: [4.0, 4.6], pos: [-4, 14, 3] },
      rim: { color: 0xa9c4cc, intensity: 1.6, pos: [6, 5, -10] },
    },
    ground: { sand: 0x3a2a22, rust: 0x241a15, pale: 0x4a3c34, trodden: 0x5e5048 },
    rocks: { tone: 0x4a3a30, dark: 0x241a15 },
    wet: 0.2,
    cells: 0.8,
    backdrop: 'biome',
    landmark: 'nest-chimney',
    place: { x: 9.5, z: -11.5, yaw: 0, height: 4 },
    weather: 'embers',
    ambience: { wind: 0.1, hum: 0.5 },
  },
};
