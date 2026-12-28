import { AIMED, DIFFICULTY, ENEMIES, TOWERS, TOWER_ORDER, type Difficulty, type Division, type EnemyKind, type Role, type TargetMode, type TowerKind, type TowerLevel } from '../sim/config.ts';
import { DIVISION_NAME, DIVISION_SHORT, ROW, dockOf, shown } from './arsenal.ts';
import type { CombatSim, Side, Tower } from '../sim/combat.ts';
import { SOLDIER, WALL } from '../sim/siege/config.ts';
import type { SiegeSim, Structure } from '../sim/siege/siege.ts';
import type { Sim } from '../sim/sim.ts';
import { ICONS } from './icons.ts';
import { towerIcon } from './towerIcons.ts';
import { offerMarkup, ordersMarkup } from './cards.ts';
import { stackMods } from '../sim/cards.ts';
import { ABILITIES, ARCING, COMMANDER, TERRAIN, MUTATORS, SQUAD } from '../sim/dynamics.ts';
import { BRANCHES, RANK_COST, SKILL_LIST, SKILL_RANKS, pointsSpent, rankOf, type SkillBranch, type SkillId, type SkillRanks } from '../sim/skills.ts';
import type { Carry } from '../sim/stage.ts';
import { ACTS, PHASES, challengesCount, challengesOf, isOpen, type CampaignProgress, type Challenge, type ChallengeProgress, type Medal, type Phase } from '../game/campaign.ts';

export type Screen = 'menu' | 'journey' | 'briefing' | 'closing' | 'advance' | 'skills' | 'playing' | 'paused' | 'settings' | 'help' | 'victory' | 'defeat';

export interface Settings {
  sfx: number;
  music: number;
  muted: boolean;
  shake: boolean;
  /** Siege: the camera follows the fight on its own. */
  autoCamera: boolean;
  quality: 'auto' | 'high' | 'low';
  difficulty: Difficulty;
  mode: 'lane' | 'siege';
  /** Free play: the classic five towers, or every catalog tower (plan C1). */
  arsenal: 'classic' | 'catalog';
  /** English is the source; Portuguese is laid over it (src/ui/i18n.ts). */
  language: 'en' | 'pt';
}

export type BuildKind = TowerKind | 'wall';

/** An arrow on the screen edge: where it sits, which way it points and the world spot it leads to. */
export interface AlertView { id: string; text: string; label: string; x: number; y: number; angle: number; wx: number; wz: number }

export type UiAction =
  | { type: 'direct' } | { type: 'advance' } | { type: 'skills' } | { type: 'skillsBack' } | { type: 'respec' } | { type: 'rank'; id: SkillId }
  | { type: 'start' } | { type: 'restart' } | { type: 'menu' } | { type: 'resume' } | { type: 'pause' }
  | { type: 'settings' } | { type: 'help' } | { type: 'back' }
  | { type: 'build'; kind: BuildKind } | { type: 'division'; div: Division } | { type: 'upgrade' } | { type: 'sell' } | { type: 'target' } | { type: 'deselect' }
  | { type: 'repair' } | { type: 'repairAll' } | { type: 'hire' }
  | { type: 'card'; index: number }
  | { type: 'supply' } | { type: 'emp' } | { type: 'command' } | { type: 'mutator'; index: number }
  | { type: 'wave' } | { type: 'strike' } | { type: 'speed' } | { type: 'mute' } | { type: 'confirm' } | { type: 'cancel' }
  | { type: 'campaign' } | { type: 'phase'; n: number } | { type: 'deploy' } | { type: 'journey' } | { type: 'next' } | { type: 'continue' }
  | { type: 'alert'; x: number; z: number } | { type: 'follow' } | { type: 'freecam' } | { type: 'freeze' } | { type: 'recenter' }
  | { type: 'setting'; key: keyof Settings; value: Settings[keyof Settings] };

/** A lane stage whose rock cuts the line of fire, and one where guns stand only on marked pads (LaneStage.terrain). */
const walled = (sim: CombatSim): boolean => sim.mode === 'lane' && (sim as Sim).map.walls;
const marked = (sim: CombatSim): boolean => sim.mode === 'lane' && !!(sim as Sim).stage.terrain;

export interface HudState {
  sim: CombatSim;
  screen: Screen;
  build: BuildKind | null;
  /** The division tab on show while the arsenal is longer than one row. */
  division: Division;
  selected: Tower | null;
  /** Siege: the selected wall piece, and a drawn wall run waiting for Deploy. */
  picked: Structure | null;
  pendingRow: readonly { col: number; row: number }[] | null;
  /** The mode chosen in the menu. */
  menuMode: 'lane' | 'siege';
  striking: boolean;
  /** Aiming the Supply Drop (campaign abilities). */
  supplying: boolean;
  /** The Commander's order is armed: the next tap sends him. */
  commanding?: boolean;
  speed: number;
  held: boolean;
  pendingTile: boolean;
  touch: boolean;
  best: number;
  /** Siege: the player has taken the camera, so the Follow button is offered. */
  cameraManual: boolean;
  /** A campaign run: the medal of this result and whether a next phase can be started. */
  campaign: { medal: Medal; hasNext: boolean; phase: Phase; difficulty: Difficulty; met: readonly Challenge['id'][] } | null;
}

const color = (kind: TowerKind) => `#${TOWERS[kind].color.toString(16).padStart(6, '0')}`;
const BRANCH_NAME: Record<SkillBranch, string> = { assault: 'Assault', engineering: 'Engineering', command: 'Command' };
const MODE_LABEL: Record<TargetMode, string> = { first: 'First', strong: 'Strongest', close: 'Closest' };
const WALL_COLOR = '#b9b2a2';
const SOLDIER_COLOR = '#a9bd6a';
const PIECE_NAME: Record<Structure['kind'], string> = { wall: 'Wall', gate: 'Gate', post: 'Watch post', tower: 'Tower' };
const siegeOf = (sim: CombatSim): SiegeSim | null => (sim.mode === 'siege' ? sim as SiegeSim : null);
const LEDE = { lane: 'The nests are open. Hold the outpost through fifteen waves.', siege: 'The swarm comes from every side. Hold the walls through ten waves.' };

const ROLE_LABEL: Record<Role, string> = {
  core: 'Main gun', aoe: 'Area damage', antiArmor: 'Anti-armor', control: 'Slows', support: 'Support', economy: 'Economy', detect: 'Sees hidden', global: 'Strikes anywhere',
};

/** The popup of a dock card: what the tower (or the wall, or a soldier) does, its price and its first-level numbers. */
function cardTip(kind: string): string {
  const row = (label: string, value: string | number) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  if (kind === 'wall') return `<header><b>Wall</b><small>Siege</small></header><p>Blocks a tile: the swarm walks around it, or chews through it.</p><dl>${row('Cost', WALL.cost)}${row('Health', WALL.hp)}</dl>`;
  if (kind === 'soldier') return `<header><b>Soldier</b><small>Siege</small></header><p>A rifleman who fights the bugs that reach the base, and gets back up after a while when he falls.</p><dl>${row('Cost', SOLDIER.cost)}${row('Health', SOLDIER.hp)}${row('Damage', SOLDIER.damage)}</dl>`;
  const spec = TOWERS[kind as TowerKind];
  if (!spec) return '';
  const l = spec.levels[0];
  const stats = [row('Cost', l.cost), l.damage ? row('Damage', l.damage) : '', l.range ? row('Range', `${l.range} tiles`) : '', l.rate ? row('Rate', `${l.rate}/s`) : '', l.income ? row('Pays', `+${l.income} a wave`) : ''].join('');
  const tags = spec.roles.map((r) => `<span>${ROLE_LABEL[r]}</span>`).join('');
  return `<header><b>${spec.name}</b><small>${DIVISION_NAME[spec.div]}</small></header><p>${spec.role}</p><dl>${stats}</dl><footer>${tags}</footer>`;
}

