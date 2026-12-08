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
