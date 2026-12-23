import { LOOKS, type Look, type LookId, type RGB } from './looks.ts';

/**
 * The campaign wears every look at night (docs/superpowers/specs/2026-12-22-revisao-sobrevivencia-design.md, part 1): a dim cold fill, a weak key
 * and warm floodlights that make pools on the ground, as in docs/references/bugs-gameplay-mockup.jpg. Free play keeps LOOKS as they are, which
 * tests/look.spec.ts pins; the ids stay the same, so a phase is still told apart by its look id.
 */
export interface Night {
  /** Colour grade of the post pass. `shadow` tints the dark end, `contrast` and `saturation` are 1 for no change. */
  grade: { contrast: number; saturation: number; shadow: RGB; vignette: number };
  /** Floodlights over the field: colour, and intensity of each. */
  flood: { color: number; intensity: number };
  /** Bump of the ground, 0..1: how strongly rock and ripples catch the light. */
  relief: number;
  /** The rim light that draws the outline of the dark shells. */
  shellRim: RGB;
  /** How much of the shell's own colour is left (1: as painted). */
  shell: number;
}

type Change = { horizon: RGB; low: RGB; zenith: RGB; far: RGB; stars?: number; sun?: null; moons?: Look['sky']['moons']; fog: RGB; exposure: number;
  hemi: [sky: number, ground: number, desktop: number, phone: number]; key: [color: number, desktop: number, phone: number, pos?: [number, number, number]]; rim: [color: number, intensity: number];
  ground?: Partial<Look['ground']>; road?: Look['road']; rocks?: Look['rocks']; night: Partial<Night> };

const MOONS: Look['sky']['moons'] = LOOKS.aurora.sky.moons;
const BASE: Night = {
  grade: { contrast: 1.12, saturation: 0.94, shadow: [0.006, 0.007, 0.012], vignette: 0.42 },
  flood: { color: 0xffc98a, intensity: 95 }, relief: 0.75, shellRim: [0.075, 0.066, 0.062], shell: 0.13,
};

