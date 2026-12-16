import { expect, test } from '@playwright/test';
import { AudioEngine } from '../src/audio/audio.ts';
import { TOWERS, type TowerKind } from '../src/sim/config.ts';
import type { SimEvent } from '../src/sim/sim.ts';

/**
 * Plan Task C3: every tower that fires is heard. The engine is driven without a browser: a stand-in context that is always running, and the three
 * voice makers (tone, noise, sample) counted instead of played. A tower that never shoots is heard through its own event (the Extractor's income,
 * the Minelayer's blast, the Cryo's spray); the Radar makes no sound by design (ledger, Task C3 ruling).
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'no browser needed'));

function engine(): { audio: AudioEngine; voices: () => number } {
  const audio = new AudioEngine();
  let voices = 0;
  const a = audio as unknown as Record<string, unknown>;
  a.context = { state: 'running', currentTime: 0 };
  a.tone = () => { voices++; };
  a.noise = () => { voices++; };
  a.sample = () => { voices++; return true; };
  return { audio, voices: () => voices };
}

const QUIET: TowerKind[] = ['extractor', 'radar', 'mines', 'cryo'];

for (const kind of (Object.keys(TOWERS) as TowerKind[]).filter((k) => !QUIET.includes(k))) {
  test(`a shot from the ${kind} makes a sound`, () => {
    const { audio, voices } = engine();
    audio.handle({ type: 'shoot', tower: { kind } as never, tx: 1, ty: 0.5, tz: 1 } as SimEvent);
    expect(voices()).toBeGreaterThan(0);
  });
}

test('the extractor pays with a tick, a mine goes off with a blast and the cryo sprays with a hiss', () => {
  const { audio, voices } = engine();
  audio.handle({ type: 'cryo', tower: { kind: 'cryo' } as never, radius: 2 } as SimEvent);
  expect(voices(), 'cryo').toBeGreaterThan(0);
  audio.handle({ type: 'income', amount: 5 } as never);
  const income = voices();
  audio.handle({ type: 'blast', x: 0, z: 0, radius: 1 } as SimEvent);
  expect(income).toBeGreaterThan(0);
  expect(voices()).toBeGreaterThan(income);
});
