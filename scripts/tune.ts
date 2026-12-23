// Finds the health factor (`hp`) of a campaign phase at which the simulated players win as often as the targets ask.
//   node scripts/tune.ts <phase | phase-way-k> [difficulty] [from] [to] [steps]
import { survey, type ProfileName } from './bots.ts';
import { playSiege, type SiegeSkill } from './siege-bot.ts';
import { PHASES } from '../src/game/campaign.ts';
import { benchCarry } from '../src/game/stages/survival.ts';
import type { Difficulty } from '../src/sim/config.ts';
import type { LaneStage, SiegeStage } from '../src/sim/stage.ts';

const [which, level = 'commander', from = '1', to = '2', steps = '5', players = 'expert,casual,scatter'] = process.argv.slice(2);
const [n, way] = which.split('-way-').map(Number);
const phase = PHASES[n - 1];
const base = way ? phase.sectors[way - 1].stage : phase.stage;
const carry = way ? { skills: benchCarry(n).skills } : benchCarry(n);
const lane = !('burrows' in base);
const rate = (stage: LaneStage | SiegeStage, who: string): number => {
  if (lane) {
    const seeds = 20, kit = who === 'expert' ? 'kit' : who === 'scatter' ? 'kitScatter' : 'kitCasual';
    return Math.max(...[who, kit].map((p) => survey(level as Difficulty, p as ProfileName, seeds, 1, stage as LaneStage, undefined, carry).wins));
  }
  return Math.max(...(['defence', 'kit'] as const).map((plan) => Array.from({ length: 10 }, (_, i) => playSiege(level as Difficulty, plan, i + 1, { skill: who as SiegeSkill, stage: stage as SiegeStage, carry })).filter((r) => r.won).length / 10));
};
for (let i = 0; i < Number(steps); i++) {
  const hp = Number(from) + ((Number(to) - Number(from)) * i) / Math.max(1, Number(steps) - 1);
  const stage = { ...base, hp: { ...base.hp, [level]: hp } };
  console.log(which, level, hp.toFixed(3), players.split(',').map((w) => `${w} ${Math.round(rate(stage, w) * 100)}%`).join('  '));
}
