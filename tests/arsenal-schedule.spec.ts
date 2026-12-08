import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { CATALOG_ORDER } from '../src/sim/config.ts';

/** Plan 2026-12-08-arsenal-aberto, Task 1: ten towers on phase 1, thirteen on 2, sixteen on 3, all twenty from phase 4. */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'rules are platform independent'));

const FIRST = ['pulse', 'cryo', 'nova', 'flak', 'polymer', 'rail', 'disc', 'extractor', 'optical', 'mortar'];

test('phase 1 opens with the ten basic towers, in catalog order', () => {
  expect(PHASES[0].stage.arsenal).toEqual(CATALOG_ORDER.filter((k) => FIRST.includes(k)));
});

test('phase 2 adds the Tesla, the Vulcan and the Incinerator; phase 3 the Drone, the Radar and the Overclock', () => {
  expect([...PHASES[1].stage.arsenal].sort()).toEqual([...FIRST, 'tesla', 'vulcan', 'incin'].sort());
  expect([...PHASES[2].stage.arsenal].sort()).toEqual([...FIRST, 'tesla', 'vulcan', 'incin', 'drone', 'radar', 'overclock'].sort());
});

test('phases 4-10 build all twenty, and every phase keeps what the one before had', () => {
  for (const p of PHASES.slice(3)) expect(p.stage.arsenal, p.id).toEqual(CATALOG_ORDER);
  for (let i = 1; i < PHASES.length; i++) for (const k of PHASES[i - 1].stage.arsenal) expect(PHASES[i].stage.arsenal, `${PHASES[i].id} ${k}`).toContain(k);
});
