import { expect, test } from '@playwright/test';
import { AudioEngine } from '../src/audio/audio.ts';
import type { SimEvent } from '../src/sim/sim.ts';

/**
 * The Sentinel's shot was too loud and shrill (user, 2026-12-08): one softer machine-gun layer, its highs filtered, each slice faded in so a cut
 * into the middle of the recording does not click, and the shots of every Sentinel together spaced a little wider.
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'no browser needed'));

type Call = { name: string; gain: number; lowpass?: number };
function engine() {
  const audio = new AudioEngine();
  const calls: Call[] = [];
  const a = audio as unknown as Record<string, unknown>;
  const clock = { state: 'running', currentTime: 0 };
  a.context = clock;
  a.tone = () => { calls.push({ name: 'tone', gain: 1 }); };
  a.noise = () => { calls.push({ name: 'noise', gain: 1 }); };
  a.sample = (name: string, o: { gain: number; lowpass?: number }) => { calls.push({ name, gain: o.gain, lowpass: o.lowpass }); return true; };
  const shoot = () => audio.handle({ type: 'shoot', tower: { kind: 'pulse' } as never, tx: 1, ty: 0.5, tz: 1 } as SimEvent);
  return { calls, shoot, clock };
}

test('a Sentinel shot is one soft machine-gun layer with its highs filtered', () => {
  const { calls, shoot } = engine();
  shoot();
  expect(calls).toHaveLength(1);
  expect(calls[0].name).toBe('m1919');
  expect(calls[0].gain).toBeLessThanOrEqual(0.5);
  expect(calls[0].lowpass ?? Infinity).toBeLessThanOrEqual(3200);
});

test('every Sentinel together fires at most one shot sound per 0.09 s', () => {
  const { calls, shoot, clock } = engine();
  shoot();
  clock.currentTime = 0.08; shoot();
  expect(calls).toHaveLength(1);
  clock.currentTime = 0.1; shoot();
  expect(calls).toHaveLength(2);
});

test('a sample slice fades in instead of starting at full volume', () => {
  const audio = new AudioEngine();
  const a = audio as unknown as Record<string, unknown>;
  const ramps: { kind: string; value: number; at: number }[] = [];
  const param = () => ({ value: 0, setValueAtTime: (v: number, t: number) => ramps.push({ kind: 'set', value: v, at: t }), linearRampToValueAtTime: (v: number, t: number) => ramps.push({ kind: 'ramp', value: v, at: t }) });
  const node = () => ({ connect: (n: unknown) => n, gain: param(), frequency: param(), type: '', playbackRate: param(), buffer: null, start: () => {} });
  a.context = { state: 'running', currentTime: 0, createBufferSource: node, createGain: node, createBiquadFilter: node };
  a.sfx = node();
  (a.samples as Map<string, unknown>).set('m1919', { duration: 2 });
  (a.sample as (n: string, o: object) => boolean).call(audio, 'm1919', { gain: 0.4, length: 0.12 });
  expect(ramps[0]).toMatchObject({ kind: 'set', value: 0, at: 0 });
  const rise = ramps.find((r) => r.kind === 'ramp' && r.value === 0.4);
  expect(rise?.at).toBeGreaterThan(0);
  expect(rise?.at).toBeLessThanOrEqual(0.01);
});
