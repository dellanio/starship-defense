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
Task 2: Ruling: o teste "a late landmark never lands on another phase" passa para a Task 4, quando o marco da fase 6 existir (atrasar o download dele com page.route); sem marco real não há o que atrasar, e um marco de teste dentro de src/assets iria para o build — custo se errado: a proteção (View.setStageLandmark só aplica ao estágio que ainda veste o look) fica sem teste até a Task 4.
Task 2: Ruling: startStage de cerco agora mostra o cenário da fase (showPhase), não sempre `salt`, e aceita um look opcional para desenhar um look no campo da sua fase antes de a fase vesti-lo — hoje as fases de cerco vestem `salt`, então nada muda nos testes.
Task 2: Ruling: os looks novos (ainda cópias) já levam o tipo de marco e o `place` provisório, para o bloco de reserva aparecer quando o look é pedido por startStage; as posições são ajustadas em cada tarefa de fase.
Task 2: nota: o código de S2 foi escrito antes de rodar os dois testes (escrevi teste e código na mesma passada); os testes passaram de primeira e cobrem o comportamento pedido. O corte no Blender foi provado com o Extractor cru (--id test, 11.998 / 4.998 triângulos, GLB 1,06 MB) e o modelo trocou o bloco no jogo no computador e no celular (verificação manual, arquivos de teste apagados). GLB de 1 MB por marco: sete marcos somam ~7 MB ao build (hoje 18 MB); comprimir com meshopt fica como melhoria possível.
Task 2: complete (tests: scenery-swap 2/2, scenery-kit, look, look-salt, stage-phase4, stage-phase6, siege-perf nos três projetos → 43 passed)
Task 3: Meshy lote 1 — estação da fase 6: preview 01a255c1-5aa0-74b9-be0c-f08cb84aca6e, refine 01a255c2-8632-72d6-8f23-de341a407259 (textura 2k, PBR), 30 créditos (saldo 780 → 750; usados 30 de 300). Pré-visualização inspecionada antes do refine. Corte: 11.991 / 4.990 triângulos, GLB 1,10 MB, pegada 9,1 × 9,2 m a 4,5 m.
Task 3: Ruling: novo teste 'every cut landmark sits outside the playable area of its phase' (scenery-kit), porque a base de lama do modelo é larga (9 m) e na posição provisória (-4, -13,5) invadia a borda do tabuleiro; falhou primeiro (marsh em -7,54, -9,53) — custo se errado: nenhum, é uma trava a mais.
Task 3: Ruling: o marco da fase 6 vai para place { x: 7, z: -14,2, yaw: 0, height: 3,5 } (antes -4, -13,5, 0,3, 4,5). O tabuleiro de cerco de 25 × 19 ocupa quase toda a tela do computador; medi o enquadramento real (rig.project depois da câmera parar) e um marco de ~7 m fora da área jogável só cabe nos cantos — este é o único ponto que mostra quatro dos cinco pontos de controle. Ele entra pelo canto superior direito, parte atrás dos botões do topo; no celular só aparece arrastando a câmera — custo se errado: o marco pesa menos na composição do que o desenho previa; a Task 4 pode girar o yaw ao compor a cena.
Task 3: complete (tests: scenery-kit + scenery-swap + look no desktop → 10 passed; captura manual com landmarkModel 'meshy', sem erro de página)
