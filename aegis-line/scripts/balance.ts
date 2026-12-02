// Headless balance report: node scripts/balance.ts [games per row]
import { DIFFICULTY, type Difficulty } from '../src/sim/config.ts';
import { PROFILES, survey, type ProfileName } from './bots.ts';

const games = Number(process.argv[2] ?? 24);
const percent = (share: number) => `${Math.round(share * 100)}%`.padStart(4);

console.log(`${games} games per row. "kept" is base integrity left in the games won.`);
for (const level of Object.keys(DIFFICULTY) as Difficulty[]) {
  for (const name of Object.keys(PROFILES) as ProfileName[]) {
    const r = survey(level, name, name === 'idle' ? 1 : games);
    const waves = [...new Set(r.defeats)].sort((a, b) => a - b).map((w) => `w${w} x${r.defeats.filter((d) => d === w).length}`).join(', ');
    console.log(`${level.padEnd(9)} ${name.padEnd(9)} wins ${percent(r.wins)}  kept ${percent(r.kept)}  last Queen killed ${percent(r.queen)}${waves ? `  lost on ${waves}` : ''}`);
  }
}
