# Cerco, etapa 1 (núcleo jogável) — plano de implementação

> **Para quem executar:** execução direta nesta sessão (sem repositório git: não há passos de commit; antes da tarefa 1,
> copiar `src/` e `tests/` para o scratchpad como ponto de retorno).

**Objetivo:** jogar o modo Siege do começo ao fim, com visual simples, mantendo o modo Lane idêntico.

**Arquitetura:** o combate (torres, projéteis, dano, ataque de artilharia) passa para uma classe base `CombatSim`;
`Sim` (trilha) e `SiegeSim` (cerco) herdam dela. A tela troca cenário, câmera e estruturas conforme `sim.mode`.

**Stack:** TypeScript, Three.js 0.184, Vite, Playwright; Blender 5.2 sem interface para o modelo da base.

**Projeto:** `docs/superpowers/specs/2026-11-30-modo-cerco-design.md`

## Restrições globais
- Identidade própria, só projéteis físicos, interface verde-oliva (`docs/art-direction.md`).
- Simulação determinística em `src/sim`, sem Three.js.
- Campo 25 x 19; base 3 x 3 no centro; tocas no meio de cada borda; faixa de 2 casas livre em volta de cada toca.
- Muro inicial 11 x 11, portão de 3 casas por lado (mais fraco), posto em cada canto; vender peça inicial devolve 0.
- 10 ondas, Rainha na 5 e na 10; primeira onda espera; intervalo de 30 s; sem ondas sobrepostas.
- Reparo só fora de combate; venda 70% do investido x vida restante; entulho ocupa a casa até o intervalo; não se
  constrói a menos de 1,5 casa de um inseto.
- Funil curto: atravessar uma muralha inteira custa 8 casas de desvio.
- Limite de vivos nesta etapa: 90 (sobe para 200 na etapa 2, junto com os modelos leves).
- Modo Lane: nenhuma expectativa de teste existente muda.

## Foco de revisão
1. Fechar a base inteira (sem abertura) → o enxame rompe a peça mais barata; nunca fica parado.
2. Construir ou vender muralha com insetos no meio do caminho → eles recalculam a rota, sem atravessar estruturas.
3. Arrastar uma fileira sem créditos para toda ela → constrói o que der, na ordem, sem saldo negativo.
4. Voltar ao menu ou trocar de modo no meio da partida → cenário, câmera e interface do outro modo não sobram na tela.
5. Torre destruída enquanto selecionada ou com projétil no ar → painel fecha, dano do projétil continua válido.

## Tarefa 1: separar o combate
**Arquivos:** criar `src/sim/combat.ts`; modificar `src/sim/sim.ts`; teste `tests/lane-regression.spec.ts`.

**Produz:** `abstract class CombatSim` com `mode: 'lane' | 'siege'`, `credits, lives, maxLives, wave, nextWaveIn,
strikeCooldown, time, kills, leaked, score, enemies, towers, projectiles, strikes, events`, `stats`, `towerAt`,
`upgradeCost`, `upgrade`, `sellValue`, `strike`, `spawn`; abstratos `totalWaves`, `breakLength`, `canCallWave`,
`earlyBonus`, `callWave()`, `canBuild(col,row)`, `place(kind,col,row)`, `sell(id)`, `step(dt)`,
`preview(waveIndex): { kind, count, side? }[]`, e protegidos `progress(e): number`, `predict(e, seconds, out)`,
`locate(e)`, `brood(e)`, `hpFor(kind, hpScale): number`. `Enemy` ganha `attacking: boolean`. `sim.ts` reexporta os tipos.

- [ ] Antes de mexer: gravar o resultado de `play()` de `scripts/bots.ts` (3 níveis x 5 perfis x sementes 1..3) em
  `tests/fixtures/lane-baseline.json`.
- [ ] Teste: `expect(todasAsPartidas).toEqual(baseline)`.
- [ ] Mover o código; rodar `lane-regression`, `sim`, `ballistics`, `shields`, `difficulty`: tudo passa.

## Tarefa 2: mapa, configuração e navegação do Cerco
**Arquivos:** criar `src/sim/siege/{map.ts,config.ts,nav.ts}`; teste `tests/siege-nav.spec.ts`.

**Produz:** `map.ts`: `COLS=25, ROWS=19, tileX, tileZ, BASE_TILES, BURROWS: Record<Side,{col,row}>, ROCKS, AMPS,
START: { col,row,kind:'wall'|'gate'|'post' }[]`, `buildable(col,row): boolean` (fora da base, rochas e faixas das tocas).
`config.ts`: `WALL={cost:10,hp:220}`, `START_HP={wall:120,gate:80,post:160}`, `TOWER_HP=[180,260,360]`,
`FUNNEL=8`, `SIEGE_BREAK=30`, `MAX_ALIVE=90`, `SIEGE_DIFFICULTY`, `SIEGE_ENEMIES` (dano por segundo em estrutura e na
base), `SIEGE_WAVES: { kind,count,gap,delay,side,hpScale }[][]`.
`nav.ts`: `passCost(hp: number): number` = `max(2, 1 + FUNNEL * hp / WALL.hp)`;
`flowField(cost: Float32Array, solid: Uint8Array, goals: number[]): { dist: Float32Array; next: Int32Array }`
(8 vizinhos, sem cortar canto entre casas sólidas; `Infinity` = intransponível).

- [ ] Testes: campo aberto → cada passo reduz `dist` até a base; muralha com vão a 3 casas → rota usa o vão; vão a 15
  casas → rota atravessa a muralha; base cercada por completo → toda toca tem rota finita; diagonal entre duas muralhas
  encostadas nunca é usada; `START` tem 40 peças, 12 de portão e 4 postos; base centrada na casa (12,9).

