import './styles.css';
import { Game } from './game/Game.ts';
import { loadBase } from './render/baseModel.ts';
import { loadSoldier } from './render/soldierModel.ts';
import { loadSwarm } from './render/bugModels.ts';
import { loadTowers, type DivisionUrls } from './render/towerModels.ts';
import { loadAircraft } from './render/aircraft.ts';
import aircraftModel from './assets/aircraft/aircraft.glb?url';
import aircraftColor from './assets/aircraft/color.webp?url';
import aircraftNormal from './assets/aircraft/normal.webp?url';
import aircraftOrm from './assets/aircraft/orm.webp?url';
import aircraftIndex from './assets/aircraft/index.json';
import towerColor from './assets/towers/color.webp?url';
import towerNormal from './assets/towers/normal.webp?url';
import towerOrm from './assets/towers/orm.webp?url';
import towerModel from './assets/towers/towers.glb?url';
import baseColor from './assets/base/color.webp?url';
import baseNormal from './assets/base/normal.webp?url';
import baseOrm from './assets/base/orm.webp?url';
import baseGlow from './assets/base/glow.webp?url';
import baseModel from './assets/base/base.glb?url';
import soldierColor from './assets/soldier/color.webp?url';
import soldierNormal from './assets/soldier/normal.webp?url';
import soldierOrm from './assets/soldier/orm.webp?url';
import soldierModel from './assets/soldier/soldier.glb?url';

// Each catalog division is a folder of its own (tools/blender/catalog_towers.py): <name>.glb, three atlas maps and an index.json of its towers.
const divisionFiles = import.meta.glob<string>('./assets/towers/*/*.{glb,webp}', { eager: true, query: '?url', import: 'default' });
const divisionIndexes = import.meta.glob<{ towers: Record<string, unknown> }>('./assets/towers/*/index.json', { eager: true, import: 'default' });
const divisions: DivisionUrls[] = Object.entries(divisionIndexes).map(([path, index]) => {
  const folder = path.slice(0, path.lastIndexOf('/'));
  const name = folder.slice(folder.lastIndexOf('/') + 1);
  const file = (leaf: string) => divisionFiles[`${folder}/${leaf}`];
  return { model: file(`${name}.glb`), color: file('color.webp'), normal: file('normal.webp'), orm: file('orm.webp'), kinds: Object.keys(index.towers) };
});

const swarmFiles = import.meta.glob<string>(['./assets/swarm/*/model.glb', './assets/swarm/atlas-*.webp'], { eager: true, query: '?url', import: 'default' });

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const boot = document.querySelector<HTMLElement>('#boot')!;

// A reload or navigation mid-boot aborts the model downloads; that is the player leaving, not a failure to report.
let leaving = false;
addEventListener('beforeunload', () => { leaving = true; });
addEventListener('pagehide', () => { leaving = true; });

function showBootError(error: unknown): void {
  if (leaving) return;
  console.error(error);
  boot.classList.remove('done');
  boot.classList.add('error');
  boot.textContent = String(error).includes('Bug model')
    ? 'The game could not load its models. Check your connection and reload.'
    : 'This device could not start WebGL 2. Try a current browser with hardware acceleration.';
}

const art = Promise.all([
  loadSwarm(swarmFiles),
  loadTowers({ model: towerModel, color: towerColor, normal: towerNormal, orm: towerOrm }, divisions),
  loadBase({ model: baseModel, color: baseColor, normal: baseNormal, orm: baseOrm, glow: baseGlow }),
  loadSoldier({ model: soldierModel, color: soldierColor, normal: soldierNormal, orm: soldierOrm }),
  loadAircraft({ model: aircraftModel, color: aircraftColor, normal: aircraftNormal, orm: aircraftOrm }, aircraftIndex as never),
]).then(([bugs, towers, base, soldier, aircraft]) => ({ bugs, towers, base, soldier, aircraft }));
art.catch(() => {}); // Reported below, once the loading screen is up.

// Let the loading screen paint before the synchronous scene build.
requestAnimationFrame(() => setTimeout(async () => {
  try {
    const game = new Game(canvas, ui, await art);
    await game.prepare();
    game.start();
    requestAnimationFrame(() => boot.classList.add('done'));
    if (import.meta.hot) import.meta.hot.dispose(() => game.dispose());
  } catch (error) {
    showBootError(error);
  }
}, 0));
