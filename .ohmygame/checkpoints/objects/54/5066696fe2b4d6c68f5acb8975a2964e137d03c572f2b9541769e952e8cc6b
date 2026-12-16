import { expect, test } from '@playwright/test';
import { playSiege, type SiegeSkill } from '../scripts/siege-bot.ts';

/**
 * The targets of the siege difficulties, the same shape as the lane's. Commander: good play wins with losses, casual
 * play about half the time. Ace: only very good play wins reliably and narrowly, good play about half the time, casual
 * play rarely. Seeds are fixed, so the figures repeat exactly.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));
test.describe.configure({ timeout: 300_000 });

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const campaigns = (skill: SiegeSkill, difficulty: 'commander' | 'ace' = 'ace') => {
  const runs = SEEDS.map((seed) => playSiege(difficulty, 'defence', seed, { skill }));
  const won = runs.filter((r) => r.won);
  const kept = won.reduce((sum, r) => sum + r.lives / r.maxLives, 0) / Math.max(1, won.length);
  console.log(difficulty.toUpperCase(), skill, `${won.length}/${runs.length}`, 'base kept', kept.toFixed(2));
  return { wins: won.length, kept };
};

test('Ace: very good play wins, but the base comes out badly hurt', () => {
  const { wins, kept } = campaigns('expert');
  expect(wins).toBeGreaterThanOrEqual(7);
  expect(kept).toBeLessThan(0.5);
});

test('Ace: good play wins about half the time', () => {
  const { wins } = campaigns('good');
  expect(wins).toBeGreaterThanOrEqual(3);
  expect(wins).toBeLessThanOrEqual(7);
});

test('Ace: casual play rarely wins', () => {
  expect(campaigns('casual').wins).toBeLessThanOrEqual(2);
});

test('Commander: very good play wins', () => {
  expect(campaigns('expert', 'commander').wins).toBeGreaterThanOrEqual(9);
});

test('Commander: good play wins, losing part of the base', () => {
  const { wins, kept } = campaigns('good', 'commander');
  expect(wins).toBeGreaterThanOrEqual(8);
  expect(kept).toBeLessThan(0.7);
});

test('Commander: casual play wins about half the time', () => {
  const { wins } = campaigns('casual', 'commander');
  expect(wins).toBeGreaterThanOrEqual(3);
  expect(wins).toBeLessThanOrEqual(7);
});
