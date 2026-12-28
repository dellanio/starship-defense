/// <reference types="vite/client" />

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: {
    frame: number;
    screen: string;
    mode: string;
    /** Siege: every wall piece and tower base standing. */
    structures: { kind: string; col: number; row: number; hp: number; maxHp: number }[];
    phase: string;
    wave: number;
    lives: number;
    credits: number;
    score: number;
    kills: number;
    enemies: number;
    towers: { kind: string; level: number; col: number; row: number; mode: string; aim: { x: number; z: number } | null }[];
    soldiers: { x: number; z: number; hp: number; stance: string }[];
    /** Sector of the campaign run (the last one is the phase itself); -1 outside a campaign run. */
    sector: number;
    pressure: { pressIn: number | null; stood: boolean; champions: string[]; crates: { x: number; z: number; wave: number; kind: string; open: boolean }[]; skills: Record<string, number> };
    commander: { x: number; z: number; hp: number; stance: string; goal: { x: number; z: number } | null } | null;
    strikeCooldown: number;
    speed: number;
    simTime: number;
    freeCamera: boolean;
    look: string;
    /** Number of the campaign phase being played, 0 in free play. */
    campaign: number;
    /** Challenges the finished campaign run met, and every one kept in the save ("phase-3:own"). */
    challenges: { met: string[]; saved: string[] };
    /** Length of the lane route the field on show draws (0 in a siege). */
    fieldPath: number;
    /** The Ram's phase, how many points of the lane its warning lights, and its charges so far; null with no Ram. */
    boss: { phase: string; strip: number; charges: number } | null;
    /** Camera shakes applied so far. */
    shakes: number;
    /** How many stage fields have been built so far. */
    stageBuilds: number;
    /** A campaign look adds landmarkModel ('block' | 'meshy') and its biome's own counts. */
    siegeFx: { holes: number; warning: boolean; convoy: boolean; trail: number } | null;
    siegeGround: { outpost: { hp: number; maxHp: number } | null; holes: number; holeNext: { col: number; row: number } | null; convoy: { x: number; z: number; hp: number } | null; saved: number; lost: number } | null;
    field: { burrows: number; rocks: number; landmark: string; landmarkModel?: 'block' | 'meshy'; landmarkArt?: string; [extra: string]: number | string | undefined };
    /** Whose sky lights the buildings, through a map (desktop) or the shader (phones), and whether their occlusion pass runs. */
    buildingLight: { sky: string; map: boolean; occlusion: boolean };
    camera: { mode: 'auto' | 'manual'; focus: 'base' | 'invasion' | 'queen' | 'side'; zoom: number; distance: number; held: boolean; decisions: number; elevation: number };
    quality: string;
    resolutionScale: number;
    frameMs: { median: number; p95: number };
    /** programs: shader programs compiled so far. */
    renderer: { calls: number; triangles: number; geometries: number; textures: number; programs: number };
    /** The aircraft in the air: which model they wear and the turn of each rotor (radians, growing or shrinking as it spins). */
    aircraft: { kind: string; model: 'meshy' | 'procedural'; rotors: number[]; screen: [number, number] }[];
    canvas: { clientWidth: number; clientHeight: number; width: number; height: number; dpr: number };
    orders: { offer: string[] | null; cards: string[]; prototypes: string[] };
  };
  __THREE_GAME_TEST_HOOKS__?: {
    seed: (value: number) => void;
    setState: (name: string) => { state: string };
    /** Ends the run at once: a win with this share of the base left, or a defeat. */
    spawnBoss: (kind: 'leviathan' | 'ram', ready?: boolean, at?: 'start' | 'last') => void;
    jumpToWave: (n: number) => void;
    wipeWave: () => void;
    setOffer: (cards: { id: string; prototype?: string }[]) => void;
    placeAndSelect: (kind: string, col?: number, row?: number) => void;
    /** Puts `count` bugs of a kind on the field now (the waves do not carry every kind yet). */
    spawnBugs: (kind: string, count?: number, hpScale?: number) => void;
    startLaneStage: (waypoints: [number, number][]) => void;
    faceBoss: () => void;
    blow: () => 'ready' | 'warn' | 'open' | null;
    /** Starts a free-play stage offering exactly these towers; names that are not towers yet get Sentinel stand-ins spread over the divisions. */
    startArsenal: (arsenal: string[], mode?: 'lane' | 'siege') => void;
    finishRun: (won: boolean, integrity?: number) => void;
    startStage: (id: string, crowded?: boolean, look?: import("./render/looks").LookId, armed?: boolean, way?: number) => { state: string };
    setPausedForScreenshot: (paused: boolean) => void;
    setReducedMotion: (enabled: boolean) => void;
    hideDebugUi: (hidden: boolean) => void;
    /** Brings the tile into view first (the camera becomes manual) unless keepCamera is set. */
    tileToScreen: (col: number, row: number, keepCamera?: boolean) => { x: number; y: number };
    zoomCamera: (factor: number) => void;
    bodyToScreen: (col: number, row: number) => { x: number; y: number };
    fastForward: (seconds: number) => void;
    /** Screen positions of up to n bugs on the field (for the readability check of the campaign looks). */
    enemyScreens: (n: number) => { x: number; y: number }[];
    worldToScreen: (x: number, y: number, z: number) => { x: number; y: number };
    /** Puts one bug of a kind at a world point of the siege field. */
    spawnBugAt: (kind: string, x: number, z: number) => void;
  };
}
