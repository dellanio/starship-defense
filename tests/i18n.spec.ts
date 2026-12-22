import { expect, test } from '@playwright/test';
import { ACTS, ACT_ENDINGS, PHASES, challengesOf } from '../src/game/campaign.ts';
import { CARDS } from '../src/sim/cards.ts';
import { ENEMIES, TOWERS } from '../src/sim/config.ts';
import { SKILL_LIST } from '../src/sim/skills.ts';
import { toPortuguese } from '../src/ui/i18n.ts';

/** Words that are the same in both languages, or names painted on the towers. */
const SAME = new Set(['Base', 'Aura', 'Combo', 'Auto', 'Mini', 'Minis', 'Arsenal']);
const missing = (texts: string[]) => texts.filter((t) => /[A-Za-z]{3}/.test(t) && !SAME.has(t) && toPortuguese(t) === t);

test('every text of the campaign, the cards, the skills and the bugs has its Portuguese', () => {
  const champions = PHASES.flatMap((p) => [p.stage, ...p.sectors.map((s) => s.stage)]).flatMap((s) => (s.waves as { elite?: { name: string } }[][]).flat()).flatMap((g) => (g.elite ? [g.elite.name] : []));
  expect(missing([
    ...ACTS.map((a) => a.name), ...Object.values(ACT_ENDINGS).flatMap((e) => [e!.title, ...e!.text]),
    ...PHASES.flatMap((p) => [p.name, ...p.story, ...p.sectors.flatMap((s) => [s.name, s.line]), ...challengesOf(p).flatMap((c) => [c.name, c.text])]),
    ...Object.values(CARDS).flatMap((c) => [c.name, c.text]), ...SKILL_LIST.flatMap((s) => [s.name, s.text]),
    ...Object.values(ENEMIES).flatMap((e) => [e.name, e.trait]), ...Object.values(TOWERS).map((t) => t.role), ...new Set(champions),
  ])).toEqual([]);
});

test('numbers travel into the Portuguese, pieces are translated apart, and names stay whole', () => {
  expect(toPortuguese('Wave 12')).toBe('Onda 12');
  expect(toPortuguese('+35 credits')).toBe('+35 créditos');
  expect(toPortuguese('Light division, 5 towers')).toBe('Divisão leve, 5 torres');
  expect(toPortuguese('Alpha Scout inbound')).toBe('Batedor Alfa a caminho');
  expect(toPortuguese('12s · +20')).toBe('12s · +20');
  expect(toPortuguese('Sentinel')).toBe('Sentinel');
});

test('the interface speaks Portuguese on every screen when asked to, and English otherwise', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('aegis-line:v1')) localStorage.setItem('aegis-line:v1', JSON.stringify({ settings: { language: 'pt' } })); });
  await page.goto('/?quality=low');
  await page.waitForFunction(() => !!window.__THREE_GAME_TEST_HOOKS__);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  // Everything written in the page, on any screen, less the names that stay.
  const texts = await page.evaluate(() => {
    document.querySelector<HTMLElement>('[data-screen="menu"] [data-act="campaign"]')!.click();
    document.querySelector<HTMLElement>('[data-screen="journey"] [data-act="skills"]')!.click();
    return new Promise<string[]>((done) => requestAnimationFrame(() => {
      const out: string[] = [], walk = document.createTreeWalker(document.querySelector('#ui')!, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { const t = walk.currentNode.textContent!.trim(); if (/[A-Za-z]{3}/.test(t)) out.push(t); }
      done([...new Set(out)]);
    }));
  });
  const towers = new Set(Object.values(TOWERS).map((t) => t.name));
  const english = /\b(the|and|with|wave|towers?|credits?|build|settings|sound|camera|swarm|bugs?|next|back|your|of|to|is|are)\b/i;
  expect(texts.filter((t) => !towers.has(t) && t !== 'Starship Defense' && t !== 'Starship' && t !== 'Defense' && t !== 'English' && english.test(t))).toEqual([]);
});