const SHELL = `
<header id="topbar" class="hud">
  <div class="cluster core" title="Base integrity">
    <i>${ICONS.core}</i>
    <div><label>Base</label><b data-t="lives">20</b></div>
    <div class="integrity"><span data-el="integrity"></span></div>
  </div>
  <div class="cluster credits" title="Credits"><i>${ICONS.credit}</i><div><label>Credits</label><b data-t="credits">0</b></div><em class="income" data-el="income" title="Paid when a wave is cleared" hidden><span data-t="income"></span><small>/wave</small></em></div>
  <div class="cluster waves" title="Wave"><i>${ICONS.wave}</i><div><label>Wave</label><b><span data-t="wave">0</span><small data-t="total">/15</small></b></div><div class="integrity progress"><span data-el="waveFill" style="width:0"></span></div></div>
  <div class="spacer"></div>
  <button class="icon-btn" data-act="speed" aria-label="Game speed"><b data-t="speed">1×</b></button>
  <button class="icon-btn" id="follow" data-act="follow" aria-label="Follow the action" title="Follow the action (R)" hidden>${ICONS.target}</button>
  <button class="icon-btn" data-act="freecam" aria-label="Free camera" title="Free camera (C)">${ICONS.camera}</button>
  <button class="icon-btn" data-act="mute" data-el="mute" aria-label="Toggle sound">${ICONS.sound}</button>
  <button class="icon-btn" data-act="pause" aria-label="Pause">${ICONS.pause}</button>
</header>
<div id="boss" class="hud" hidden><label data-t="bossName">Queen</label><div class="boss-bar"><span data-el="boss"></span></div></div>
<div id="banner" aria-live="assertive"></div>
<div id="active-orders" class="hud" data-el="activeOrders" aria-label="Field orders in force" hidden></div>
<div id="alerts" class="hud"></div>
<button id="repair" class="hud" data-act="repairAll" hidden>${ICONS.repair}<span>Repair all</span><small data-t="repairAllCost"></small></button>
<div id="hint" class="hud" aria-live="polite"></div>
<div id="console" class="hud">
  <section id="wavepanel">
    <div class="preview"><label data-t="previewLabel">Next wave</label><div class="chips" data-el="chips"></div></div>
    <button class="call" data-act="wave"><span data-t="callLabel">Start wave</span><small data-t="callSub">Space</small><em data-el="callFill"></em></button>
  </section>
  <section id="dock" aria-label="Build towers">
    <nav class="tabs" data-el="tabs" role="tablist" aria-label="Tower divisions" hidden></nav>
    <div class="cards">
    <div class="towers" data-el="towers"></div>
    <button class="card" data-act="build" data-kind="wall" style="--accent:${WALL_COLOR}" aria-label="Wall, ${WALL.cost} credits" hidden>
      <kbd>6</kbd><i>${ICONS.wall}</i><b>Wall</b><span>${WALL.cost}</span>
    </button>
    <button class="card" data-act="hire" data-kind="soldier" style="--accent:${SOLDIER_COLOR}" aria-label="Hire a soldier, ${SOLDIER.cost} credits" hidden>
      <kbd>7</kbd><i>${ICONS.soldier}</i><b>Soldier</b><span>${SOLDIER.cost}</span>
      <small class="count" data-t="soldierCount"></small><em class="back" data-t="soldierBack" data-el="soldierBack" hidden></em>
    </button>
    </div>
  </section>
  <section id="inspector" hidden>
    <div class="who"><i data-el="inIcon"></i><div><b data-t="inName"></b><small data-t="inSub"></small></div></div>
    <dl data-el="inStats"></dl>
    <div class="acts">
      <button class="act upgrade" data-act="upgrade">${ICONS.up}<span data-t="upLabel">Upgrade</span><small data-t="upCost"></small></button>
      <button class="act repair" data-act="repair" hidden>${ICONS.repair}<span>Repair</span><small data-t="repairCost"></small></button>
      <button class="act" data-act="target">${ICONS.target}<span>Target</span><small data-t="mode"></small></button>
      <button class="act sell" data-act="sell">${ICONS.sell}<span>Sell</span><small data-t="sellValue"></small></button>
      <button class="act close" data-act="deselect" aria-label="Close">${ICONS.close}</button>
    </div>
  </section>
  <button id="strike" data-act="strike" aria-label="Artillery strike">
    <i>${ICONS.strike}</i><b>Strike</b><small data-t="strikeSub">Q</small><em aria-hidden="true"></em>
  </button>
</div>
<div id="orbital" class="hud" hidden>
  <button id="command" class="orb" data-act="command" aria-label="Commander: send him to a spot of the field" hidden>
    <i>${ICONS.soldier}</i><b>Cmdr</b><small data-t="commandSub">H</small><em aria-hidden="true"></em>
  </button>
  <button id="supply" class="orb" data-act="supply" aria-label="Supply drop: towers under it fire faster">
    <i>${ICONS.up}</i><b>Supply</b><small data-t="supplySub">G</small><em aria-hidden="true"></em>
  </button>
  <button id="emp" class="orb" data-act="emp" aria-label="EMP pulse: stuns every bug on the field">
    <i>${ICONS.wave}</i><b>EMP</b><small data-t="empSub">V</small><em aria-hidden="true"></em>
  </button>
</div>
<section id="mutators" class="hud" hidden aria-label="Risk for credits">
  <header><b>Risk for credits</b><small>Next wave · call it to skip</small></header>
  <div data-el="mutatorList"></div>
</section>
<div id="confirm" class="hud" hidden>
  <button class="yes" data-act="confirm">${ICONS.check}<span data-t="confirmLabel">Deploy</span></button>
  <button class="no" data-act="cancel" aria-label="Cancel">${ICONS.close}</button>
</div>

<div id="freecam" hidden>
  <p class="desktop-only">Drag to orbit · right-drag or WASD to move · wheel to zoom</p>
  <p class="touch-only">Drag to orbit · two fingers to move and zoom</p>
  <div>
    <button data-act="freeze" aria-pressed="false"><i data-el="freezeIcon">${ICONS.pause}</i><span data-t="freezeLabel">Freeze</span></button>
    <button data-act="recenter"><i>${ICONS.target}</i><span>Recenter</span></button>
    <button data-act="freecam"><i>${ICONS.close}</i><span>Exit</span></button>
  </div>
</div>

<section id="orders" role="dialog" aria-modal="true" aria-labelledby="ordersTitle" hidden>
  <div class="terminal">
    <header><small>Field Orders · Command uplink</small><h2 id="ordersTitle">Select one</h2></header>
    <div class="offer" data-el="offer"></div>
    <button class="confirm" data-act="takeCard" disabled hidden>${ICONS.check}<span>Confirm</span></button>
  </div>
</section>

<section class="screen" data-screen="menu">
  <div class="menu-card">
    <p class="eyebrow">Frontier defense command</p>
    <h1>STARSHIP<span>DEFENSE</span></h1>
    <p class="lede" data-t="lede">${LEDE.lane}</p>
    <div class="segmented" role="radiogroup" aria-label="Difficulty">
      ${(Object.keys(DIFFICULTY) as Difficulty[]).map((d) => `<button role="radio" data-set="difficulty" data-value="${d}">${DIFFICULTY[d].label}</button>`).join('')}
    </div>
    <button class="primary" data-act="campaign">${ICONS.play}<span>Campaign</span></button>
    <p class="eyebrow free-label">Free play</p>
    <div class="segmented" role="radiogroup" aria-label="Mode">
      <button role="radio" data-set="mode" data-value="lane">Lane</button>
      <button role="radio" data-set="mode" data-value="siege">Siege</button>
    </div>
    <div class="segmented" role="radiogroup" aria-label="Arsenal">
      <button role="radio" data-set="arsenal" data-value="classic">Classic</button>
      <button role="radio" data-set="arsenal" data-value="catalog">Catalog</button>
    </div>
    <p class="record" data-t="record"></p>
    <button class="free" data-act="start">${ICONS.play}<span>Deploy</span></button>
    <div class="row"><button data-act="help">How to play</button><button data-act="settings">Settings</button></div>
  </div>
</section>

<section class="screen" data-screen="journey">
  <div class="modal journey" role="dialog" aria-label="Journey">
    <p class="eyebrow">Planet Hadra</p><h2>Journey</h2>
    <p class="note" data-t="journeyLevel"></p>
    <div data-el="journeyList"></div>
    <button data-act="skills">Commander skills<small data-t="skillBadge"></small></button>
    <button data-act="menu">Main menu</button>
  </div>
</section>

<section class="screen" data-screen="skills">
  <div class="modal skills" role="dialog" aria-label="Commander skills">
    <p class="eyebrow">Commander</p><h2>Skills</h2>
    <p class="note" data-t="skillPoints"></p>
    <div class="branches" data-el="branches"></div>
    <button class="primary" data-act="skillsBack"><span>Done</span></button>
    <button data-act="respec">Reset points</button>
  </div>
</section>

<section class="screen" data-screen="advance">
  <div class="modal" role="dialog" aria-label="Sector clear">
    <p class="eyebrow" data-t="advPhase"></p><h2>Sector clear</h2>
    <dl class="summary" data-el="advSummary"></dl>
    <p data-t="advNext"></p>
    <button class="primary" data-act="advance">${ICONS.play}<span>Move up</span></button>
    <button data-act="skills">Commander skills</button>
    <button data-act="journey">Journey</button>
  </div>
</section>

<section class="screen" data-screen="briefing">
  <div class="modal wide briefing" role="dialog" aria-label="Briefing">
    <p class="eyebrow" data-t="briefAct"></p><h2 data-t="briefName"></h2>
    <div data-el="story"></div>
    <ul class="challenges" data-el="briefChallenges" aria-label="Challenges"></ul>
    <p class="note" data-t="briefWay"></p>
    <button class="primary" data-act="deploy">${ICONS.play}<span>Deploy</span></button>
    <button data-act="direct">Straight to the front</button>
    <button data-act="journey">Journey</button>
  </div>
</section>

<section class="screen" data-screen="closing">
  <div class="modal wide briefing" role="dialog" aria-label="End of the act">
    <p class="eyebrow" data-t="endAct"></p><h2 data-t="endName"></h2>
    <div data-el="ending"></div>
    <button class="primary" data-act="continue">${ICONS.play}<span>Continue</span></button>
  </div>
</section>

<section class="screen" data-screen="paused">
  <div class="modal" role="dialog" aria-label="Paused">
    <p class="eyebrow">Position on hold</p><h2>Paused</h2>
    <button class="primary" data-act="resume">${ICONS.play}<span>Resume</span></button>
    <button data-act="restart">Restart sector</button>
    <button data-act="help">How to play</button>
    <button data-act="settings">Settings</button>
    <button data-act="menu">Main menu</button>
  </div>
</section>

<section class="screen" data-screen="settings">
  <div class="modal" role="dialog" aria-label="Settings">
    <h2>Settings</h2>
    <label class="slider"><span>Effects</span><input type="range" min="0" max="1" step="0.05" data-range="sfx"></label>
    <label class="slider"><span>Music</span><input type="range" min="0" max="1" step="0.05" data-range="music"></label>
    <label class="field"><span>Screen shake &amp; flashes</span><input type="checkbox" data-check="shake"></label>
    <label class="field"><span>Auto camera (siege)</span><input type="checkbox" data-check="autoCamera"></label>
    <div class="field"><span>Graphics</span><div class="segmented">${['auto', 'high', 'low'].map((q) => `<button data-set="quality" data-value="${q}">${q}</button>`).join('')}</div></div>
    <div class="field"><span>Language</span><div class="segmented"><button data-set="language" data-value="en" lang="en">English</button><button data-set="language" data-value="pt" lang="pt-BR">Português</button></div></div>
    <p class="note">Changing graphics or language reloads the page and ends the current run.</p>
    <button class="primary" data-act="back"><span>Done</span></button>
  </div>
</section>

<section class="screen" data-screen="help">
  <div class="modal wide" role="dialog" aria-label="How to play">
    <h2>How to play</h2>
    <p>Build towers beside the lane. Bugs that reach the base drain its integrity.</p>
    <ul class="roster">${TOWER_ORDER.map((k) => `<li style="--accent:${color(k)}"><i>${ICONS[k]}</i><b>${TOWERS[k].name}</b><span>${TOWERS[k].role}</span></li>`).join('')}</ul>
    <p><b>Ammo dumps</b> add 30% damage. <b>Strike</b> drops an artillery salvo on an area. Calling a wave early pays a bonus.</p>
    <p><b>Siege:</b> bugs come from the marked sides. They walk round short detours and chew through everything else. Drag with the <b>Wall</b> to draw a run; repair between waves with <b>E</b> or Repair all. <b>Soldiers</b> act on their own: they sortie through quiet gates and shoot from the walls. With the wall in hand, move the view with the right button or two fingers.</p>
    <p><b>Campaign:</b> every phase starts with a way in: win it, and the credits and the card you earned go on with you. Waves overlap; the field empties only at the end of a tide, when you repair and pick a card.</p>
    <p><b>Bosses</b> stop and mark the ground before a blow. A <b>Strike</b> on the boss, or an <b>EMP</b>, breaks it. Right after a blow its guard is down: no armor, and every hit bites deeper.</p>
    <p>The Commander shoots, rallies the towers beside him and opens supply crates by standing next to them. Medals and challenges earn points for his skills.</p>
    <p class="keys desktop-only">1–6 build · 7 soldier · E repair · U upgrade · X sell · T targeting · Q strike · G supply drop · V EMP · H Commander · Space next wave · F speed · P pause · C free camera · wheel zoom · drag pan</p>
    <p class="keys touch-only">Tap a tower, tap a pad, then Deploy. Tap a built tower to upgrade it. Pinch to zoom, drag to pan. The camera button lets you look around.</p>
    <button class="primary" data-act="back"><span>Got it</span></button>
  </div>
</section>

${(['victory', 'defeat'] as const).map((s) => `
<section class="screen result ${s}" data-screen="${s}">
  <div class="modal" role="dialog" aria-label="${s}">
    <p class="eyebrow">${s === 'victory' ? 'Nests sealed' : 'Outpost lost'}</p>
    <h2>${s === 'victory' ? 'Victory' : 'Line broken'}</h2>
    <div class="stars" data-el="stars-${s}"></div>
    <dl class="summary" data-el="summary-${s}"></dl>
    <ul class="challenges" data-el="challenges-${s}" aria-label="Challenges"></ul>
    <p class="note" data-t="tip-${s}"></p>
    <button class="primary" data-act="restart">${ICONS.play}<span>${s === 'victory' ? 'Play again' : 'Retry'}</span></button>
    <button data-act="next" hidden>Next phase</button>
    <button data-act="journey" hidden>Journey</button>
    <button data-act="menu">Main menu</button>
  </div>
