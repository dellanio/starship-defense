# Arsenal aberto e mapas livres: design

Data: 2026-12-08. Pedido do usuário: "preciso que desde a fase 1 boa parte das torres estejam disponíveis [...] pode deixar todos os mapas abertos para o
jogador escolher qual jogar". Escolha do usuário: **10 torres na fase 1, todas as 20 da fase 4 em diante**.

## Intenção

Hoje a fase 1 só tem a Sentinel. O jogador espera até a fase 10 para ter o arsenal inteiro e precisa vencer cada fase para abrir a próxima. O usuário quer
que o jogo ofereça variedade de torres desde o início e liberdade para escolher o mapa.

## Objetivos

1. **Arsenal por fase** (cumulativo):
   - Fase 1, 10 torres: Sentinel `pulse`, Cryo `cryo`, Artillery `nova`, Flak `flak`, Polymer `polymer`, Piercer `rail`, Disc `disc`,
     Extractor `extractor`, Optical `optical` e Mortar `mortar`. Cobrem armadura, ar, ocultos, área e economia.
   - Fase 2, 13 torres: entram Tesla `tesla`, Vulcan `vulcan` e Incinerator `incin`.
   - Fase 3, 16 torres: entram Drone `drone`, Radar `radar` e Overclock `overclock`.
   - Fases 4 a 10, as 20 torres: entram Furnace `plasma`, Engineer `engineer`, Minelayer `mines` e Gunship `gunship`.
2. **Todos os mapas abertos**: as dez fases podem ser jogadas desde um save novo, em qualquer ordem. Medalhas por fase e dificuldade seguem iguais. O
   fechamento de ato aparece quando se vence a última fase do ato. O botão "próxima fase" continua levando à fase seguinte.
3. **Desafio mantido**: cada fase continua cumprindo as metas de equilíbrio do spec da campanha (tests/campaign-balance.spec.ts). As metas são:
   - não construir nada perde;
   - Cadet casual vence pelo menos 90%;
   - Commander expert vence pelo menos 90%, e o casual entre 30% e 80%;
   - Ace expert vence entre 60% e 95%, e o casual no máximo 20%.

   As regras R1 e R3 (balance-rules) também precisam valer.
4. **História coerente**: as falas que anunciam torres novas passam a anunciar o que de fato entra em cada fase (fases 2, 3 e 4). As fases 5 a 10
   deixam de falar de transporte com torres.

## Não-objetivos

- Ondas novas ou insetos novos nas fases 1 a 3 (por exemplo voadores na fase 1). O reequilíbrio é feito nos números.
- Mudar o jogo livre (Classic e Catalog), o save `aegis-line:v1` ou o visual das fases.

## Antiobjetivos

Fica errado mesmo que funcione se:
- a fase 1 ficar trivial (os bots expert vencerem o Ace em 100%);
- uma fase ficar impossível no Cadet;
- o jogo livre mudar (a base da lane-regression não pode ser editada);
- o save antigo deixar de carregar.

## Abordagens

- **A. Só números (escolhida):** mantém a composição das ondas e endurece a vida dos insetos por fase e dificuldade (`hp` do stage e o `HP` das
  ondas), medindo com os bots. É o mesmo mecanismo que a fase 5 já usa (`hp.commander`). Barato, determinístico e com a forma das ondas preservada (R3).
- B. Ondas redesenhadas: põe voadores e ocultos cedo, para que cada torre nova tenha uso. Custa muito mais, refaz R1/R3 por fase e muda o ensino da
  campanha. Fica para depois, se o usuário quiser.
- C. Arsenal inteiro em todas as fases: rejeitada pelo usuário.

## Decisões de construção (minhas)

- `ARSENAL_BY_PHASE` em src/sim/stage.ts passa a ser a única fonte da tabela, e todas as fases usam `arsenalFor(n)`.
- `isOpen` passa a devolver `true` para qualquer fase jogável, e o estado 'locked' do mapa deixa de aparecer.
- Nas fases 1 a 3 os bots de Trilha passam a escolher torres pelos papéis (`kit`), como as fases 5 e seguintes. O bot de ciclo fixo (`MIXED`) só sabe
  usar a Sentinel e a Cryo.
- A carta Prototype Clearance continua só onde há candidatos. Como as fases 4 a 10 têm tudo e as fases 1 a 3 não têm cartas, ela deixa de aparecer na
  campanha. O código dela fica.

## O que fica para quem constrói

Os valores exatos de vida por fase e dificuldade, encontrados com os bots e registrados no ledger.
