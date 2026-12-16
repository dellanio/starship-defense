# Fases com desafio, etapa 1: fundação de terreno + Echo Canyon

**Goal:** posição marcada, terreno alto e parede de visada no simulador de trilha, no desenho e na interface; fase 3 refeita com essas regras.

**Spec:** `docs/superpowers/specs/2026-12-11-fases-desafio-design.md`

**Execução:** inline, TDD, sem parar entre tarefas. Ao fim, mostrar ao usuário antes da etapa 2.

## Global constraints

- Partida livre (Classic e Catalog) não muda: nenhuma regra de terreno vale sem `LaneStage.terrain`.
- Nunca editar `tests/lane-regression.spec.ts` nem `tests/fixtures/lane-baseline.json`.
- Sem `Math.random` em `src/sim`. Chave de save `aegis-line:v1` igual.
- Interface em inglês, verde-oliva; sem neon.
- Fases 5, 7 e 9 não mudam nesta etapa.

## Decisões (rulings)

- **Ruling: terreno alto vê por cima das paredes.** A spec dizia "patamares onde só tiro em arco rende"; trocado porque "alto enxerga
  tudo" se lê no cenário sem explicação e cria a disputa pelas poucas lajes altas. Custo se errado: lajes altas fortes demais; corrige-se
  com menos lajes ou menos alcance.
- **Ruling: a visada só decide quem a torre pode mirar.** Estilhaço, corrente, ricochete, explosão e campo do Cryo atravessam paredes.
  Custo se errado: Tesla e Cryo rendem mais do que o cenário sugere.
- **Ruling: ignoram parede** Artillery (`nova`), Mortar, Polymer, Drone, Gunship, Minelayer, e as auras (Radar, Overclock, Extractor).
- **Ruling: a parede é a casa `blocked` da fase** (no cânion já é desenhada como pilha de rocha alta). Nenhum tipo novo de parede.

## Dados

```ts
// src/sim/stage.ts
export interface LaneTerrain {
  /** The only tiles that take a tower (amps and high ground count too). */
  pads: [number, number][];
  /** Pads on high ground: +20% range and sight over walls. */
  high: [number, number][];
  /** Blocked tiles stop direct fire. */
  sight: boolean;
}
LaneStage.terrain?: LaneTerrain
// src/sim/dynamics.ts
export const TERRAIN = { highRange: 0.2 } as const;
export const ARCING: readonly TowerKind[] = ['nova', 'mortar', 'polymer', 'drone', 'gunship', 'mines'];
```

`TileType` ganha `'ground'` (chão natural: não constrói, não bloqueia) e `'high'`.

## Tarefas

### 1. Mapa: posições marcadas, alto, visada (`src/sim/laneMap.ts`, `tests/terrain.spec.ts`)
- `tileType`: com `terrain`, casa fora de `pads`/`high`/`amps`/caminho/`blocked` é `'ground'`; `high` devolve `'high'`.
- `sees(col, row, x, z): boolean`: falso se o segmento do centro da casa até (x, z) cruza uma casa `blocked`; sempre verdadeiro sem
  `terrain.sight` ou a partir de casa `high`. Resultado guardado por casa de origem em grade de meia casa.
- Testes: tipos de casa; visada cortada por parede; livre sem parede; alto vê por cima; mapa livre sempre vê.

### 2. Simulador (`src/sim/sim.ts`, `src/sim/combat.ts`)
- `canBuild` aceita `pad`, `amp`, `high`. `Tower.high` marcado em `place`. `stats` multiplica o alcance por `1 + TERRAIN.highRange`.
- `CombatSim.sight(t, e)` (base: true); `Sim` sobrepõe com o mapa e `ARCING`. `pickTarget` e `canTarget` consultam.
- Testes: não constrói em `ground`; torre alta tem +20% de alcance; Sentinel atrás da parede não atira e Artillery atira; Sentinel
  em laje alta atira; fase sem `terrain` igual a hoje.

### 3. Echo Canyon (`src/game/stages/phase3.ts`)
- Mapa novo: 22 lajes, 3 altas, paredes dentro das dobras. Teste: contagens; toda laje vê algum trecho da estrada; nenhuma laje
  direta vê mais de 60% da estrada.

### 4. Desenho e interface (`src/render/environment.ts`, `src/render/view.ts`, `src/ui/ui.ts`, `src/game/Game.ts`)
- Lajes só onde `pad`; plataforma elevada nas `high` (torre sobe junto); anel de alcance mostra só o que a torre vê.
- Dica antes da primeira onda e linha no inspetor ("High ground: +20% range, sees over walls" / "Walls block direct fire").
- Teste de UI nos três projetos: lajes clicáveis constroem, chão natural recusa, sem erros de página.

### 5. Bots e balanceamento (`scripts/bots.ts`, `tests/campaign-balance.spec.ts`)
- `ranked` conta só o trecho que a laje vê para a torre em questão, com o alcance de terreno alto.
- Bot novo `scatter`: compra como o experiente, escolhe laje ao acaso. Teste: experiente menos `scatter` ≥ 40 pontos no Commander.
- Fase 3 com os alvos novos: Commander experiente 65-85%, casual 10-40%; Ace experiente 30-60%, casual ≤5%; Cadet casual ≥80%.

### 6. Suíte completa e navegador.

## Review focus

- Bug com deslocamento lateral junto à parede: a visada usa a célula de meia casa onde ele está.
- Torre vendida e reconstruída em laje alta mantém o bônus; melhoria não o perde.
- Engineer: os minis ficam em `ground`; a visada deles é medida do Engineer (aceito nesta etapa).
- Ram parado atrás de parede: o Strike e as torres em arco ainda o alcançam.
- Celular: laje distinguível do chão do cânion.
