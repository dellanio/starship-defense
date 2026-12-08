import { expect, test } from '@playwright/test';
import { PHASES } from '../src/game/campaign.ts';
import { TOWERS } from '../src/sim/config.ts';

/**
 * Final review: a phase's briefing names the towers that join the arsenal by the names the build menu shows (phase 5 said "the Sniper, the Disc
 * launcher", which the dock calls the Piercer and the Disc).
 */
test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop-chrome', 'no browser needed'));

test('every tower a briefing announces is named as the dock names it', () => {
  const wrong: string[] = [];
  let before = new Set<string>();
  for (const phase of PHASES) {
    const arsenal = phase.stage?.arsenal ?? [];
    const text = phase.story.join(' ');
    for (const kind of arsenal) if (!before.has(kind) && phase.n > 1 && kind !== 'pulse') {
      const name = TOWERS[kind].name.replace(/ \w+$/, (w) => (/HQ|360/.test(w) ? '' : w));
      if (!text.includes(name)) wrong.push(`phase ${phase.n}: ${kind} (${TOWERS[kind].name})`);
    }
    before = new Set(arsenal);
  }
  expect(wrong).toEqual([]);
});
