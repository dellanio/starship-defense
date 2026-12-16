# Arsenal aberto e mapas livres: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fase 1 começa com 10 torres, a fase 2 com 13, a fase 3 com 16 e as fases 4 a 10 com as 20. As dez fases ficam abertas desde um save novo, e cada fase continua cumprindo as metas de equilíbrio.

**Architecture:** A tabela `ARSENAL_BY_PHASE` (src/sim/stage.ts) é a fonte única e todas as fases leem `arsenalFor(n)`. `isOpen` (src/game/campaign.ts) abre toda fase jogável. O reequilíbrio só mexe nos números de vida (o `hp` do stage por dificuldade e o `HP` das ondas), medidos com os bots de tests/campaign-balance.spec.ts.

**Tech Stack:** TypeScript, Three.js, Vite, Playwright.

**Spec:** docs/superpowers/specs/2026-12-08-arsenal-aberto-design.md

**Objetivo (goal):** executar este plano até o fim: arsenal novo, mapas abertos, equilíbrio verde em todas as fases, bateria completa verde, revisão final, commit e tag `open-arsenal`.

## Global Constraints

- O jogo livre (Classic e Catalog) não muda. Nunca editar `tests/lane-regression.spec.ts` nem `tests/fixtures/lane-baseline.json`.
- A chave de save `aegis-line:v1` continua igual e saves antigos carregam.
- Os looks das fases 1 a 3 continuam congelados (`tests/fixtures/looks-legacy.json`).
- Nada de `Math.random` em src/sim.
- Commits só locais, terminando com "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>". Nunca dar push.
- Não editar src/ enquanto uma bateria longa estiver rodando.
- Interface em inglês. Projéteis físicos. Nada de palavras de arma de energia nas falas novas.
- Metas por fase (campaign-balance):
  - idle perde em todas as dificuldades;
  - Cadet casual vence pelo menos 90%;
  - Commander expert vence pelo menos 90%, e o casual entre 30% e 80%;
  - Ace expert vence entre 60% e 95%, e o casual no máximo 20%.

## Review Focus

1. Um save antigo, com só a fase 1 vencida, abre o mapa com as dez fases jogáveis, e as medalhas antigas continuam lá.
2. O jogador abre a fase 7 direto de um save novo: a fase carrega com 20 torres, e ao vencê-la o botão "próxima fase" leva à fase 8.
3. A fase 3 tem cartas? Não, e a Prototype Clearance nunca aparece numa fase sem candidatos.
4. As falas das fases não citam uma torre que a fase não tem.
5. Um dock com 10 torres na fase 1 de celular em retrato não transborda (arsenal-ui já cobre 20).

---

### Task 1: Arsenal por fase

**Files:**
- Modify: `src/sim/stage.ts` (`ARSENAL_BY_PHASE`)
- Modify: `src/game/stages/phase1.ts`, `phase2.ts`, `phase3.ts`, `phase4.ts`, `phase5.ts`, `phase6.ts`, `phase8.ts` (`arsenal: arsenalFor(n)`)
- Test: `tests/arsenal-schedule.spec.ts` (novo), `tests/cards-draw.spec.ts`, `tests/campaign-balance.spec.ts` (o teste 'the stages respect the spec')

**Interfaces:**
- Produces: `arsenalFor(n)` devolve 10, 13, 16 e 20 torres; `prototypeCandidates(1)` = tesla, vulcan e incin; `prototypeCandidates(n ≥ 3)` = [] a partir de 4.

- [ ] Teste `tests/arsenal-schedule.spec.ts`:
  - `PHASES[0].stage.arsenal` tem exatamente as 10 torres do spec, em `CATALOG_ORDER`;
  - as fases 2 e 3 têm 13 e 16 torres;
  - as fases 4 a 10 têm `CATALOG_ORDER` inteiro;
  - cada fase contém a anterior.

  Rodar e ver falhar (a fase 1 tem `['pulse']`).
- [ ] Mudar `adds` para `[[10 torres], ['tesla','vulcan','incin'], ['drone','radar','overclock'], ['plasma','engineer','mines','gunship'], [], [], [], [], [], []]` e trocar todo arsenal literal por `arsenalFor(n)`. Ver passar.
- [ ] Atualizar `cards-draw` 'prototypeCandidates(4)…' para:
  - `prototypeCandidates(1)` = tesla, vulcan e incin;
  - `prototypeCandidates(4)` = [];
  - `prototypeCandidates(10)` = [].

  Atualizar 'the stages respect the spec' para as listas novas.
