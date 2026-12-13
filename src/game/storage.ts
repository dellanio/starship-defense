import type { Difficulty } from '../sim/config.ts';
import type { Settings } from '../ui/ui.ts';
import type { CampaignProgress, ChallengeProgress, Medal } from './campaign.ts';

const KEY = 'aegis-line:v1';

export type BestKey = Difficulty | `siege:${Difficulty}` | `catalog:${Difficulty}` | `catalog-siege:${Difficulty}`;

export interface Save {
  settings: Settings;
  /** Lane scores are keyed by difficulty, siege scores by "siege:difficulty"; the Catalog arsenal keeps its own ("catalog:", "catalog-siege:"). */
  best: Partial<Record<BestKey, number>>;
  /** Best medal per phase and difficulty, keyed "phase-3:ace". */
  campaign: CampaignProgress;
  /** Challenges met, keyed "phase-3:flawless". Absent in saves older than 2026-12-12: they load with none. */
  challenges: ChallengeProgress;
}

const defaults = (reducedMotion: boolean): Save => ({
  settings: {
    sfx: 0.8, music: 0.5, muted: false, quality: 'auto', difficulty: 'commander', mode: 'lane', arsenal: 'classic',
    shake: !reducedMotion,
    autoCamera: true,
  },
  best: {},
  campaign: {},
  challenges: {},
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Turns whatever was stored into a valid save: old saves, empty ones and damaged ones all load. */
export function parseSave(raw: unknown, reducedMotion: boolean): Save {
  const base = defaults(reducedMotion);
  if (!isRecord(raw)) return base;
  const settings = { ...base.settings, ...(isRecord(raw.settings) ? raw.settings : {}) } as Settings;
  if (!['cadet', 'commander', 'ace'].includes(settings.difficulty)) settings.difficulty = 'commander';
  if (settings.mode !== 'siege') settings.mode = 'lane';
  if (settings.arsenal !== 'catalog') settings.arsenal = 'classic';
  const campaign: CampaignProgress = {};
  if (isRecord(raw.campaign)) {
    for (const [key, value] of Object.entries(raw.campaign)) {
      const medal = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
      campaign[key] = (medal >= 0 && medal <= 3 ? medal : 0) as Medal;
    }
  }
  const challenges: ChallengeProgress = {};
  if (isRecord(raw.challenges)) for (const [key, value] of Object.entries(raw.challenges)) if (value === true && /^phase-\d+:(flawless|own)$/.test(key)) challenges[key] = true;
  return { settings, best: isRecord(raw.best) ? raw.best as Save['best'] : {}, campaign, challenges };
}

/** Where a free-play score is kept: by mode, arsenal and difficulty. */
export function bestKey(mode: Settings['mode'], arsenal: Settings['arsenal'], difficulty: Difficulty): BestKey {
  if (arsenal === 'catalog') return mode === 'siege' ? `catalog-siege:${difficulty}` : `catalog:${difficulty}`;
  return mode === 'siege' ? `siege:${difficulty}` : difficulty;
}

export function loadSave(): Save {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    return parseSave(JSON.parse(localStorage.getItem(KEY) ?? 'null'), reduced);
  } catch {
    return defaults(reduced);
  }
}

export function writeSave(save: Save): void {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
}