</section>`).join('')}
<div id="towerTip" class="tower-tip" role="tooltip" hidden></div>
`;

export class Ui {
  private readonly root: HTMLElement;
  private readonly texts = new Map<string, HTMLElement[]>();
  private readonly els = new Map<string, HTMLElement>();
  private readonly cache = new Map<string, string>();
  private bannerTimer = 0;
  private resultShown: Screen | null = null;
  /** Field Orders on touch: the card a tap has highlighted, waiting for Confirm. */
  private orderPick: number | null = null;
  private touchMode = false;

  constructor(root: HTMLElement, private readonly dispatch: (action: UiAction) => void) {
    this.root = root;
    root.innerHTML = SHELL;
    root.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => {
      const key = el.dataset.t!;
      this.texts.set(key, [...(this.texts.get(key) ?? []), el]);
    });
    root.querySelectorAll<HTMLElement>('[data-el]').forEach((el) => this.els.set(el.dataset.el!, el));
    root.addEventListener('click', this.onClick);
    root.addEventListener('input', this.onInput);
    root.addEventListener('pointerover', this.onTipPointer);
    root.addEventListener('pointerout', this.onTipLeave);
    root.addEventListener('focusin', this.onTipFocus);
    root.addEventListener('focusout', this.onTipBlur);
  }

  // ---- The card popup (user request 2026-12-08): what a tower does, shown on mouse hover or keyboard focus, never on touch.
  private readonly onTipPointer = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    const card = (event.target as HTMLElement).closest<HTMLElement>('#dock .card[data-kind]');
    if (card) this.showTip(card); else this.hideTip();
  };
  /** Leaving a card for anything that is not a card (the canvas lies outside the UI root, so pointerover never fires there). */
  private readonly onTipLeave = (event: PointerEvent) => {
    const to = event.relatedTarget as HTMLElement | null;
    if (!to?.closest?.('#dock .card[data-kind]')) this.hideTip();
  };
  private readonly onTipFocus = (event: FocusEvent) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('#dock .card[data-kind]');
    if (card) this.showTip(card);
  };
  private readonly onTipBlur = () => this.hideTip();

  private showTip(card: HTMLElement): void {
    const tip = this.root.querySelector<HTMLElement>('#towerTip');
    const html = cardTip(card.dataset.kind!);
    if (!tip || !html) return;
    if (tip.dataset.kind !== card.dataset.kind) { tip.innerHTML = html; tip.dataset.kind = card.dataset.kind; }
    tip.hidden = false;
    const r = card.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.round(Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8))}px`;
    tip.style.top = `${Math.round(Math.max(8, r.top - h - 10))}px`;
  }

  private hideTip(): void {
    const tip = this.root.querySelector<HTMLElement>('#towerTip');
    if (tip && !tip.hidden) { tip.hidden = true; delete tip.dataset.kind; }
  }

  private readonly onClick = (event: Event) => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    button.blur();
    if (button.dataset.phase) {
      this.dispatch({ type: 'phase', n: Number(button.dataset.phase) });
    } else if (button.dataset.alert) {
      this.dispatch({ type: 'alert', x: Number(button.dataset.x), z: Number(button.dataset.z) });
    } else if (button.dataset.set) {
      this.dispatch({ type: 'setting', key: button.dataset.set as keyof Settings, value: button.dataset.value as Settings[keyof Settings] });
    } else if (button.dataset.skill) {
      this.dispatch({ type: 'rank', id: button.dataset.skill as SkillId });
    } else if (button.dataset.act === 'card') {
      // A click takes the card; on touch a tap only highlights it, and Confirm takes it, so a stray tap never picks.
      const index = Number(button.dataset.index);
      if (this.touchMode) this.orderPick = index;
      else this.dispatch({ type: 'card', index });
    } else if (button.dataset.act === 'mutator') {
      this.dispatch({ type: 'mutator', index: Number(button.dataset.index) });
    } else if (button.dataset.act === 'takeCard') {
      if (this.orderPick !== null) this.dispatch({ type: 'card', index: this.orderPick });
    } else if (button.dataset.act === 'build') {
      this.dispatch({ type: 'build', kind: button.dataset.kind as TowerKind });
    } else if (button.dataset.act === 'division') {
      this.dispatch({ type: 'division', div: Number(button.dataset.div) as Division });
    } else if (button.dataset.act) {
      this.dispatch({ type: button.dataset.act } as UiAction);
    }
  };

  private readonly onInput = (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (input.dataset.range) this.dispatch({ type: 'setting', key: input.dataset.range as keyof Settings, value: Number(input.value) });
    if (input.dataset.check) this.dispatch({ type: 'setting', key: input.dataset.check as keyof Settings, value: input.checked });
  };

  private text(key: string, value: string): void {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    for (const el of this.texts.get(key) ?? []) el.textContent = value;
  }

  private html(key: string, value: string): void {
    if (this.cache.get(`h:${key}`) === value) return;
    this.cache.set(`h:${key}`, value);
    this.els.get(key)!.innerHTML = value;
  }

  private el<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.root.querySelector<T>(selector)!;
  }

  syncSettings(settings: Settings): void {
    this.root.querySelectorAll<HTMLElement>('[data-set]').forEach((b) => {
      const on = String(settings[b.dataset.set as keyof Settings]) === b.dataset.value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-range]').forEach((i) => { i.value = String(settings[i.dataset.range as 'sfx' | 'music']); });
    this.el<HTMLInputElement>('[data-check="shake"]').checked = settings.shake;
    this.el<HTMLInputElement>('[data-check="autoCamera"]').checked = settings.autoCamera;
    this.html('mute', settings.muted ? ICONS.mute : ICONS.sound);
  }

  setScreen(screen: Screen): void {
    document.body.dataset.screen = screen;
    this.root.querySelectorAll<HTMLElement>('.screen').forEach((s) => {
      const active = s.dataset.screen === screen;
      s.classList.toggle('active', active);
      s.inert = !active;
    });
    if (screen !== 'victory' && screen !== 'defeat') this.resultShown = null;
  }

  /** The journey: ten phases in four acts, each with its state and the medal won on this difficulty. */
  renderJourney(progress: CampaignProgress, difficulty: Difficulty, done: ChallengeProgress = {}, free = 0): void {
    this.text('skillBadge', free > 0 ? `${free} free` : '');
    const roman = ['I', 'II', 'III', 'IV'];
    this.text('journeyLevel', `Difficulty: ${DIFFICULTY[difficulty].label}`);
    this.el('[data-el="journeyList"]').innerHTML = ACTS.map((act) => `<h3>Act ${roman[act.n - 1]} · ${act.name}</h3><div class="nodes">${PHASES.filter((p) => p.act === act.n).map((p) => {
      const state = !p.playable ? 'ahead' : isOpen(progress, p.n) ? 'open' : 'locked';
      const medal = progress[`${p.id}:${difficulty}`] ?? 0;
      const stars = [1, 2, 3].map((i) => `<u class="${i <= medal ? 'lit' : ''}">&#9733;</u>`).join('');
      // Two marks beside the medals: the challenges of the phase, lit once met (on any difficulty that counts).
      const met = challengesOf(p).filter((c) => done[`${p.id}:${c.id}`]);
      const marks = challengesOf(p).map((c) => `<s class="${met.includes(c) ? 'lit' : ''}" title="${c.name}">&#9670;</s>`).join('');
      return `<button class="node" data-phase="${p.n}" data-state="${state}" data-medal="${medal}" data-challenges="${met.length}"${state === 'open' ? '' : ' disabled'}><b>${p.n}</b><span>${p.name}</span><i>${p.mode === 'lane' ? 'Lane' : 'Siege'}</i><em aria-label="${medal} of 3 medals, ${met.length} of 2 challenges">${stars}<span class="marks">${marks}</span></em></button>`;
    }).join('')}</div>`).join('');
  }

  /** The briefing of a phase: where it is, and the few lines that tell why. */
  /** The two challenges as list items: met ones ticked. `note`, when given, heads the list. */
  private challengeList(phase: Phase, met: (c: Challenge) => boolean, note: string): string {
    return `<li class="head">${note}</li>` + challengesOf(phase).map((c) => `<li data-challenge="${c.id}" data-met="${met(c)}"><b>${met(c) ? '&#9670;' : '&#9671;'}</b><span><strong>${c.name}</strong> ${c.text}</span></li>`).join('');
  }

  setBriefing(phase: Phase, done: ChallengeProgress = {}, difficulty: Difficulty = 'commander'): void {
    this.el('[data-el="briefChallenges"]').innerHTML = this.challengeList(phase, (c) => !!done[`${phase.id}:${c.id}`], challengesCount(difficulty) ? 'Challenges' : 'Challenges · count on Commander and Ace');
    const act = ACTS.find((a) => a.n === phase.act)!;
    this.text('briefAct', `Act ${['I', 'II', 'III', 'IV'][phase.act - 1]} · ${act.name} · ${phase.mode === 'lane' ? 'Lane' : 'Siege'}`);
    this.text('briefName', phase.name);
    this.text('briefWay', `Way in: ${phase.sectors.map((s) => s.name).join(', ')}`);
    this.el('[data-el="story"]').innerHTML = phase.story.map((line) => `<p>${line}</p>`).join('');
  }

  /** The closing of an act: its title and the lines that say what the squad leaves behind. */
  setEnding(phase: Phase, ending: { title: string; text: string[] }): void {
    const act = ACTS.find((a) => a.n === phase.act)!;
    this.text('endAct', `Act ${['I', 'II', 'III', 'IV'][phase.act - 1]} · ${act.name} · Complete`);
    this.text('endName', ending.title);
    this.el('[data-el="ending"]').innerHTML = ending.text.map((line) => `<p>${line}</p>`).join('');
  }

  /** Arrows on the edge of the field that point to trouble out of sight. */
  setAlerts(list: readonly AlertView[]): void {
    const box = this.el('#alerts');
    const keep = new Set(list.map((a) => a.id));
    for (const node of [...box.children] as HTMLElement[]) if (!keep.has(node.dataset.alert!)) node.remove();
    for (const a of list) {
      let node = box.querySelector<HTMLElement>(`[data-alert="${a.id}"]`);
      if (!node) {
        node = document.createElement('button');
        node.className = 'alert';
        node.dataset.alert = a.id;
        node.innerHTML = '<i class="arrow" aria-hidden="true">&#9650;</i><b></b>';
        box.appendChild(node);
      }
      node.style.left = `${a.x.toFixed(1)}px`;
      node.style.top = `${a.y.toFixed(1)}px`;
      node.dataset.x = String(a.wx);
      node.dataset.z = String(a.wz);
      if (node.dataset.label !== a.label) { node.dataset.label = a.label; node.setAttribute('aria-label', a.label); }
      node.querySelector<HTMLElement>('.arrow')!.style.transform = `rotate(${a.angle.toFixed(0)}deg)`;
      const text = node.querySelector('b')!;
      if (node.dataset.text !== a.text) { node.dataset.text = a.text; text.textContent = a.text; }
    }
  }

  setFreeCamera(on: boolean): void {
    document.body.classList.toggle('free-cam', on);
    this.el('#freecam').hidden = !on;
  }

  /** The campaign's Supply Drop and EMP buttons, and the risk offer before a marked wave. */
  private updateOrbital(s: HudState): void {
    const { sim } = s;
    const orbital = this.el('#orbital');
    const hero = sim.commander;
    orbital.hidden = (!sim.abilitiesEnabled && !hero) || s.screen !== 'playing';
    if (!orbital.hidden) {
      const cmd = this.el<HTMLButtonElement>('#command');
      cmd.hidden = !hero;
      if (hero) {
        const down = hero.stance === 'down';
        cmd.disabled = down || sim.over;
        cmd.classList.toggle('ready', !cmd.disabled);
        cmd.classList.toggle('on', !!s.commanding);
        // The ring shows his health; down, the seconds before he is back.
        this.text('commandSub', down ? `${Math.ceil(hero.respawnIn)}s` : s.touch ? 'Move' : 'H');
        cmd.style.setProperty('--charge', String(down ? 0 : Math.round((hero.hp / hero.maxHp) * 100) / 100));
      }
      this.el('#supply').hidden = this.el('#emp').hidden = !sim.abilitiesEnabled;
      const set = (id: 'supply' | 'emp', cooldown: number, full: number, key: string, on: boolean) => {
        const b = this.el<HTMLButtonElement>(`#${id}`);
        b.disabled = cooldown > 0 || sim.phase !== 'running';
        b.classList.toggle('ready', !b.disabled);
        b.classList.toggle('on', on);
        this.text(`${id}Sub`, cooldown > 0 ? `${Math.ceil(cooldown)}s` : sim.phase !== 'running' ? 'Standby' : s.touch ? 'Ready' : key);
        b.style.setProperty('--charge', String(Math.round((1 - cooldown / full) * 100) / 100));
      };
      set('supply', sim.supplyCooldown, ABILITIES.supply.cooldown, 'G', s.supplying);
      set('emp', sim.empCooldown, ABILITIES.emp.cooldown, 'V', false);
    }
    const panel = this.el('#mutators');
    const offer = s.screen === 'playing' ? sim.mutatorOffer : null;
    const taken = s.screen === 'playing' && sim.mutator && !sim.mutatorOffer ? sim.mutator : null;
    panel.hidden = !offer && !taken;
    const key = offer ? offer.join(',') : taken ? `taken:${taken}` : '';
    if (panel.dataset.key !== key) {
      panel.dataset.key = key;
      panel.classList.toggle('taken', !!taken);
      this.html('mutatorList', offer
        ? offer.map((id, i) => `<button class="mutator" data-act="mutator" data-index="${i}"><b>${MUTATORS[id].name}</b><span>${MUTATORS[id].risk}</span><em>+${MUTATORS[id].reward}</em></button>`).join('')
        : taken ? `<p class="mutator-taken"><b>${MUTATORS[taken].name}</b><span>${MUTATORS[taken].risk}</span></p>` : '');
    }
  }

  banner(title: string, subtitle = '', tone: 'info' | 'danger' | 'good' = 'info'): void {
    const el = this.el('#banner');
    el.className = '';
    el.innerHTML = `<strong>${title}</strong>${subtitle ? `<span>${subtitle}</span>` : ''}`;
    void el.offsetWidth;
    el.className = `show ${tone}`;
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => { el.className = ''; }, 2200);
  }

  clearBanner(): void {
    window.clearTimeout(this.bannerTimer);
    this.el('#banner').className = '';
  }

  floater(x: number, y: number, label: string, tone: 'gain' | 'loss' = 'gain'): void {
    if (this.root.querySelectorAll('.floater').length > 14) return;
    const node = document.createElement('div');
    node.className = `floater ${tone}`;
    node.textContent = label;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    node.addEventListener('animationend', () => node.remove());
    this.root.appendChild(node);
  }

  pulse(selector: 'core' | 'credits'): void {
    const el = this.el(`.cluster.${selector}`);
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  /** Screen space reserved by persistent HUD, so the camera can frame the board around it. */
  insets(): { top: number; right: number; bottom: number; left: number } {
    // Layout offsets ignore the HUD's slide-in transform, which would skew the framing mid-transition.
    const top = this.el('#topbar'), box = this.el('#console');
    const topBottom = top.offsetTop + top.offsetHeight;
    // Short landscape screens dock the console as a right-hand column.
    if (box.offsetLeft > window.innerWidth / 2) return { top: topBottom + 2, right: window.innerWidth - box.offsetLeft + 4, bottom: 6, left: 6 };
    // Portrait keeps a strip under the top bar for the titan health bar (and, on phones, the camera button).
    const portrait = window.innerHeight > window.innerWidth;
    const strip = !portrait ? 4 : window.innerWidth <= 600 ? 44 : 22;
    return { top: topBottom + strip, right: 6, bottom: Math.max(0, window.innerHeight - box.offsetTop) + 6, left: 6 };
  }

  private chips(sim: CombatSim, waveIndex: number): string {
    if (waveIndex >= sim.totalWaves) return '<span class="chip">Final wave</span>';
    const groups = sim.preview(waveIndex);
    const icon = (kind: EnemyKind) => `<i class="${kind}" title="${ENEMIES[kind].name}: ${ENEMIES[kind].trait}">${ICONS[kind]}</i>`;
    if (sim.mode === 'siege') {
      // One chip per side: which bugs, and how many in all.
      return (['N', 'E', 'S', 'W'] as Side[]).flatMap((side) => {
        const here = groups.filter((g) => g.side === side);
        if (!here.length) return [];
        const total = here.reduce((n, g) => n + g.count, 0);
        return [`<span class="chip side"><em>${side}</em>${here.map((g) => icon(g.kind)).join('')}<b>${total}</b></span>`];
      }).join('');
    }
    const counts = new Map<EnemyKind, number>();
    for (const g of groups) counts.set(g.kind, (counts.get(g.kind) ?? 0) + g.count);
    return [...counts].map(([kind, n]) =>
      `<span class="chip ${kind}" title="${ENEMIES[kind].name}: ${ENEMIES[kind].trait}">${ICONS[kind]}<b>${n}</b><small>${ENEMIES[kind].trait}</small></span>`).join('');
  }

  /** What is happening on the ground comes first; a crate still waiting is said when there is nothing more urgent. */
  private hint(s: HudState): string {
    const said = this.situation(s), { sim } = s;
    if (said || s.screen !== 'playing' || s.build || sim.wave === 0 || sim.commander?.stance === 'down') return said;
    return sim.crates.some((c) => !c.open && sim.wave >= c.wave) && Math.floor(sim.time / 8) % 3 === 0 ? 'A supply crate is out there: send the Commander to it' : '';
  }

  private situation(s: HudState): string {
    const { sim } = s;
    if (s.screen !== 'playing') return '';
    const siege = sim.mode === 'siege';
    if (s.commanding) return s.touch ? 'Tap where the Commander should go' : 'Click where the Commander should go · Esc cancels';
    if (s.supplying) return s.touch ? 'Tap near your towers to drop supplies' : 'Click near your towers to drop supplies · Esc cancels';
    if (s.striking) return s.touch ? `Tap the ${siege ? 'swarm' : 'lane'} to call the artillery strike` : `Click the ${siege ? 'swarm' : 'lane'} to strike · Esc cancels`;
    if (s.build && (s.pendingTile || s.pendingRow)) return 'Tap Deploy to confirm';
    if (s.build === 'wall') return s.touch ? 'Drag to draw a wall · two fingers move the view' : 'Drag to draw a wall · right drag moves the view';
    if (s.build) {
      const spec = TOWERS[s.build];
      if (sim.credits < spec.levels[0].cost) return `${spec.name} needs ${spec.levels[0].cost} credits`;
      // Where rock cuts the line of fire the first purchases are told so: the dots on the road show what the pad sees.
      if (walled(sim) && sim.towers.length < 3) return ARCING.includes(s.build) ? `${spec.name}: fires over the rock from any pad` : `${spec.name}: bright dots are the road it sees · rock blocks the rest`;
      return `${spec.name}: ${spec.role}`;
    }
    if (siege) {
      const field = sim as SiegeSim, ground = field.stage.ground;
      if (sim.towers.length === 0 && sim.wave === 0) {
        // The first thing a redesigned siege says: how to build, and the rule of its ground.
        const rule = ground?.outpost ? 'the pump outside the wall must stand too'
          : ground?.escort ? 'survivors will drive in: keep the swarm off their truck'
          : ground?.acid?.length ? 'nothing is built on acid, and only Burrowers cross it'
          : ground?.holes ? (ground.barren?.length ? 'rails and pits take no tower, and new shafts will open' : 'the nest will break through inside the wall') : '';
        if (rule) return `${s.touch ? 'Pick a tower, then tap inside the wall' : 'Pick a tower, then click inside the wall'} · ${rule}`;
        return s.touch ? 'Pick a tower, then tap inside the wall' : 'Pick a tower (1–5) and click inside the wall · 6 draws wall';
      }
      // What is happening now comes before what the next wave brings, and the next wave is only announced in the lull before it.
      if (field.convoy) return `Survivors on the road: transport at ${Math.max(1, Math.round((field.convoy.hp / field.convoy.maxHp) * 100))}%`;
      if (!field.fighting) {
        if (field.holeNext) return 'The ground opens at the ring next wave: what stands there is lost';
        if (field.escortNext) return 'Survivors drive in next wave along the dotted street';
        if (field.queenPath) return 'The Queen comes next wave: the dots are her way in, and walls will not hold her';
      }
      if (sim.wave === 0) return 'Arrows show where the swarm will come from';
      if (sim.wave >= 3 && sim.wave < 5 && sim.strikeCooldown === 0 && sim.enemies.length > 15) return 'Artillery strike is ready';
      if (field.outpost && field.outpost.hp < field.outpost.maxHp) return `${ground!.outpost!.name} at ${Math.max(1, Math.round((field.outpost.hp / field.outpost.maxHp) * 100))}%`;
      if (ground?.escort && field.saved + field.lost > 0) return `Survivors: ${field.saved} in, ${field.lost} lost`;
      return '';
    }
    const lane = siege ? null : (sim as Sim);
    if (sim.towers.length === 0 && marked(sim) || sim.towers.length === 0 && lane?.map.vents.length) {
      // The first thing a phase says: how to build, and the rule of its ground.
      const rule = lane?.map.cover.length ? 'nothing can be shot under a shed roof'
        : lane?.map.ice.length ? 'on ice the bugs run fast and nothing slows them'
        : lane?.map.vents.length ? 'three vents burn here: when one wakes, the pads round it go dark for a wave'
        : walled(sim) ? 'ledges reach further and see over the rock' : 'ledges reach further';
      return `${s.touch ? 'Pick a tower, then tap' : 'Pick a tower, then click'} one of the steel pads · ${rule}`;
    }
    if (sim.towers.length === 0) return s.touch ? 'Pick a tower, then tap a pad beside the lane' : 'Pick a tower (1–5), then click a pad beside the lane';
    if (sim.wave === 0) return 'Ready? Start the first wave';
    if (sim.wave >= 1 && sim.wave < 3 && !s.selected && sim.towers.every((t) => t.level === 0) && sim.credits >= 80) return 'Select a built tower to upgrade it';
    if (sim.wave >= 3 && sim.wave < 5 && sim.strikeCooldown === 0 && sim.enemies.length > 10) return 'Artillery strike is ready';
    // A vent is the last thing said: nothing more urgent is waiting.
    if (lane?.map.vents.length) {
      if (lane.ventNow >= 0) return 'Vent burning: guns inside the ring are down this wave';
      if (lane.ventNext >= 0) return 'A vent wakes next wave: guns inside the ring will go dark';
    }
    return '';
  }

  update(s: HudState): void {
    const { sim } = s;
    this.text('lives', String(sim.lives));
    this.text('credits', String(Math.floor(sim.credits)));
    const income = sim.income;
    this.text('income', income > 0 ? `+${income}` : '');
    this.els.get('income')!.hidden = income === 0;
    this.text('wave', String(sim.wave));
    this.text('total', `/${sim.totalWaves}`);
    this.text('speed', `${s.speed}×`);
    this.text('freezeLabel', s.held ? 'Resume' : 'Freeze');
    this.html('freezeIcon', s.held ? ICONS.play : ICONS.pause);
    this.el('#freecam [data-act="freeze"]').setAttribute('aria-pressed', String(s.held));
    const ratio = sim.lives / sim.maxLives;
    const integrity = this.els.get('integrity')!;
    integrity.style.width = `${ratio * 100}%`;
    this.el('.cluster.core').classList.toggle('low', ratio <= 0.3);
    this.els.get('waveFill')!.style.width = `${(sim.wave / sim.totalWaves) * 100}%`;

    const siege = siegeOf(sim);
    document.body.classList.toggle('siege', !!siege);
    document.body.classList.toggle('last-stand', sim.standing > 0 && s.screen === 'playing');
    this.text('lede', LEDE[s.menuMode]);
    this.syncDock(sim.buildable, s.division);
    this.touchMode = s.touch;
    const offer = s.screen === 'playing' && !sim.over ? sim.offer : null;
    this.el('#orders').hidden = !offer;
    document.body.classList.toggle('ordering', !!offer);
    if (!offer) this.orderPick = null;
    else {
      this.html('offer', offerMarkup(offer, this.orderPick, !s.touch));
      const take = this.el<HTMLButtonElement>('#orders .confirm');
      take.hidden = !s.touch;
      take.disabled = this.orderPick === null;
    }
    this.els.get('activeOrders')!.hidden = sim.cards.length === 0;
    this.html('activeOrders', ordersMarkup(sim.cards, sim.prototypes));
    const wallCost = siege?.wallCost ?? WALL.cost;
    this.root.querySelectorAll<HTMLButtonElement>('.card').forEach((card) => {
      const kind = card.dataset.kind as BuildKind | 'soldier';
      // The soldier is hired on the spot: no tool to hold, no tile to pick.
      if (kind === 'soldier') { this.soldierCard(card, siege); return; }
      if (kind === 'wall') card.hidden = !siege;
      else card.hidden = !sim.canUse(kind);
      card.classList.toggle('on', s.build === kind);
      card.classList.toggle('poor', sim.credits < (kind === 'wall' ? wallCost : TOWERS[kind].levels[0].cost));
      // A kind the run may only keep so many of: once they all stand, the card shows Max and cannot be picked.
      const capped = kind !== 'wall' && sim.atLimit(kind);
      card.classList.toggle('capped', capped);
      card.disabled = capped;
      const price = card.querySelector('span');
      const label = kind === 'wall' ? String(wallCost) : capped ? 'Max' : String(TOWERS[kind].levels[0].cost);
      if (price && card.dataset.price !== label) { card.dataset.price = label; price.textContent = label; }
      card.setAttribute('aria-pressed', String(s.build === kind));
    });

    const finalWave = sim.wave >= sim.totalWaves;
    const counting = Number.isFinite(sim.nextWaveIn);
    // Within a tide the next wave is on its way whatever still stands on the field.
    const tide = Number.isFinite(sim.pressIn) && !sim.over;
    this.text('previewLabel', finalWave ? 'Hold the line' : sim.canCallWave ? 'Next wave' : 'Incoming next');
    this.html('chips', this.chips(sim, sim.wave));
    this.text('callLabel', finalWave ? 'Final wave' : sim.wave === 0 ? 'Start wave' : sim.canCallWave ? 'Call wave' : 'Wave inbound');
    this.text('callSub', counting ? `${Math.ceil(sim.nextWaveIn)}s · +${sim.earlyBonus}` : tide ? `In ${Math.ceil(sim.pressIn)}s` : sim.canCallWave && sim.earlyBonus ? `Early +${sim.earlyBonus}` : sim.canCallWave && !s.touch ? 'Space' : '');
    const call = this.el<HTMLButtonElement>('.call');
    call.disabled = !sim.canCallWave;
    call.classList.toggle('ready', sim.canCallWave && sim.wave === 0 && sim.towers.length > 0);
    this.els.get('callFill')!.style.transform = `scaleX(${counting ? sim.nextWaveIn / sim.breakLength : tide ? sim.pressIn / ((sim as Sim | SiegeSim).stage.press?.[sim.wave - 1] || 1) : 0})`;

    const strike = this.el<HTMLButtonElement>('#strike');
    strike.hidden = !sim.strikeEnabled;
    const cooling = sim.strikeCooldown > 0;
    strike.disabled = cooling || sim.phase !== 'running';
    strike.classList.toggle('on', s.striking);
    strike.classList.toggle('ready', !strike.disabled);
    this.text('strikeSub', cooling ? `${Math.ceil(sim.strikeCooldown)}s` : sim.phase !== 'running' ? 'Standby' : s.touch ? 'Ready' : 'Q');
    strike.style.setProperty('--charge', String(Math.round((1 - sim.strikeCooldown / sim.strikeRecharge) * 100) / 100));
    this.updateOrbital(s);

    const inspector = this.el('#inspector');
    const tower = s.selected;
    const open = !!tower || !!s.picked;
    inspector.hidden = !open;
    this.el('#console').classList.toggle('inspecting', open);
    this.el('.act.upgrade').hidden = !tower;
    this.el('[data-act="target"]').hidden = !tower;
    if (tower) this.inspect(sim, tower, s.touch);
    else if (siege && s.picked) this.inspectPiece(siege, s.picked);
    const piece = siege ? s.picked ?? (tower ? siege.structureAt(tower.col, tower.row) ?? null : null) : null;
    const repair = this.el<HTMLButtonElement>('.act.repair');
    repair.hidden = !piece;
    if (siege && piece) {
      const price = siege.repairCost(piece);
      repair.disabled = !siege.canRepair || price === 0 || sim.credits < price;
      this.text('repairCost', price === 0 ? 'Intact' : siege.canRepair ? String(price) : 'In break');
    }
    const allCost = siege?.canRepair ? siege.repairAllCost() : 0;
    const repairAll = this.el<HTMLButtonElement>('#repair');
    repairAll.hidden = !(allCost > 0 && s.screen === 'playing' && !s.pendingTile && !s.pendingRow);
    repairAll.disabled = sim.credits <= 0;
    this.el('#follow').hidden = !(siege && s.screen === 'playing' && s.cameraManual);
    this.text('repairAllCost', String(allCost));

    // One bar: a boss before a mini boss, and of two the more hurt one.
    const boss = sim.enemies.filter((e) => e.kind === 'leviathan' || e.kind === 'ram' || e.elite)
      .sort((a, b) => Number(b.elite?.rank !== 'mini') - Number(a.elite?.rank !== 'mini') || a.hp / a.maxHp - b.hp / b.maxHp)[0];
    this.el('#boss').hidden = !boss;
    const guard = boss?.blow?.phase === 'warn' ? ' · Winding up' : boss?.blow?.phase === 'open' ? ' · Guard down' : '';
    if (boss) this.text('bossName', (boss.elite?.name ?? ENEMIES[boss.kind].name) + guard);
    if (boss) this.els.get('boss')!.style.width = `${((boss.hp + boss.shield) / (boss.maxHp + boss.maxShield)) * 100}%`;

    const confirm = this.el('#confirm');
    confirm.hidden = !(s.build && (s.pendingTile || s.pendingRow) && s.screen === 'playing');
    if (!confirm.hidden) {
      let cost = s.build === 'wall' ? wallCost : TOWERS[s.build!].levels[0].cost;
      let label = `Deploy · ${cost}`;
      if (siege && s.pendingRow) {
        // Only what can really go up is counted.
        const count = Math.min(Math.floor(sim.credits / wallCost), s.pendingRow.filter((t) => siege.canBuild(t.col, t.row)).length);
        label = `Deploy ${count} · ${count * wallCost}`;
        cost = count ? wallCost : Infinity;
      }
      this.text('confirmLabel', label);
      this.el<HTMLButtonElement>('#confirm .yes').disabled = sim.credits < cost;
    }
    const hint = this.hint(s);
    const hintEl = this.el('#hint');
    if (this.cache.get('hint') !== hint) { this.cache.set('hint', hint); hintEl.textContent = hint; }
    hintEl.classList.toggle('show', !!hint && confirm.hidden);

    this.text('record', s.best > 0 ? `Best score ${s.best.toLocaleString('en-US')}` : '');
    if ((s.screen === 'victory' || s.screen === 'defeat') && this.resultShown !== s.screen) this.result(s);
  }

  /** Lays the tower cards out from the stage arsenal: one row up to five towers, else division tabs and the active division's cards. */
  private syncDock(arsenal: readonly TowerKind[], active: Division): void {
    const dock = dockOf(arsenal);
    const kinds = shown(dock, arsenal, active);
    this.els.get('tabs')!.hidden = !dock.tabbed;
    this.html('tabs', dock.tabbed ? dock.tabs.map((d) => `
      <button class="tab${d === active ? ' on' : ''}" role="tab" data-act="division" data-div="${d}" aria-selected="${d === active}" aria-label="${DIVISION_NAME[d]} division, ${dock.cards[d].length} towers">
        <span class="full">${DIVISION_NAME[d]}</span><span class="short">${DIVISION_SHORT[d]}</span><small>${dock.cards[d].length}</small>
      </button>`).join('') : '');
    this.html('towers', kinds.map((kind, i) => {
      const spec = TOWERS[kind];
      const icon = towerIcon(kind);
      const pays = spec.levels[0].income;
      return `
    <button class="card" data-act="build" data-kind="${kind}" style="--accent:${color(kind)}" aria-label="${spec.name} tower, ${spec.levels[0].cost} credits${pays ? `, pays ${pays} credits per wave cleared` : ''}">
      ${i < ROW ? `<kbd>${i + 1}</kbd>` : ''}<i>${icon}</i><b>${spec.name}</b><span>${spec.levels[0].cost}</span>${pays ? `<em class="yield" title="Credits per wave cleared">+${pays}</em>` : ''}
    </button>`;
    }).join(''));
    this.el('#dock').classList.toggle('tabbed', dock.tabbed);
    document.body.classList.toggle('tabbed', dock.tabbed);
  }

  private soldierCard(card: HTMLButtonElement, siege: SiegeSim | null): void {
    card.hidden = !siege || !siege.stage.soldiers;
    const back = this.els.get('soldierBack')!;
    const squad = siege?.squad.soldiers ?? [];
    const waits = squad.filter((s) => s.stance === 'down').map((s) => s.respawnIn);
    back.hidden = !waits.length;
    if (!siege) return;
    this.text('soldierCount', `${squad.length}/${SOLDIER.max}`);
    // The soonest of those who fell.
    this.text('soldierBack', waits.length ? `${Math.ceil(Math.min(...waits))}s` : '');
    const poor = siege.credits < SOLDIER.cost;
    card.disabled = poor || siege.over || squad.length >= SOLDIER.max;
    card.classList.toggle('poor', poor && squad.length < SOLDIER.max);
  }

  private inspectPiece(sim: SiegeSim, piece: Structure): void {
    this.el('#inspector').style.setProperty('--accent', WALL_COLOR);
    this.html('inIcon', ICONS.wall);
    this.text('inName', `${piece.starting ? 'Old ' : ''}${PIECE_NAME[piece.kind]}`);
    this.text('inSub', piece.starting ? 'Weak · replace with new wall' : 'Perimeter');
    this.html('inStats', `<div><dt>Health</dt><dd>${Math.ceil(piece.hp)} / ${piece.maxHp}</dd></div>`);
    this.text('sellValue', `+${sim.structureValue(piece)}`);
  }

  private inspect(sim: CombatSim, tower: Tower, touch: boolean): void {
    const spec = TOWERS[tower.kind];
    const now = sim.stats(tower);
    const vet = tower.vet ?? 0;
    const next = tower.level < 2 ? sim.stats(tower, tower.level + 1) : sim.upgradeCost(tower) !== null ? sim.stats(tower, 2, vet + 1) : null;
    this.el('#inspector').style.setProperty('--accent', color(tower.kind));
    this.html('inIcon', towerIcon(tower.kind));
    this.text('inName', `${spec.name} Mk ${'I'.repeat(tower.level + 1)}${vet ? ` ${'★'.repeat(vet)}` : ''}`);
    const pays = now.income !== undefined;
    // The Mortar and the Drone are aimed by the player: the line under the name says how, until a reticle is set.
    const aimHint = AIMED.includes(tower.kind) && !tower.aim ? ` · ${touch ? 'hold the ground to aim' : 'click the ground to aim'}` : '';
    // A tower that only gives an aura counts the fighting towers it reaches instead of kills.
    const reach = now.aura !== undefined && !now.damage
      ? sim.towers.filter((t) => t !== tower && Math.hypot(t.x - tower.x, t.z - tower.z) <= now.aura! && !TOWERS[t.kind].roles.some((r) => r === 'economy' || r === 'support')).length
      : null;
    this.text('inSub', `${tower.amp ? 'Ammo dump · ' : ''}${pays ? `${tower.earned} credits paid` : reach !== null ? `${reach} tower${reach === 1 ? '' : 's'} in reach` : `${tower.kills} kills`}${aimHint}`);
    // Field Orders in force mark the rows they lift (the numbers shown already carry them).
    const boost = sim.cards.length ? stackMods(sim.cards, tower.kind) : {};
    const lifted: Record<string, boolean> = {
      Damage: !!boost.damage || (!!boost.damageWhileIntact && sim.lives >= sim.maxLives), Range: !!boost.range, Rate: !!boost.rate,
      Blast: !!boost.splash, Chain: !!boost.chain, Slow: !!boost.slow,
    };
    const row = (label: string, a: number, b: number | undefined, format = (v: number) => String(Math.round(v * 10) / 10)) =>
      `<div><dt>${label}</dt><dd>${lifted[label] ? '<i class="order-up" title="Field Orders">▲</i>' : ''}${format(a)}${b !== undefined && b !== a ? `<em>→ ${format(b)}</em>` : ''}</dd></div>`;
    // An income tower never fires: its card is the sum it pays when a wave is cleared, not a gun.
    // An aura tower never fires either: its card is what it gives the towers around it.
    const gives = now.aura !== undefined && !now.damage;
    const pct = (v: number) => `+${Math.round(v * 100)}%`;
    const pair = (label: string, show: (l: TowerLevel) => string) => {
      const x = show(now), y = next ? show(next) : undefined;
      return `<div><dt>${label}</dt><dd>${x}${y !== undefined && y !== x ? `<em>→ ${y}</em>` : ''}</dd></div>`;
    };
    let stats = gives
      ? row('Aura', now.aura!, next?.aura, (v) => v.toFixed(1)) + row('Range', now.auraRange ?? 0, next?.auraRange, pct)
        + pair('Thermal', (l) => (l.thermal ? 'on' : 'off')) + pair('Ballistic', (l) => (l.auraRate ? `${pct(l.auraRate)} rate · ${Math.round((l.auraPierce ?? 0) * 100)}% pierce` : 'none'))
      : pays
      ? row('Income', now.income!, next?.income, (v) => `+${v}/wave`)
      : row('Damage', now.damage, next?.damage) + row('Range', now.range, next?.range, (v) => v.toFixed(1)) + row('Rate', now.rate, next?.rate, (v) => `${v.toFixed(2)}/s`);
    if (now.splash) stats += row('Blast', now.splash, next?.splash, (v) => v.toFixed(1));
    if (now.chain) stats += row('Chain', now.chain, next?.chain);
    if (now.stunEvery) {
      // "0.5 s / 6": a stun of that length on every sixth discharge.
      const emp = (l: TowerLevel) => `${l.stun} s / ${l.stunEvery}`;
      const a = emp(now), b = next?.stunEvery ? emp(next) : undefined;
      stats += `<div><dt>EMP</dt><dd>${a}${b !== undefined && b !== a ? `<em>→ ${b}</em>` : ''}</dd></div>`;
    }
    if (now.slow) stats += row('Slow', now.slow, next?.slow, (v) => `${Math.round(v * 100)}%`);
    if (now.crit) {
      const crit = (l: TowerLevel) => `${l.critHits ?? 1}/${l.crit} x${l.critMul ?? 1}`;
      const a = crit(now), b = next?.crit ? crit(next) : undefined;
      stats += `<div><dt>Crit</dt><dd>${a}${b !== undefined && b !== a ? `<em>→ ${b}</em>` : ''}</dd></div>`;
    }
    if (now.cone) {
      // The flame: its cone and the burn it leaves (true damage a second, for so long).
      stats += row('Burn', now.dot ?? 0, next?.dot, (v) => `${v}/s · ${now.dotTime ?? 3} s`);
    }
    if (now.bomb) {
      // The plane's bombs (damage, every so many seconds while a bug is under it) and, from level 3, its missile volleys.
      stats += pair('Bombs', (l) => `${l.bomb} · ${l.bombEvery} s`);
      if (now.missiles || next?.missiles) stats += pair('Missiles', (l) => (l.missiles ? `${l.missiles} x${l.missileDamage} · ${l.missileEvery} s` : 'none'));
    }
    if (tower.kind === 'gunship' && (now.missiles || next?.missiles)) {
      // The gunship's missile volleys (none at level 1).
      stats += pair('Missiles', (l) => (l.missiles ? `${l.missiles} x${l.missileDamage} · ${l.missileEvery} s` : 'none'));
    }
    if (now.minis) {
      // The engineer's minis: how many stand now out of the most it keeps, and how often it sets one up.
      const up = sim.minis.filter((m) => m.owner === tower.id).length;
      stats += row('Minis', now.minis, next?.minis, (v) => (v === now.minis ? `${up} / ${v}` : String(v)));
      stats += pair('Mini', (l) => `${l.miniDamage} · ${l.miniEvery} s`);
    }
    if (now.mines) {
      // The seeder: how many of its mines are down now out of the most it keeps, and from level 3 that they stay between waves.
      const down = sim.mines.filter((m) => m.owner === tower.id).length;
      stats += row('Mines', now.mines, next?.mines, (v) => (v === now.mines ? `${down} / ${v}` : String(v)));
    }
    if (now.ramp) {
      // The lance's ramp: the most it multiplies its burn by after four seconds on one bug, and where it stands right now.
      stats += row('Ramp', now.ramp, next?.ramp, (v) => `x${v}`);
      if (tower.kind === 'plasma') stats += `<div><dt>Heat</dt><dd>x${Math.min(now.ramp, 1 + ((now.ramp - 1) * (tower.lockTime ?? 0)) / 4).toFixed(1)}</dd></div>`;
    }
    if (tower.kind === 'vulcan') {
      // The barrels' speed right now (a quarter to full) and, from level 3, the armor its rounds ignore.
      stats += `<div><dt>Spin</dt><dd>${Math.round((tower.spin ?? 0.25) * 100)}%</dd></div>`;
      if (now.armorPierce || next?.armorPierce) stats += row('Pierce', now.armorPierce ?? 0, next?.armorPierce, (v) => (v ? `${Math.round(v * 100)}%` : 'none'));
    }
    if (now.auraMax) {
      // A support tower that also fights (the Overclock): the rate and damage it gives its strongest neighbours, its reach in tiles and how many it lifts.
      stats += row('Boost', now.auraRate ?? 0, next?.auraRate, pct) + row('Bonus', now.auraDamage ?? 0, next?.auraDamage, (v) => `+${v}`)
        + row('Aura', now.aura ?? 0, next?.aura, (v) => v.toFixed(1)) + row('Lifts', now.auraMax, next?.auraMax);
    }
    // Acid (the Polymer's goo, the Overclock's flask): the armor it eats off the bugs it coats, while the coat lasts.
    if (now.corrode || next?.corrode) stats += row('Acid', now.corrode ?? 0, next?.corrode, (v) => (v ? `-${v}` : 'none'));
    if (now.reveal || next?.reveal) stats += row('Mark', now.reveal ?? 0, next?.reveal, (v) => (v ? `${v} s` : 'none'));
    // Campaign dynamics: the squad this tower is part of, and the combo it is linked into.
    if (sim.inSquad(tower)) stats += `<div class="dyn"><dt>Squad</dt><dd>${SQUAD[TOWERS[tower.kind].div].label.split(': ')[1]}</dd></div>`;
    if (tower.high) stats += `<div class="dyn"><dt>High ground</dt><dd>+${Math.round(TERRAIN.highRange * 100)}% range${walled(sim) ? ', sees over the rock' : ''}</dd></div>`;
    if (sim.offline(tower)) stats += `<div class="dyn"><dt>Vent</dt><dd>Shut down this wave</dd></div>`;
    else if (walled(sim)) stats += `<div class="dyn"><dt>Line of fire</dt><dd>${ARCING.includes(tower.kind) ? 'Fires over the rock' : 'Rock blocks it'}</dd></div>`;
    if (sim.rallied(tower)) stats += `<div class="dyn"><dt>Rally</dt><dd>Commander: +${Math.round((COMMANDER.rallyRate + sim.skillSum((k) => k.hero?.rallyRate)) * 100)}% fire rate</dd></div>`;
    if (tower.jam) stats += `<div class="dyn"><dt>Jammed</dt><dd>Cannot fire: ${Math.ceil(tower.jam)} s</dd></div>`;
    if (sim.dynamics?.combos && tower.kind === 'tesla' && sim.linkedCryo(tower)) stats += `<div class="dyn"><dt>Combo</dt><dd>Thermal Shock ×2</dd></div>`;
    if (sim.dynamics?.combos && tower.kind === 'incin') stats += `<div class="dyn"><dt>Combo</dt><dd>Lights Polymer coats</dd></div>`;
    const standing = siegeOf(sim)?.structureAt(tower.col, tower.row);
    if (standing) stats += `<div><dt>Health</dt><dd>${Math.ceil(standing.hp)} / ${standing.maxHp}</dd></div>`;
    this.html('inStats', stats);
    const cost = sim.upgradeCost(tower);
    this.text('upLabel', cost === null ? 'Maxed' : tower.level >= 2 ? 'Veteran' : 'Upgrade');
    this.text('upCost', cost === null ? 'Mk III' : String(cost));
    this.el<HTMLButtonElement>('.act.upgrade').disabled = cost === null || sim.credits < cost;
    const lob = AIMED.includes(tower.kind);
    const free = tower.kind === 'drone' ? 'Strip' : tower.kind === 'gunship' ? 'Chase' : 'Auto';
    this.text('mode', tower.kind === 'cryo' || tower.kind === 'mines' ? 'Area' : pays ? 'Passive' : gives ? 'Aura' : lob ? (tower.aim ? 'Reticle' : free) : MODE_LABEL[tower.mode]);
    // The Mortar and the Drone have no target mode: the button hands a reticle back to auto, so it has nothing to do while the gun is on auto.
    this.el<HTMLButtonElement>('[data-act="target"]').disabled = tower.kind === 'cryo' || tower.kind === 'mines' || pays || gives || (lob && !tower.aim);
    this.text('sellValue', `+${sim.sellValue(tower)}`);
  }

  /** The skills screen: three branches of four, each skill with its ranks, its effect and what the next rank costs. */
  renderSkills(ranks: SkillRanks, points: number): void {
    const left = points - pointsSpent(ranks);
    this.text('skillPoints', `${left} of ${points} points left · medals and challenges earn more`);
    this.els.get('branches')!.innerHTML = BRANCHES.map((branch) => `
      <section class="branch ${branch}"><h3>${BRANCH_NAME[branch]}</h3>${SKILL_LIST.filter((d) => d.branch === branch).map((d) => {
        const rank = rankOf(ranks, d.id), cost = RANK_COST[rank];
        const pips = Array.from({ length: SKILL_RANKS }, (_, i) => `<i class="${i < rank ? 'lit' : ''}"></i>`).join('');
        return `<button class="skill" data-skill="${d.id}" ${rank >= SKILL_RANKS || cost > left ? 'aria-disabled="true"' : ''} aria-label="${d.name}, rank ${rank} of ${SKILL_RANKS}">
          <b>${d.name}</b><span class="pips">${pips}</span><small>${d.text}</small><em>${rank >= SKILL_RANKS ? 'Full' : `Cost ${cost}`}</em></button>`;
      }).join('')}</section>`).join('');
  }

  /** Between two sectors of a phase: what was won and what goes on. */
  setAdvance(phase: Phase, sector: number, sim: CombatSim, carry: Carry): void {
    this.text('advPhase', `Phase ${phase.n} · ${phase.sectors[sector].name}`);
    const next = phase.sectors[sector + 1];
    this.els.get('advSummary')!.innerHTML = [
      ['Base integrity', `${sim.lives}/${sim.maxLives}`], ['Hostiles destroyed', String(sim.kills)],
      ['Credits forward', `+${carry.credits ?? 0}`], ['Orders in force', String(carry.cards?.length ?? 0)],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    this.text('advNext', `Next: ${next ? next.name : phase.name}`);
  }

  private result(s: HudState): void {
    this.resultShown = s.screen;
    const { sim, screen } = s;
    const won = screen === 'victory';
    const stars = s.campaign ? s.campaign.medal : won ? (sim.lives >= sim.maxLives * 0.9 ? 3 : sim.lives >= sim.maxLives * 0.5 ? 2 : 1) : 0;
    const here = (act: string) => this.el<HTMLElement>(`section[data-screen="${screen}"] [data-act="${act}"]`);
    here('next').hidden = !(s.campaign && won && s.campaign.hasNext);
    here('journey').hidden = !s.campaign;
    here('menu').hidden = !!s.campaign;
    const list = this.els.get(`challenges-${screen}`)!;
    const counts = !!s.campaign && won && challengesCount(s.campaign.difficulty);
    list.hidden = !counts;
    list.innerHTML = counts ? this.challengeList(s.campaign!.phase, (c) => s.campaign!.met.includes(c.id), 'Challenges') : '';
    this.els.get(`stars-${screen}`)!.innerHTML = won ? [1, 2, 3].map((i) => `<span class="${i <= stars ? 'lit' : ''}">${ICONS.core}</span>`).join('') : '';
    const minutes = Math.floor(sim.time / 60), seconds = String(Math.floor(sim.time % 60)).padStart(2, '0');
    this.els.get(`summary-${screen}`)!.innerHTML = [
      ['Wave', `${sim.wave}/${sim.totalWaves}`], ['Hostiles destroyed', String(sim.kills)], [sim.mode === 'siege' ? 'Hits on base' : 'Breaches', String(sim.leaked)],
      ['Base integrity', `${sim.lives}/${sim.maxLives}`], ['Combat time', `${minutes}:${seconds}`], ['Score', sim.score.toLocaleString('en-US')],
    ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const preview = sim.preview(Math.max(0, sim.wave - 1));
    const has = (k: EnemyKind) => preview.some((g) => g.kind === k);
    const tip = won ? (stars < 3 ? `Keep base integrity above ${s.campaign ? 80 : 90}% for three marks.` : 'Flawless defense.')
      : sim.mode === 'siege' && (sim as SiegeSim).outpost?.hp === 0 ? 'The pump fell. Put guns and a wall round it before the south burrow wakes.'
      : sim.mode === 'siege' && (sim as SiegeSim).stage.ground?.escort && (sim as SiegeSim).lost >= (sim as SiegeSim).stage.ground!.escort!.lose ? 'Two transports were lost. Put guns along the dotted street before the wave starts.'
      : sim.mode === 'siege' ? 'Tip: Put towers on the marked sides and rebuild the gates first.'
      : has('warden') ? 'Tip: Ricochet slugs deal double damage to shields.'
      : has('bulwark') ? 'Tip: Piercer slugs ignore armor.'
      : has('mite') ? 'Tip: Cryo plus Artillery clears swarms.'
      : has('leviathan') ? 'Tip: Upgrade the Piercer and save the strike for the queen.'
      : 'Tip: Build where the lane bends so towers fire for longer.';
    this.text(`tip-${screen}`, tip);
  }

  dispose(): void {
    this.root.removeEventListener('click', this.onClick);
    this.root.removeEventListener('input', this.onInput);
    this.root.removeEventListener('pointerover', this.onTipPointer);
    this.root.removeEventListener('pointerout', this.onTipLeave);
    this.root.removeEventListener('focusin', this.onTipFocus);
    this.root.removeEventListener('focusout', this.onTipBlur);
    window.clearTimeout(this.bannerTimer);
    this.root.innerHTML = '';
  }
}
