import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { play, type ProfileName } from '../scripts/bots.ts';
import type { Difficulty } from '../src/sim/config.ts';

// The lane mode must play exactly as it did before the combat rules were shared with the siege mode.
// The fixture is a recording; regenerate it only after a deliberate balance change.
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

test('recorded lane games replay to the same result', () => {
  test.setTimeout(120_000);
  const baseline = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/lane-baseline.json'), 'utf8')) as Record<string, unknown>;
  const keys = Object.keys(baseline);
  expect(keys.length).toBe(45);
  for (const key of keys) {
    const [level, profile, seed] = key.split(':');
    expect(play(level as Difficulty, profile as ProfileName, Number(seed)), key).toEqual(baseline[key]);
  }
});
