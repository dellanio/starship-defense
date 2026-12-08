import { writeFileSync } from 'node:fs';
import { play } from './bots.ts';
import { playSiege } from './siege-bot.ts';
import { FREE_LANE_CATALOG, FREE_SIEGE_CATALOG } from '../src/sim/catalog.ts';

/**
 * The games tests/fixtures/catalog-baseline.json records (plan C1): three seeds of the lane kit expert and two of the siege expert per difficulty on the
 * Catalog stages. `node scripts/catalog-games.ts --write` re-records them; do that only after a deliberate change to the Catalog tuning.
 */
export function catalogGames(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const level of ['cadet', 'commander', 'ace'] as const) {
    for (const seed of [1, 2, 3]) out[`lane:${level}:${seed}`] = play(level, 'kit', seed, FREE_LANE_CATALOG);
    for (const seed of [1, 2]) {
      const r = playSiege(level, 'defence', seed, { skill: 'expert', stage: FREE_SIEGE_CATALOG });
      out[`siege:${level}:${seed}`] = { won: r.won, wave: r.wave, lives: r.lives, kills: r.kills };
    }
  }
  return JSON.parse(JSON.stringify(out));
}

if (process.argv.includes('--write')) writeFileSync('tests/fixtures/catalog-baseline.json', `${JSON.stringify(catalogGames(), null, 1)}\n`);
