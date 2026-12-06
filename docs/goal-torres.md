# /goal: as 20 torres, balanceadas, no jogo e na campanha

Cole o bloco abaixo depois de `/goal ` (ou use-o como prompt de uma sessão nova). Ele é autossuficiente: quem o recebe lê o plano e o ledger e
continua de onde parou, mesmo depois de uma compactação de contexto.

```
Objetivo: terminar o programa das 20 torres do Starship Defense (pasta D:\projetos-pessoal\game-starship-defense), executando o plano
docs/superpowers/plans/2026-12-06-torres-catalogo.md até o fim, tarefa por tarefa, sem parar para perguntar.

Leia primeiro, nesta ordem: docs/torres-ledger.md (o que já está feito: linhas "Task <id>: complete" são definitivas; confie nele e no git log,
não na memória), o plano, o spec docs/superpowers/specs/2026-12-06-torres-design.md (rulings) e as notas do consultor
docs/superpowers/specs/2026-12-06-torres-advisor-notes.md (tabelas C, cronograma D, dente de serra E). Em conflito, o spec vence as notas.

Como trabalhar (superpowers:executing-plans + superpowers:test-driven-development, execução inline):
- Retome na primeira tarefa sem "complete" no ledger. Para cada tarefa: teste que falha primeiro (veja falhar pelo motivo certo), código mínimo,
  rode os testes da tarefa + lane-regression + difficulty + o que a tarefa toca, `npm run build`, escreva a linha no ledger e faça commit
  (mensagem "Tower <n>: ..." / "Task <id>: ..."). Uma linha de ledger por tarefa, no mesmo comando do commit.
- Decida conflitos e ambiguidades você mesmo e registre "Task <id>: Ruling: <decisão> - <porquê> - <custo se errada>". Ajustes de número depois de uma
  pesquisa com bots são "Tune: <torre/parâmetro>, antigo -> novo, resultado da pesquisa". Ajuste o número, nunca a asserção.
- Cada torre segue o "tower protocol" do plano: registro no catálogo, testes, mecânica em src/sim/mech/, bots, regras R1/R2/R3, modelo (Blender a partir
  de art/towers/models/glb), som (art/audio/towers), carta no HUD, gate. A suíte completa (25 a 40 min) roda em segundo plano nos gates dos kits e
  nunca com edição de src/ ao mesmo tempo.
- Marcos: M0 fundação (A1-A10), M1 kit 1 (fases 4-5), M2 kit 2 (fases 6-8), M3 kit 3 (fases 9-10), M4 transversal (Catálogo no jogo livre,
  pesquisas, auditoria, revisão final com revisor independente no modelo mais capaz). Ao fim de cada marco: suíte completa verde, capturas,
  artifacts/game-progress.md, tag git kit-N.

Restrições que nunca cedem: jogo livre idêntico por padrão (lane-regression, difficulty, siege-difficulty verdes depois de TODA tarefa; nunca editar
tests/fixtures/lane-baseline.json); números legados congelados (pulse, cryo, arc, nova, rail e as 15 ondas livres); arsenais das fases 1-3 congelados;
só projéteis físicos e nada neon; interface verde-oliva com textos em inglês; simulação determinística (sem Math.random em src/sim); nenhum crédito do
Meshy sem um sim novo do usuário com o custo; chave de gravação aegis-line:v1 intacta; orçamentos de desempenho do plano.

Só pare por: ação paga, algo irreversível/destrutivo, algo que exige as mãos do usuário (celular real, playtest humano), ou plano tão quebrado que
todo caminho é palpite. Fora disso, siga. Não peça confirmação entre tarefas.

Pronto quando: (1) todas as tarefas do plano têm "complete" no ledger, ou ficam em "Out of program" com motivo escrito (bosses Matriarca/Ceifadora,
fúria da Rainha, novas regras de Cerco, cenário e história finais das fases 4-10: são as partes 2-4 da campanha, outros planos); (2) as 20 torres existem
com carta, modelo e som, e aparecem no menu por divisão; (3) tests/balance-rules.spec.ts (R1, R2a-R2j, R3) verde para todas as torres e fases
jogáveis >= 4; (4) fases 4-10 com metas de ledger cumpridas nos bots (idle nunca vence; Commander expert >= 90%, casual 30-80%; Cadet casual >= 90%;
Ace expert 60-95%, casual <= 20%) e marcadas playable; (5) jogo livre Clássico inalterado e o Catálogo livre com baseline próprio; (6) suíte completa
verde nos três projetos e na build de produção; (7) revisão final feita, achados Importantes corrigidos com teste, Menores listados em
"Deferred minors"; (8) relatório final com todas as linhas "Ruling:", o que o usuário precisa jogar para validar e o que ficou de fora.
```

## O que isto não cobre (decisão registrada no spec)
Bosses novos, fúria da Rainha, regras novas de Cerco (toca nova, pântano...), cenário e história finais das fases 4-10, modelos novos de insetos
(Escavador e Espreitador usam peças existentes até haver créditos aprovados) e qualquer verificação que só o usuário pode fazer (diversão, celular
real, som). Isso é a campanha partes 2-4.
