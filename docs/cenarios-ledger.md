# Ledger — plano docs/superpowers/plans/2026-12-08-cenarios-4-10.md
Spec: docs/superpowers/specs/2026-12-08-cenarios-4-10-design.md. Pesquisa: reports/Cenários alienígenas fases 6 a 10.md.

Setup: Ruling: trabalho na main com commits locais, como todos os programas anteriores (C1-C4, Air) sob a regra do usuário "commits locais, nunca push" — se estiver errado, os commits são locais e podem ir para um ramo.

## Folga por fase (Task 0, medido em 2026-12-08 com a onda cheia, tests/scenery-budget.spec.ts)
Medido hoje (cenário antigo ainda montado). Celular = o pior entre mobile-chrome e landscape-chrome.

| Fase | Computador tri / chamadas / texturas | Celular tri / chamadas / texturas | Folga no celular (tri / chamadas / texturas) |
| --- | --- | --- | --- |
| 4 mine (cerco) | 278.064 / 138 / 44 | 202.604 / 124 / 36 | 97 mil / 36 / 4 |
| 5 grove (Trilha) | 133.779 / 48 / 40 | 77.663 / 43 / 32 | 222 mil / 117 / 8 |
| 6 marsh (cerco) | 279.222 / 142 / 47 | 205.652 / 131 / 39 | 94 mil / 29 / 1 |
| 7 plateau (Trilha) | 210.759 / 55 / 40 | 115.267 / 49 / 32 | 185 mil / 111 / 8 |
| 8 city (cerco) | 284.618 / 145 / 47 | 207.668 / 133 / 39 | 92 mil / 27 / 1 |
| 9 ash (Trilha) | 191.927 / 48 / 40 | 93.891 / 43 / 32 | 206 mil / 117 / 8 |
| 10 nest (cerco) | 284.658 / 145 / 47 | 207.668 / 133 / 39 | 92 mil / 27 / 1 |

Task 0: Ruling: nas fases de cerco 6, 8 e 10 o celular tem 1 textura livre. O marco no tier baixo usa só o mapa de cor (1 textura) e todo o resto do cenário é cor de vértice ou procedural, sem textura nova. Na fase 6, a colônia de tubos, se virar modelo Meshy, é assada no mesmo atlas da estação (landmarks.py aceita duas fontes num atlas só); senão é feita em código. O cenário novo de cerco gasta no máximo 25 chamadas a mais no celular. O custo, se estiver errado, é um teste de orçamento vermelho na fase, corrigido cortando instâncias.
Task 0: complete (tests: tests/scenery-budget.spec.ts nos três projetos → 21 passed)
Task 1: Ruling: `LOOKS` precisa de uma entrada por `LookId`, então os sete looks novos nascem como cópias do look que a fase usava (com o id próprio) e as fases continuam apontando para o look antigo; cada tarefa de fase troca a cópia pelo look real e só então aponta a fase para ele — custo se errado: nenhum, as cópias não são usadas por nenhuma fase.
Task 1: Ruling: `BiomeHandle.update` recebe também a câmera (para o volume de clima seguir a câmera); `Environment.update` ganhou `enemies` e `camera` opcionais, passados pela View — os campos livres não mudam.
Task 1: complete (kit: scenery/scatter.ts, wind.ts, weather.ts, flow.ts, biomes/index.ts; tests: scenery-kit RED→GREEN, look (legacy looks fixed), look-salt, stage-phase3, lane-regression, visual → 24 passed desktop; tsc clean)