- [ ] `npx tsc --noEmit -p .` e rodar arsenal-schedule, cards-draw e arsenal-ui no computador. Esperado: verde.
- [ ] Commit `feat: phase 1 opens with ten towers, all twenty from phase 4`.

### Task 2: Todos os mapas abertos

**Files:**
- Modify: `src/game/campaign.ts` (`isOpen`), `src/ui/ui.ts:355` (sem efeito se isOpen for sempre true; conferir), `src/game/Game.ts:621,630`
- Test: `tests/campaign-progress.spec.ts`, `tests/campaign-flow.spec.ts:65`

- [ ] Reescrever o teste 'phase 1 is always open…' como 'every playable phase is open from a fresh save' (`isOpen({}, n)` vale true para n de 1 a 10). Reescrever campaign-flow:65 como 'the journey shows ten phases in four acts, all open': as dez com `data-state="open"`, habilitadas, e um clique na fase 7 abre o briefing da fase 7. Ver falhar.
- [ ] `isOpen(progress, n)` devolve true para toda fase com `n` entre 1 e `PHASES.length`. Manter a assinatura. Ver passar.
- [ ] Teste do Review Focus 1, em campaign-progress: um save com `{'phase-1:commander': 2}` passado por `parseSave` mantém a medalha, e toda fase fica aberta.
- [ ] Rodar campaign-progress, campaign-flow e journey (a parte de telas). Esperado: verde. Commit `feat: every campaign map is open to choose`.

### Task 3: Falas coerentes com o arsenal

**Files:**
- Modify: `src/game/campaign.ts` (story das fases 2-10)
- Test: `tests/campaign-progress.spec.ts`

- [ ] Teste 'a story names only towers its phase can build': para cada fase, todo nome de exibição de torre (`TOWERS[k].name`) que aparece no texto da história está no arsenal da fase. Ver falhar se alguma fala ficar errada. Hoje pode passar (as falas citam só torres que já existem): nesse caso registrar no ledger e seguir.
- [ ] Reescrever as falas de torres:
  - fase 2: Tesla, Vulcan e Incinerator chegam;
  - fase 3: Drone, Radar e Overclock;
  - fase 4: Furnace, Engineer, Minelayer e Gunship ("o arsenal inteiro");
  - fases 5 a 10: a terceira linha passa a falar da situação, não de transporte com torres;
  - a linha "The Gunship flew in last" da fase 10 sai.

  Inglês, 2 a 3 linhas por fase.
- [ ] Rodar campaign-progress e campaign-flow. Commit `feat: briefings follow the new arsenal`.

### Task 4: Reequilíbrio das fases 1 a 9

**Files:**
- Modify: `tests/campaign-balance.spec.ts` (as fases 1 e 3 de Trilha passam a usar `laneKit`; o comentário explica que o bot `MIXED` só usa as cinco torres livres)
- Modify: `src/game/stages/phase1.ts` … `phase9.ts` (só `hp` e `HP`; a fase 10 já tinha as 20 e não muda)
- Test: `tests/campaign-balance.spec.ts`, `tests/balance-rules.spec.ts`, `tests/journey.spec.ts`, `tests/playtest.spec.ts`

- [ ] Rodar campaign-balance como está, com as fases 1-3 em `laneKit`, e registrar no ledger as taxas de cada fase. Esperado: falhas por fase fácil demais.
- [ ] Para cada fase que falha, ajustar os fatores de vida por dificuldade (`hp: { cadet?, commander?, ace? }`, mais o `HP` comum das ondas se preciso) até as quatro metas valerem. Medir com um script descartável (scripts/_tune.ts, que não vai para o commit) chamando `survey` e `playSiege` direto para iterar rápido. Registrar cada valor final no ledger.
- [ ] balance-rules: R1 e R3 devem continuar verdes. R3 divide o `hp.commander` da fase, então a forma das ondas se preserva. Se R3.1 cair por causa do `HP` comum, ajustar via `hp.commander`.
- [ ] journey (o bot vence as dez em ordem no Commander) e playtest (o bot vence a campanha Commander com input real) verdes.
- [ ] Commit `balance: phases 1-9 retuned for the open arsenal`.

### Task 5: Fechamento

- [ ] Bateria completa no computador (em segundo plano, log em `$TEMP/full.log`). Testes que oscilam são reexecutados sozinhos.
- [ ] Nos três projetos: arsenal-ui, campaign-flow, stage-phase3..10 e scenery-budget.
- [ ] Revisão final por um revisor novo, sobre a faixa inteira. Critical e Important são corrigidos com teste primeiro.
- [ ] artifacts/game-progress.md (seção nova) e docs/arsenal-ledger.md.
- [ ] Commit, tag `open-arsenal` e apagar o workspace.
