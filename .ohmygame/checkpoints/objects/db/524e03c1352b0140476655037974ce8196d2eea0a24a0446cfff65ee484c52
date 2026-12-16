import { ICONS } from './icons.ts';

/** The tower pictures cut from the reference art (tools/make_tower_icons.py), keyed by tower kind (the file name). */
const files = import.meta.glob<string>('../assets/icons/towers/*.webp', { eager: true, query: '?url', import: 'default' });
const PICTURES = new Map<string, string>(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]));

/** What a tower card or the inspector header shows: the tower's picture, or its line drawing while a kind has none. Sized by CSS (`.card i img`, `.who i img`). */
export function towerIcon(kind: string): string {
  const url = PICTURES.get(kind);
  if (url) return `<img src="${url}" alt="" width="160" height="160" draggable="false" decoding="async">`;
  return (ICONS as Record<string, string>)[kind] ?? ICONS.pulse;
}
