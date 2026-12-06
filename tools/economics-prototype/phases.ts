import { ENEMIES, DIFFICULTY, waveHpScale, CLEAR_BONUS } from 'file:///D:/projetos-pessoal/game-starship-defense/src/sim/config.ts';
import { SIEGE_ENEMIES, SIEGE_DIFFICULTY, siegeHpScale, swellHp, swellReward, CLEAR_REWARD } from 'file:///D:/projetos-pessoal/game-starship-defense/src/sim/siege/config.ts';
import { PHASE1 } from 'file:///D:/projetos-pessoal/game-starship-defense/src/game/stages/phase1.ts';
import { PHASE2 } from 'file:///D:/projetos-pessoal/game-starship-defense/src/game/stages/phase2.ts';
import { PHASE3 } from 'file:///D:/projetos-pessoal/game-starship-defense/src/game/stages/phase3.ts';
const threat = (k: string, hp: number, sh: number) => hp * (1 + 0.06 * ENEMIES[k].armor) + sh;
for (const [n, st] of [['P1', PHASE1], ['P3', PHASE3]] as const) {
  const d = 'commander'; const hpm = DIFFICULTY[d].hp * ((st as any).hp?.[d] ?? 1);
  let c = st.economy[d].credits; const rows: string[] = [];
  st.waves.forEach((w: any[], i: number) => {
    const wave = i + 1; const s = hpm * waveHpScale(wave, d);
    const pool = w.reduce((a, g) => a + (ENEMIES[g.kind].hp + ENEMIES[g.kind].shield) * g.count * g.hpScale * s, 0);
    const T = w.reduce((a, g) => a + threat(g.kind, ENEMIES[g.kind].hp * g.count * g.hpScale * s, ENEMIES[g.kind].shield * g.count * g.hpScale * s), 0);
    const inc = w.reduce((a, g) => a + ENEMIES[g.kind].reward * g.count, 0) + CLEAR_BONUS.base + CLEAR_BONUS.perWave * wave;
    c += inc; rows.push(`w${wave} pool ${pool.toFixed(0)} T ${T.toFixed(0)} inc ${inc} cum ${c}`);
  });
  console.log(n, 'commander start', st.economy[d].credits, '\n ', rows.join('\n  '));
}
{
  const st: any = PHASE2; const d = 'commander'; let c = st.economy[d].credits; const rows: string[] = [];
  st.waves.forEach((w: any[], i: number) => {
    const wave = i + 1;
    const s = SIEGE_DIFFICULTY[d].hp * (st.hp?.[d] ?? 1) * siegeHpScale(wave);
    const pool = w.reduce((a, g) => a + ENEMIES[g.kind].hp * SIEGE_ENEMIES[g.kind].hp * g.count * g.hpScale * s * swellHp(wave, st.swell), 0);
    const inc = Math.round(w.reduce((a, g) => a + SIEGE_ENEMIES[g.kind].reward * swellReward(wave, st.swell) * g.count, 0)) + CLEAR_REWARD.base + CLEAR_REWARD.perWave * wave;
    c += inc; rows.push(`w${wave} bugs ${w.reduce((a, g) => a + g.count, 0)} pool ${pool.toFixed(0)} inc ${inc} cum ${c}`);
  });
  console.log('P2 siege commander start', st.economy[d].credits, '\n ', rows.join('\n  '));
}
