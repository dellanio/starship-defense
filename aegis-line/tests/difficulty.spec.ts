import { expect, test } from '@playwright/test';
import { survey } from '../scripts/bots.ts';
import { DIFFICULTY, ENEMIES, type Difficulty } from '../src/sim/config.ts';

// The difficulty targets of docs/design.md, measured with the simulated players in scripts/bots.ts.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 180_000 });

const SEEDS = 24;
const LEVELS: Difficulty[] = ['cadet', 'commander', 'ace'];

test('Cadet: a beginner wins and pays a few lives for the mistakes', () => {
  const expert = survey('cadet', 'expert', SEEDS);
  expect(expert.wins).toBe(1);
  expect(expert.kept).toBeGreaterThanOrEqual(0.9);
  expect(survey('cadet', 'casual', SEEDS).wins).toBeGreaterThanOrEqual(0.95);
  const novice = survey('cadet', 'novice', SEEDS);
  expect(novice.wins, 'novice wins').toBeGreaterThanOrEqual(0.85);
  expect(novice.kept, 'novice integrity kept').toBeGreaterThanOrEqual(0.55);
  expect(novice.kept, 'novice integrity kept').toBeLessThanOrEqual(0.92);
});

test('Commander: good play wins with losses, casual play wins about half the time', () => {
  const expert = survey('commander', 'expert', SEEDS);
  expect(expert.wins).toBe(1);
  // Flawless play may finish Commander untouched; Ace is where it has to bleed.
  expect(expert.kept, 'expert integrity kept').toBeGreaterThanOrEqual(0.9);
  const good = survey('commander', 'good', SEEDS);
  expect(good.wins, 'good wins').toBeGreaterThanOrEqual(0.75);
  expect(good.kept, 'good integrity kept').toBeGreaterThanOrEqual(0.35);
  expect(good.kept, 'good integrity kept').toBeLessThanOrEqual(0.95);
  const casual = survey('commander', 'casual', SEEDS);
  expect(casual.wins, 'casual wins').toBeGreaterThanOrEqual(0.3);
  expect(casual.wins, 'casual wins').toBeLessThanOrEqual(0.7);
});

test('Ace: only the best play wins, and narrowly', () => {
  const expert = survey('ace', 'expert', SEEDS);
  expect(expert.wins, 'expert wins').toBeGreaterThanOrEqual(0.75);
  expect(expert.kept, 'expert integrity kept').toBeGreaterThanOrEqual(0.1);
  expect(expert.kept, 'expert integrity kept').toBeLessThanOrEqual(0.65);
  const good = survey('ace', 'good', SEEDS);
  expect(good.wins, 'good wins').toBeLessThanOrEqual(0.65);
  expect(expert.wins - good.wins, 'margin of the best play').toBeGreaterThanOrEqual(0.25);
  expect(survey('ace', 'casual', SEEDS).wins, 'casual wins').toBeLessThanOrEqual(0.15);
});

test('nobody is knocked out in the opening waves', () => {
  for (const level of LEVELS) {
    for (const name of ['good', 'casual'] as const) {
      const early = survey(level, name, SEEDS).defeats.filter((wave) => wave < 5);
      expect(early, `${level} ${name}`).toEqual([]);
    }
  }
});

test('building nothing loses at once, and one weapon is not enough above Cadet', () => {
  for (const level of LEVELS) {
    const idle = survey(level, 'idle', 1);
    expect(idle.wins).toBe(0);
    expect(idle.defeats[0]).toBeLessThanOrEqual(3);
  }
  expect(survey('commander', 'oneWeapon', 1).wins).toBe(0);
  expect(survey('ace', 'oneWeapon', 1).wins).toBe(0);
});

test('strong play can bring down the final Queen', () => {
  expect(survey('cadet', 'expert', SEEDS).queen).toBeGreaterThanOrEqual(0.9);
  expect(survey('commander', 'expert', SEEDS).queen).toBeGreaterThanOrEqual(0.75);
  expect(survey('ace', 'expert', SEEDS).queen).toBeGreaterThanOrEqual(0.5);
});

test('a Queen breaking through never ends a healthy run by herself', () => {
  for (const level of LEVELS) expect(ENEMIES.leviathan.leak).toBeLessThan(DIFFICULTY[level].lives);
});
