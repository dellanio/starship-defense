import { laneMapFor } from 'file:///D:/projetos-pessoal/game-starship-defense/src/sim/laneMap.ts';
import { FREE_LANE_STAGE } from 'file:///D:/projetos-pessoal/game-starship-defense/src/sim/stage.ts';
import { PHASE3 } from 'file:///D:/projetos-pessoal/game-starship-defense/src/game/stages/phase3.ts';
for (const [name, st] of [['free/P1', FREE_LANE_STAGE], ['P3 canyon', PHASE3]] as const) {
  const map: any = laneMapFor(st as any);
  const P = map.path;
  // densify path
  const pts: { x: number; z: number }[] = [];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; const n = Math.ceil((b.d - a.d) / 0.05); for (let k = 0; k < n; k++) pts.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }); }
  const total = P[P.length - 1].d;
  const out: string[] = [];
  for (const R of [1.6, 2.2, 2.6, 2.8, 3.0, 3.5, 4.0, 4.5, 5.0, 6.4, 8.0]) {
    const sc: number[] = [];
    for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) {
      const t = map.tileType(c, r); if (t !== 'pad' && t !== 'amp') continue;
      let n = 0; for (const p of pts) if (Math.hypot(p.x - map.tileX(c), p.z - map.tileZ(r)) <= R) n++;
      sc.push(n * 0.05);
    }
    sc.sort((a, b) => b - a);
    const top5 = sc.slice(0, 5).reduce((s, x) => s + x, 0) / 5, top15 = sc.slice(0, 15).reduce((s, x) => s + x, 0) / 15;
    out.push(`R${R}: best ${sc[0].toFixed(1)} top5 ${top5.toFixed(1)} top15 ${top15.toFixed(1)}`);
  }
  console.log(`${name} path ${total.toFixed(1)} tiles, pads ${map.cols}x${map.rows}\n  ` + out.join('\n  '));
}
