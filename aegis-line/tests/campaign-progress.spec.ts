import { expect, test } from '@playwright/test';
import { ACTS, PHASES, isOpen, medalFor, recordResult, type CampaignProgress } from '../src/game/campaign.ts';
import { parseSave } from '../src/game/storage.ts';

// Pure rules; no browser needed.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

test('ten phases in order with the right modes and acts', () => {
  expect(PHASES.length).toBe(10);
  PHASES.forEach((p, i) => {
    expect(p.n).toBe(i + 1);
    expect(p.mode).toBe(i % 2 === 0 ? 'lane' : 'siege');
    expect(p.id).toBe(`phase-${i + 1}`);
    expect(p.name.length).toBeGreaterThan(3);
    expect(p.stage.id.length).toBeGreaterThan(0);
  });
  expect(PHASES.map((p) => p.act)).toEqual([1, 1, 1, 2, 2, 3, 3, 3, 4, 4]);
  expect(ACTS.length).toBe(4);
  expect(PHASES.map((p) => p.playable)).toEqual([true, true, true, false, false, false, false, false, false, false]);
  for (const p of PHASES.filter((x) => x.playable)) expect(p.story.length).toBeGreaterThanOrEqual(2);
  for (const p of PHASES.filter((x) => x.playable)) expect(p.story.length).toBeLessThanOrEqual(3);
});

test('phase 1 is always open; phase n needs n-1 won on any difficulty', () => {
  const progress: CampaignProgress = {};
  expect(isOpen(progress, 1)).toBe(true);
  expect(isOpen(progress, 2)).toBe(false);
  recordResult(progress, PHASES[0], 'ace', 1);
  expect(isOpen(progress, 2)).toBe(true);
  expect(isOpen(progress, 3)).toBe(false);
  recordResult(progress, PHASES[1], 'cadet', 3);
  expect(isOpen(progress, 3)).toBe(true);
  expect(isOpen(progress, 4)).toBe(false);
});

test('medals: win, half the integrity, four fifths', () => {
  expect(medalFor(20, 20, true)).toBe(3);
  expect(medalFor(16, 20, true)).toBe(3);
  expect(medalFor(15, 20, true)).toBe(2);
  expect(medalFor(10, 20, true)).toBe(2);
  expect(medalFor(9, 20, true)).toBe(1);
  expect(medalFor(1, 20, true)).toBe(1);
  expect(medalFor(20, 20, false)).toBe(0);
  expect(medalFor(5, 0, true)).toBe(1);
});

test('a result only raises a medal, per difficulty', () => {
  const progress: CampaignProgress = {};
  recordResult(progress, PHASES[0], 'commander', 3);
  recordResult(progress, PHASES[0], 'commander', 1);
  recordResult(progress, PHASES[0], 'commander', 0);
  expect(progress['phase-1:commander']).toBe(3);
  recordResult(progress, PHASES[0], 'ace', 2);
  expect(progress['phase-1:ace']).toBe(2);
  expect(progress['phase-1:cadet']).toBeUndefined();
  recordResult(progress, PHASES[0], 'ace', 3);
  expect(progress['phase-1:ace']).toBe(3);
});

test('old and odd saves load', () => {
  const old = parseSave({ settings: { sfx: 0.5, music: 0.5, muted: false, quality: 'auto', difficulty: 'ace', mode: 'siege', shake: true }, best: { ace: 1200 } }, false);
  expect(old.campaign).toEqual({});
  expect(old.settings.difficulty).toBe('ace');
  expect(old.best).toEqual({ ace: 1200 });
  expect(old.settings.autoCamera).toBe(true);
  expect(parseSave(null, false).campaign).toEqual({});
  expect(parseSave('garbage', true).settings.shake).toBe(false);
  expect(parseSave([1, 2], false).campaign).toEqual({});
  const odd = parseSave({ campaign: { 'x:cadet': 9, 'phase-1:ace': 2, 'phase-2:ace': 'x', 'phase-3:ace': -4, 'phase-4:ace': 1.9 } }, false);
  expect(odd.campaign['phase-1:ace']).toBe(2);
  expect(odd.campaign['x:cadet']).toBe(0);
  expect(odd.campaign['phase-2:ace']).toBe(0);
  expect(odd.campaign['phase-3:ace']).toBe(0);
  expect(odd.campaign['phase-4:ace']).toBe(1);
  expect(parseSave({ campaign: 'nope' }, false).campaign).toEqual({});
  expect(JSON.parse(JSON.stringify(odd)).campaign['phase-1:ace']).toBe(2);
});
