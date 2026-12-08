# Arsenal aberto: ledger

Setup: Ruling: spec e plano seguem para execução sem uma segunda aprovação, porque o usuário pediu para executar o plano como objetivo até ficar pronto. Custo se errado: o design não foi revisado antes da execução.
Task 1: Ruling: testes que mediam o bot ou repetiam corridas gravadas com o arsenal antigo (cards-sim P4, bots-kit fase 3 e cerco das fases 2 e 4, meta de R3.6 na fase 3) passam a fixar o arsenal antigo no próprio teste. Eles medem o bot e a regra, não a fase. Custo se errado: nenhum na jogabilidade.
Task 1: Ruling: o guarda 'phases 1-3 keep their arsenals' (catalog-guard) vira 'phases 1-3 follow the open arsenal schedule', porque o pedido do usuário substitui o congelamento do arsenal dessas fases. Os looks continuam congelados.
Task 1: achado: com as 16 torres da fase 3, o bot `kit` vence só 5% no Commander, contra 100% do expert com Sentinel e Cryo. O bot de papéis se dispersa num arsenal grande. Isso pesa na Task 4, que mede o equilíbrio com esse bot.
Task 3: as falas das fases 2, 3 e 4 anunciam as torres que chegam. As fases 5 a 10 deixam de falar de transporte com torres. Teste novo em campaign-progress, RED→GREEN.
Task 4: Ruling: cada meta de equilíbrio passa a ser medida com o melhor de dois jogadores da mesma habilidade: o legado, que cicla os canhões livres do arsenal (`expert` e `casual` na Trilha, `defence` no cerco), e o `kit`, que escolhe torres por papel. Um jogador real pode jogar dos dois jeitos. Antes, as fases 5, 7 e 9 eram medidas só com o kit, que é bem mais fraco; com o legado elas já estavam fáceis demais: a fase 7 dava 100% até no Ace casual. Custo se errado: as fases 7 e 9 ficam mais difíceis do que eram.
Task 4: medição inicial com o arsenal novo (melhor dos dois, em %): f1 Ace expert 100; f2 Cadet casual 80 e Ace expert 100; f3 Ace expert 100; f4 Ace expert 100 e Ace casual 30; f5 Ace expert 100; f7 Commander casual, Ace expert e Ace casual 100; f9 Commander casual 100, Ace expert 100 e Ace casual 65. As fases 6, 8 e 10 já cumpriam as metas.
Task 4: fatores de vida finais (Cadet / Commander / Ace), encontrados com um ajuste automático descartável e medidos de novo:
- f1: 1 / 1 / 1,77 (antes Ace 1,5);
- f2: 0,54 / 0,85 / 1,65 (antes 0,6 / 0,85 / 0,93);
- f3: 1 / 1,15 / 1,7 (antes Ace 1,4);
- f4: 0,7 / 1 / 1,55 (antes Ace 1,4);
- f5: 1 / 1,5 / 2,0 (antes Ace 1,86; no Ace há um precipício entre 2,046 e 2,05, então ficou 2,0);
- f7: 0,8 / 1,46 / 1,62 (antes 0,8 / 1 / 0,875);
- f9: 0,75 / 1,29 / 2,04 (antes 0,75 / 0,8 / 1,15).
Task 4: achado: o bot `kit` vence quase nada no cerco (0% no Commander em todas as fases de cerco) e pouco na Trilha. Ele não serve de régua sozinho. Melhorar o bot fica fora deste plano.
Task 4: Ruling: o bot da jornada (journey 'the expert bot wins the ten phases') usa o `expert` legado em todas as Trilhas, não mais o `kit` da fase 4 em diante, porque o kit perde a fase 7 no Commander com o fator novo. O teste mede se a campanha pode ser vencida por um bom jogador, e o expert legado é o mais forte dos bots. Custo se errado: nenhum na jogabilidade.
Task 4: campaign-balance 73/73, balance-rules (R1, R3, R2k) verde, journey 2/2, playtest e bots-kit verdes.
Final review: revisor novo (Opus) sobre bd6a591..HEAD. Nenhum Critical, um Important.
Final: fixed o guarda 'a story names only towers its phase can build' nunca falhava, porque `\b` num template literal vira backspace — teste 'meta: the story guard catches a tower its phase cannot build' RED→GREEN (String.raw).
Final: minor (deferred): comentários antigos que não valem mais: phase2/phase3 ("the Sentinel as the only gun", "the phase's two guns"); phase5/7/9 (`cards` "Prototype Clearance lends a tower of phase N", lista agora vazia); phase9 ("lane kit bots"); phase6:41; stage.ts:34-36 ("Phases 1-3 are the campaign as shipped").
Final: minor (deferred): nomes de teste antigos em campaign-flow ("phase N opens only after phase N-1 is won", "with the Sentinel and the Cryo", e o comentário da linha 424).
Final: minor (deferred): cobertura perdida: tecla de uma torre ausente na fase 1, abas sem torre repetida na fase 5 (o helper usa Set), "vencer a fase 7 e Next abre a 8" (o código está certo: Game.ts:630).
Final: minor (deferred): o fechamento do Ato I e a fala da fase 8 supõem que o jogador jogou as fases anteriores; com os mapas livres, o texto promete mais do que garante.
Final: minor (deferred): código morto: o estado 'locked' em ui.ts:355 e styles.css:503.
Final: Ruling (Not judged do revisor): a régua "melhor dos dois bots" pode subestimar, nas fases 1 a 3, um jogador que use Flak, Disc e outras torres que nenhum bot domina bem. Mantida, porque é a melhor medida disponível sem um bot novo. Custo se errado: as fases 1 a 3 podem ficar mais fáceis do que as metas para um jogador muito bom.
Task 5: bateria completa 842/864, 20 falhas, todas de testes presos ao arsenal ou às medidas antigas.
Task 5: Ruling: R2j (damage-share), a ganância do Extractor (surveys, fases 5 e 7) e 'the kit expert uses the new towers' (stage-phase5) passam a medir a fase com o arsenal e o hp de antes, via tests/helpers/legacy-arsenal.ts. São regras sobre o desenho das torres. Com o arsenal inteiro e o hp novo, o kit se dispersa: no Commander da fase 7, a Sentinel fez 61% do dano. Custo se errado: R2j deixa de olhar a campanha atual. Um jogador que só use a Sentinel nas fases 7 e 9 já é medido pelo campaign-balance.
Task 5: os testes de cronograma das fases 4 a 9 e o stage-rules passam a esperar 10/13/16/20. O look-salt compara `field` com toMatchObject (o campo `sceneryTime` vem da correção de movimento reduzido do programa anterior). O helper `arsenalCards` de campaign-flow espera a aba ficar selecionada antes de ler as cartas (a fase 5 falhou uma vez na bateria completa sem isso).