## Tarefa 3: construção, venda, reparo e entulho
**Arquivos:** criar `src/sim/siege/siege.ts`; teste `tests/siege-build.spec.ts`.

**Produz:** `Structure { id, kind:'wall'|'gate'|'post'|'tower', col,row, hp,maxHp, invested, tower:number|null, starting }`;
`class SiegeSim extends CombatSim` com `structures`, `rubble: {col,row}[]`, `structureAt`, `canBuild`, `place`,
`placeWall(col,row): boolean`, `static row(from,to): {col,row}[]` (reta no eixo dominante), `placeRow(tiles): number`,
`sell(towerId)`, `sellStructure(id)`, `structureValue(s)`, `canRepair`, `repairCost(s)`, `repair(id)`,
`repairAllCost()`, `repairAll()`, `damageStructure(s, amount)`.
`canBuild` é verdadeiro em casa livre ou com peça inicial, sem entulho e sem inseto a menos de 1,5 casa.
Reparo: `ceil(0.6 * investido_de_referência * dano / maxHp)`; peça inicial usa o preço da muralha.
Eventos novos em `SimEvent`: `{type:'wall',op:'place'|'sell'|'repair'|'down',x,z}`.

- [ ] Testes: muralha custa 10; sobre peça inicial substitui; vender peça inicial devolve 0; muralha nova com meia vida
  devolve 3; reparo recusado em combate; `repairAll` sem saldo repara o que der e não fica negativo; destruída vira
  entulho, `canBuild` falso até o intervalo; torre destruída some de `towers`; `placeRow` de 10 casas com 35 créditos
  constrói 3.

## Tarefa 4: ondas, movimento e ataques
**Arquivos:** completar `siege.ts`; criar `scripts/siege-bot.ts`; teste `tests/siege-battle.spec.ts`.

**Consome:** `flowField`, `SIEGE_WAVES`. **Produz:** `step`, `callWave`, `preview`, `progress` (menor distância à base),
`predict` (pela velocidade), `brood`; `playSiege(difficulty, plan:'idle'|'walls'|'defence', seed)`.

- Insetos de chão seguem `next`; casa ocupada à frente → atacam até cair. Rota recalculada quando estruturas mudam.
- Flyer voa reto até a base. Bulwark morde torre encostada; Queen fere todas as estruturas a até 1,6 casa.
- Dano na base acumula e vira um evento `leak` por segundo. Afastamento leve entre insetos, sem sair para casa sólida.
- [ ] Testes: primeira onda não começa sozinha; após limpar, 30 s depois a próxima começa; chamar no meio do combate
  devolve falso; insetos nascem na toca indicada por `preview`; nunca ocupam casa sólida (verificado a cada passo de uma
  onda inteira); base totalmente fechada → alguma estrutura cai; Flyer ignora muralha; nunca mais de 90 vivos; mesma
  semente → mesmo estado; `idle` perde; `walls` perde; `defence` vence Cadet.

## Tarefa 5: o campo na tela
**Arquivos:** criar `src/render/{board.ts,siegeEnvironment.ts,structures.ts,baseModel.ts}`,
`tools/blender/meshy_base.py`, `src/assets/base/`; modificar `view.ts, camera.ts, orbit.ts, terrain.ts, environment.ts,
units.ts, vfx.ts, main.ts, docs/art-direction.md`; testes em `tests/siege-render.spec.ts`.

**Produz:** `Board { cols, rows, flatX, flatZ }` (`LANE_BOARD`, `SIEGE_BOARD`); `groundHeight(x,z,board=LANE_BOARD)`;
`TacticalCamera.setBoard(board)`; `View.setMode(mode)`; `Structures.update(sim: SiegeSim, time)`; base com no máximo
14.000 triângulos e texturas de 1024.

- [ ] Testes: terreno plano em todas as casas do Cerco; modelo da base dentro do limite e dentro de 3 x 3 casas;
  segmentos de muralha ligam nos vizinhos (contagem de braços por configuração); capacidade de instâncias ≥ 475.
- [ ] Capturas de tela do Cerco no computador e no celular, conferidas a olho.

## Tarefa 6: controles e interface
**Arquivos:** modificar `Game.ts, input.ts, ui.ts, icons.ts, styles.css, storage.ts, scenarios.ts, audio.ts`; teste
`tests/siege-ui.spec.ts`.

**Produz:** `Settings.mode: 'lane'|'siege'`; `BuildKind = TowerKind | 'wall'`; intenções `paintStart/paintMove/paintEnd`
no `Input` enquanto a muralha está selecionada (botão direito arrastado move a câmera; clique direito cancela);
sexto cartão e tecla 6; tecla E repara (selecionada, ou tudo); painel de onda com lados `N E S W`; marcadores nas tocas
ativas; inspetor de estrutura; estados de teste `siege-start` e `siege-battle`.

- [ ] Testes com entrada real: escolher Siege no menu; arrastar cria fileira e desconta créditos; no toque, prévia +
  Deploy; clicar muralha danificada e reparar; vender; chamar onda; voltar ao menu e jogar Lane sem sobras (6º cartão
  oculto, campo da trilha); botões dentro da tela e sem sobreposição nas três telas.

## Tarefa 7: verificação e entrega
- [ ] `npm run build`; bateria completa com `RELEASE_URL`; partida de Cerco automática com mouse e teclado.
- [ ] Revisão independente do código novo contra o projeto e o foco de revisão; corrigir o que for real.
- [ ] Atualizar `README.md`, `artifacts/game-progress.md`, memória; subir o servidor para a parada de avaliação.
