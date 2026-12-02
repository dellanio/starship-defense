import type { Difficulty } from '../sim/config.ts';
import type { Settings } from '../ui/ui.ts';
import type { CampaignProgress, Medal } from './campaign.ts';

const KEY = 'aegis-line:v1';

export interface Save {
  settings: Settings;
  /** Lane scores are keyed by difficulty, siege scores by "siege:difficulty". */
  best: Partial<Record<Difficulty | `siege:${Difficulty}`, number>>;
  /** Best medal per phase and difficulty, keyed "phase-3:ace". */
  campaign: CampaignProgress;
}

const defaults = (reducedMotion: boolean): Save => ({
  settings: {
    sfx: 0.8, music: 0.5, muted: false, quality: 'auto', difficulty: 'commander', mode: 'lane',
    shake: !reducedMotion,
    autoCamera: true,
  },
  best: {},
  campaign: {},
});

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Turns whatever was stored into a valid save: old saves, empty ones and damaged ones all load. */
export function parseSave(raw: unknown, reducedMotion: boolean): Save {
  const base = defaults(reducedMotion);
  if (!isRecord(raw)) return base;
  const settings = { ...base.settings, ...(isRecord(raw.settings) ? raw.settings : {}) } as Settings;
  if (!['cadet', 'commander', 'ace'].includes(settings.difficulty)) settings.difficulty = 'commander';
  if (settings.mode !== 'siege') settings.mode = 'lane';
  const campaign: CampaignProgress = {};
  if (isRecord(raw.campaign)) {
    for (const [key, value] of Object.entries(raw.campaign)) {
      const medal = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
      campaign[key] = (medal >= 0 && medal <= 3 ? medal : 0) as Medal;
    }
  }
  return { settings, best: isRecord(raw.best) ? raw.best as Save['best'] : {}, campaign };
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
