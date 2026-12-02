# Cerco, etapa 2 (enxame grande) — plano de implementação

> Execução direta nesta sessão, sem git. Antes de começar, copiar `src/`, `tests/` e `scripts/` para o scratchpad.

**Objetivo:** até 200 insetos vivos no Cerco, dentro do orçamento, com a batalha legível. Trilha inalterada.

**Projeto:** `docs/superpowers/specs/2026-11-30-modo-cerco-design.md`

## Restrições globais
- Meta nesta máquina com 200 vivos: quadro mediano ≤ 20 ms (computador e celular simulado); ≤ 600 mil triângulos no
  computador e ≤ 300 mil no celular. Se não couber: baixar o limite até o piso de 150; abaixo disso cede o visual no
  celular.
- Ondas de cerca de 30 a 300 insetos; excedente espera na toca; regra igual em todos os aparelhos.
- Nível leve feito no Blender a partir dos modelos atuais, patas em movimento; nenhum crédito do Meshy.
- `tests/lane-regression.spec.ts` continua passando.

## Foco de revisão
1. Câmera livre ou zoom no meio de 200 insetos → o detalhe alto é limitado; o orçamento não estoura.
2. Todos os insetos de um só tipo → nenhum some por falta de capacidade de desenho.
3. Muitas mortes por segundo → um aviso somado de créditos; saldo sempre inteiro.
4. 200 vivos e Rainha soltando filhotes → nunca passa do limite.
5. Onda gigante contra um portão → nenhum inseto preso ou dentro de estrutura.

## Tarefa 1: nível leve dos insetos
`tools/blender/meshy_bug.py` (chave `swarm` por inseto: hatchling 220, scout 340, warrior 480, tanker 640, flyer 400;
a Rainha usa o nível distante), `src/render/bugModels.ts` (`BugModel.swarm?`, `pickDetail(distance, quality, crowd)`
→ `'near' | 'far' | 'swarm'`). Teste em `tests/bugs.spec.ts`: cada nível leve ≤ 1,15 x a meta e com os mesmos membros.

## Tarefa 2: desenho do enxame
`src/render/units.ts`: capacidade 224 por tipo, terceiro nível sem sombra própria, no máximo 12 (alto) ou 6 (baixo)
insetos detalhados no Cerco, barras só em Bulwark, Flyer e Queen no Cerco, demais estoques com 256.
Teste `tests/siege-swarm.spec.ts`: 200 insetos de um tipo são todos desenhados; limite de detalhados respeitado.

## Tarefa 3: ondas e leitura
`src/sim/siege/config.ts`: `MAX_ALIVE = 200`, `SWELL` por onda levando os totais a 30…300, vida e recompensa por
inseto reduzidas na mesma proporção (crédito inteiro, resto acumulado), dano em estruturas recalibrado com
`scripts/siege-bot.ts`. `src/game/Game.ts`: avisos de crédito somados a cada 0,7 s no Cerco.
Testes: total por onda dentro de ±10% da curva; nunca mais de 200; crédito sempre inteiro; nada perde e só muralha
perde; defesa vence Cadet.

## Tarefa 4: medição
Estado de teste `siege-swarm` (200 vivos). `tests/siege-swarm.spec.ts` no navegador: 200 vivos, triângulos e chamadas
dentro do orçamento nas três telas; registrar quadro mediano e p95. Tempo de um passo da simulação medido no Node.
Depois: bateria completa com `RELEASE_URL`, capturas, registro e servidor no ar.
