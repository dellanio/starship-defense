import { expect, test } from '@playwright/test';
import { ACTS, PHASES, isOpen, medalFor, recordResult, type CampaignProgress } from '../src/game/campaign.ts';
import { parseSave } from '../src/game/storage.ts';
import { TOWERS } from '../src/sim/config.ts';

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
  expect(PHASES.map((p) => p.playable)).toEqual([true, true, true, true, true, true, true, true, true, true]);
  for (const p of PHASES.filter((x) => x.playable)) expect(p.story.length).toBeGreaterThanOrEqual(2);
  for (const p of PHASES.filter((x) => x.playable)) expect(p.story.length).toBeLessThanOrEqual(3);
});

test('every playable phase is open from a fresh save (plan 2026-12-08-arsenal-aberto)', () => {
  for (const p of PHASES) expect(isOpen({}, p.n), p.id).toBe(true);
  expect(isOpen({}, 0)).toBe(false);
  expect(isOpen({}, PHASES.length + 1)).toBe(false);
});

test('an old save with only phase 1 won keeps its medal and opens every phase', () => {
  const save = parseSave({ campaign: { 'phase-1:commander': 2 } }, false);
  expect(save.campaign['phase-1:commander']).toBe(2);
  for (const p of PHASES) expect(isOpen(save.campaign, p.n), p.id).toBe(true);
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

// Plan 2026-12-08-arsenal-aberto, Task 3: what the briefings say matches what each phase can build.
const TOWER_NAMES = Object.entries(TOWERS).map(([kind, t]) => ({ kind, name: t.name.replace(/ (HQ|360)$/, '') }));
/** The towers a text names that the arsenal does not have. */
const strangers = (text: string, arsenal: readonly string[]) => TOWER_NAMES.filter(({ kind, name }) => new RegExp(String.raw`\b${name}\b`).test(text) && !arsenal.includes(kind)).map((t) => t.name);

test('meta: the story guard catches a tower its phase cannot build', () => {
  expect(strangers('The Gunship flew in last.', PHASES[0].stage.arsenal)).toEqual(['Gunship']);
  expect(strangers('The Sentinel holds the bend.', PHASES[0].stage.arsenal)).toEqual([]);
});

test('a story names only towers its phase can build, and the phases that bring new towers say so', () => {
  for (const p of PHASES) expect(strangers(p.story.join(' '), p.stage.arsenal), p.id).toEqual([]);
  const story = (n: number) => PHASES[n - 1].story.join(' ');
  for (const name of ['Tesla', 'Vulcan', 'Incinerator']) expect(story(2), name).toContain(name);
  for (const name of ['Drone', 'Radar', 'Overclock']) expect(story(3), name).toContain(name);
  for (const name of ['Furnace', 'Engineer', 'Minelayer', 'Gunship']) expect(story(4), name).toContain(name);
});
