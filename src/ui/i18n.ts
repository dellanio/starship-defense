import { PT } from './pt.ts';

/**
 * The interface in Portuguese. English is the source: every text the game writes stays English in the code, and in Portuguese this watches the page
 * and swaps what appears, so no caller has to know about languages. Phrases are looked up with their numbers taken out ("Wave 3" is "Wave #"), whole
 * first and then piece by piece round the " · " the interface joins with. A phrase the dictionary lacks stays in English (tests/i18n.spec.ts lists them).
 */
export type Language = 'en' | 'pt';

const NUMBER = /\d+(?:[.,]\d+)*/g;

/** The Portuguese of one phrase, or null when there is none. */
function phrase(text: string): string | null {
  const exact = PT[text];
  if (exact !== undefined) return exact;
  const numbers = text.match(NUMBER);
  if (!numbers) return null;
  const pattern = PT[text.replace(NUMBER, '#')];
  if (pattern === undefined) return null;
  let i = 0;
  return pattern.replace(/#/g, () => numbers[i++] ?? '');
}

/** Phrases built round a name ("Alpha Scout inbound", "Sentinel needs 60 credits"): the name is translated by itself. */
const FRAMES: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^(.+) inbound$/, (m) => `${name(m[1])} a caminho`],
  [/^(.+) wave$/, (m) => `Onda: ${name(m[1])}`],
  [/^(.+) needs (\d+) credits$/, (m) => `${name(m[1])} custa ${m[2]} créditos`],
  [/^From the (.+)$/, (m) => `Vindo de ${m[1].split(', ').map(name).join(', ')}`],
  [/^Next: (.+)$/, (m) => `A seguir: ${name(m[1])}`],
  [/^Way in: (.+)$/, (m) => `Caminho: ${m[1].split(', ').map(name).join(', ')}`],
  [/^Difficulty: (.+)$/, (m) => `Dificuldade: ${name(m[1])}`],
  [/^Field-test the (.+) this phase only\.$/, (m) => `Teste de campo: ${m[1]}, só nesta fase.`],
  [/^(.+) online$/, (m) => `${name(m[1])} ativo`],
  [/^Act ([IV]+)$/, (m) => `Ato ${m[1]}`],
  [/^(.+): (.+)$/, (m) => { const a = phrase(m[1]), b = phrase(m[2]); return a === null && b === null ? m[0] : `${a ?? m[1]}: ${b ?? m[2]}`; }],
];
const name = (text: string): string => phrase(text) ?? text;

export function toPortuguese(text: string): string {
  const core = text.trim();
  if (!core || !/[A-Za-z]/.test(core)) return text;
  const whole = phrase(core);
  let out = whole;
  if (out === null && core.includes(' · ')) out = core.split(' · ').map((part) => toPortuguese(part)).join(' · ');
  if (out === null) for (const [frame, make] of FRAMES) { const m = frame.exec(core); if (m) { out = make(m); break; } }
  return out === null || out === core ? text : text.replace(core, () => out);
}

const ATTRIBUTES = ['aria-label', 'title'] as const;

/** Translates what stands under the root and whatever is written there from now on. Returns the way to stop. */
export function speakPortuguese(root: HTMLElement): () => void {
  document.documentElement.lang = 'pt-BR';
  /** What this wrote last in each node, so its own writing is not read as new text. */
  const written = new WeakMap<Node, string>();
  const text = (node: Text) => {
    if (written.get(node) === node.data) return;
    const next = toPortuguese(node.data);
    written.set(node, next);
    if (next !== node.data) node.data = next;
  };
  const labels = (el: Element) => {
    for (const a of ATTRIBUTES) {
      const now = el.getAttribute(a);
      if (!now) continue;
      const next = toPortuguese(now);
      if (next !== now) el.setAttribute(a, next);
    }
  };
  const walk = (node: Node) => {
    if (node instanceof Text) { text(node); return; }
    if (!(node instanceof Element) || node instanceof SVGElement) return;
    labels(node);
    for (const child of node.childNodes) walk(child);
  };
  walk(root);
  const observer = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type === 'characterData') text(c.target as Text);
      else if (c.type === 'attributes') labels(c.target as Element);
      else c.addedNodes.forEach(walk);
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRIBUTES] });
  return () => observer.disconnect();
}
