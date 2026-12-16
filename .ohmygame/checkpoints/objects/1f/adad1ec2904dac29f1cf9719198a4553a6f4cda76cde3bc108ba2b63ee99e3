import { BASE_TILES, BURROWS, BURROW_CLEAR, COLS, ROWS, START } from '../../sim/siege/map.ts';
import type { Side } from '../../sim/combat.ts';
import type { SiegeGround } from '../../sim/stage.ts';

/**
 * The ground of a siege phase drawn as text, one string per row of the 25 x 19 field:
 * `R` rock, `T` tall rock (a building: blocks sight too), `A` ammunition dump, `~` acid, `m` mud, `x` barren ground (rails, pits),
 * `.` open ground. `W` (the starting wall), `B` (the command building) and `O` (a burrow of the stage) are drawn only so the picture
 * reads: they must be where the game puts them, and a mismatch throws. Nothing but open ground or mud may lie within reach of a burrow.
 */
export function siegeLayout(rows: readonly string[], burrows: readonly Side[]): { rocks: [number, number][]; amps: [number, number][]; ground: Required<Pick<SiegeGround, 'acid' | 'mud' | 'barren' | 'tall'>> } {
  if (rows.length !== ROWS || rows.some((row) => row.length !== COLS)) throw new Error(`a siege layout is ${ROWS} rows of ${COLS} tiles`);
  const wall = new Set(START.map((t) => `${t.col},${t.row}`)), base = new Set(BASE_TILES.map((t) => `${t.col},${t.row}`));
  const mouths = burrows.map((side) => BURROWS[side]);
  const rocks: [number, number][] = [], amps: [number, number][] = [], acid: [number, number][] = [], mud: [number, number][] = [], barren: [number, number][] = [], tall: [number, number][] = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => {
    const at = `${c},${r}`, mouth = mouths.some((b) => b.col === c && b.row === r);
    if ((ch === 'W') !== wall.has(at) || (ch === 'B') !== base.has(at) || (ch === 'O') !== mouth) throw new Error(`siege layout: wall, building or burrow out of place at ${at}`);
    if (ch !== '.' && ch !== 'm' && ch !== 'O' && mouths.some((b) => Math.max(Math.abs(b.col - c), Math.abs(b.row - r)) <= BURROW_CLEAR)) throw new Error(`siege layout: "${ch}" in a burrow's mouth at ${at}`);
    if (ch === 'R') rocks.push([c, r]);
    else if (ch === 'T') { rocks.push([c, r]); tall.push([c, r]); }
    else if (ch === 'A') amps.push([c, r]);
    else if (ch === '~') acid.push([c, r]);
    else if (ch === 'm') mud.push([c, r]);
    else if (ch === 'x') barren.push([c, r]);
    else if (!'.WBO'.includes(ch)) throw new Error(`unknown siege layout tile "${ch}" at ${at}`);
  }));
  return { rocks, amps, ground: { acid, mud, barren, tall } };
}