const CHANGES: Record<LookId, Change> = {
  aurora: {
    horizon: [0.05, 0.028, 0.026], low: [0.012, 0.013, 0.03], zenith: [0.003, 0.005, 0.017], far: [0.022, 0.011, 0.012], fog: [0.045, 0.024, 0.022], exposure: 1.12,
    hemi: [0x8894b8, 0x5a3a28, 0.72, 1.35], key: [0xb9c4de, 1.35, 1.9], rim: [0x8fa2c8, 1.3],
    ground: { sand: 0x7a452b, rust: 0x43231a, pale: 0xa06c47, trodden: 0x6b412c }, road: { bed: 0x6f4e38, bank: 0x3d241a }, night: { shellRim: [0.115, 0.1, 0.09] },
  },
  salt: {
    horizon: [0.11, 0.12, 0.14], low: [0.04, 0.048, 0.07], zenith: [0.008, 0.011, 0.026], far: [0.07, 0.075, 0.09], stars: 0.8, sun: null, moons: MOONS, fog: [0.09, 0.098, 0.115], exposure: 0.95,
    hemi: [0x98a4b8, 0x6b6454, 0.62, 1.4], key: [0xc6cfdd, 1.2, 2.1, [-6, 11, 6]], rim: [0xa9b9d0, 1.0], ground: { sand: 0x8b8577, rust: 0x625d54, pale: 0xa39c8c, trodden: 0x857e70 }, night: { flood: { color: 0xffc27a, intensity: 60 }, relief: 0.6 },
  },
  canyon: {
    horizon: [0.17, 0.06, 0.035], low: [0.05, 0.022, 0.03], zenith: [0.01, 0.01, 0.024], far: [0.05, 0.018, 0.016], stars: 0.7, sun: null, moons: MOONS, fog: [0.085, 0.034, 0.024], exposure: 1.1,
    hemi: [0x8c88a4, 0x5a3020, 0.72, 1.3], key: [0xc9b8bc, 1.45, 2.0, [-10, 7.5, 6]], rim: [0xd08a60, 1.1],
    ground: { sand: 0x7f4630, rust: 0x4a271c, pale: 0xa0694a, trodden: 0x69412f }, rocks: { tone: 0x6e4634, dark: 0x43291f }, road: { bed: 0x76523b, bank: 0x3d231a }, night: { shellRim: [0.115, 0.1, 0.09] },
  },
  mine: {
    horizon: [0.07, 0.062, 0.066], low: [0.03, 0.03, 0.04], zenith: [0.008, 0.01, 0.02], far: [0.03, 0.027, 0.029], stars: 0.4, fog: [0.06, 0.053, 0.055], exposure: 1.32,
    hemi: [0x7f8a9c, 0x4a3c30, 0.8, 1.45], key: [0xb8c6d4, 1.7, 2.2], rim: [0xd9a25a, 0.8], ground: { sand: 0x4a4237, rust: 0x2c2721, pale: 0x625a4c, trodden: 0x63594b }, road: { bed: 0x655b4d, bank: 0x352e27 }, night: {},
  },
  grove: {
    horizon: [0.07, 0.08, 0.06], low: [0.03, 0.036, 0.03], zenith: [0.01, 0.014, 0.012], far: [0.03, 0.036, 0.028], stars: 0.2, fog: [0.055, 0.064, 0.05], exposure: 1.2,
    hemi: [0x93a08e, 0x3e3a2a, 0.8, 1.4], key: [0xbcc8b8, 1.35, 1.9], rim: [0xc9bd94, 0.9], ground: { sand: 0x3c4030, rust: 0x23281d, pale: 0x5e604a, trodden: 0x67634e }, road: { bed: 0x6a624c, bank: 0x33301f }, night: { flood: { color: 0xffd09a, intensity: 85 }, shellRim: [0.19, 0.18, 0.155] },
  },
  marsh: {
    horizon: [0.12, 0.14, 0.135], low: [0.05, 0.063, 0.068], zenith: [0.016, 0.023, 0.03], far: [0.05, 0.062, 0.057], stars: 0.2, moons: MOONS, fog: [0.1, 0.118, 0.112], exposure: 1.05,
    hemi: [0x96a69e, 0x45503a, 0.68, 1.25], key: [0xc3d0c8, 1.25, 1.75], rim: [0xa6bdb2, 0.9], ground: { sand: 0x424b39, rust: 0x262e21, pale: 0x687260, trodden: 0x747a66 }, road: { bed: 0x5f5a47, bank: 0x33352a }, night: {},
  },
  plateau: {
    horizon: [0.14, 0.165, 0.19], low: [0.05, 0.066, 0.09], zenith: [0.01, 0.017, 0.034], far: [0.1, 0.12, 0.145], stars: 0.7, fog: [0.12, 0.142, 0.165], exposure: 0.92,
    hemi: [0x9dadc0, 0x6b7a86, 0.6, 1.1], key: [0xc8d4e0, 1.15, 1.6], rim: [0xaec2d6, 0.9], ground: { sand: 0x8b98a3, rust: 0x5f6d79, pale: 0xaab4bc, trodden: 0x7f8c97 }, road: { bed: 0x7d868d, bank: 0x4a555f }, night: { shellRim: [0.105, 0.105, 0.115], flood: { color: 0xffbf78, intensity: 60 }, relief: 0.6 },
  },
  city: {
    horizon: [0.085, 0.095, 0.115], low: [0.036, 0.045, 0.062], zenith: [0.01, 0.014, 0.025], far: [0.045, 0.054, 0.066], fog: [0.08, 0.09, 0.108], exposure: 1.02,
    hemi: [0x74808f, 0x353a40, 0.7, 1.25], key: [0xc2ccd6, 1.5, 2.0], rim: [0x9fb0c2, 0.9], road: { bed: 0x65635d, bank: 0x35373a }, night: { flood: { color: 0xffcf96, intensity: 80 }, relief: 0.45 },
  },
  ash: {
    horizon: [0.12, 0.085, 0.066], low: [0.055, 0.045, 0.042], zenith: [0.02, 0.019, 0.022], far: [0.05, 0.042, 0.038], sun: null, stars: 0.1, fog: [0.092, 0.07, 0.058], exposure: 1.15,
    hemi: [0x8f8a88, 0x4a3024, 0.72, 1.3], key: [0xc4b8b0, 1.35, 1.85], rim: [0xd08c5c, 1.0], ground: { sand: 0x57524d, rust: 0x2c2826, pale: 0x76706a, trodden: 0x625c55 }, road: { bed: 0x807a73, bank: 0x2f2b28 }, night: { shellRim: [0.17, 0.135, 0.11], flood: { color: 0xff9f58, intensity: 95 } },
  },
  nest: {
    horizon: [0.035, 0.026, 0.022], low: [0.03, 0.022, 0.02], zenith: [0.01, 0.008, 0.008], far: [0.05, 0.036, 0.03], fog: [0.042, 0.032, 0.027], exposure: 1.3,
    hemi: [0x7a8a94, 0x3a2a22, 0.8, 1.45], key: [0xa9c4cc, 1.8, 2.4], rim: [0xa9c4cc, 1.3], ground: { sand: 0x4c392e, rust: 0x2e211a, pale: 0x5e4c41, trodden: 0x6a584c }, night: { flood: { color: 0xffb566, intensity: 95 } },
  },
};

export interface CampaignLook extends Look { night: Night }

const nightOf = (look: Look, c: Change): CampaignLook => ({
  ...look,
  sky: { ...look.sky, horizon: c.horizon, low: c.low, zenith: c.zenith, far: c.far, stars: c.stars ?? look.sky.stars, sun: c.sun === null ? null : look.sky.sun, moons: c.moons ?? look.sky.moons, band: look.sky.band.map((v) => v * 0.6) as RGB },
  fog: { ...look.fog, color: c.fog },
  exposure: c.exposure,
  lights: {
    hemiSky: c.hemi[0], hemiGround: c.hemi[1], hemi: [c.hemi[2], c.hemi[3]],
    key: { color: c.key[0], intensity: [c.key[1], c.key[2]], pos: c.key[3] ?? look.lights.key.pos },
    rim: { color: c.rim[0], intensity: c.rim[1], pos: look.lights.rim.pos },
  },
  ground: { ...look.ground, ...c.ground },
  road: c.road ?? look.road,
  rocks: c.rocks ?? look.rocks,
  night: { ...BASE, ...c.night },
});

/** The looks the campaign wears, by the same ids as LOOKS. */
export const CAMPAIGN_LOOKS = Object.fromEntries((Object.keys(LOOKS) as LookId[]).map((id) => [id, nightOf(LOOKS[id], CHANGES[id])])) as Record<LookId, CampaignLook>;
