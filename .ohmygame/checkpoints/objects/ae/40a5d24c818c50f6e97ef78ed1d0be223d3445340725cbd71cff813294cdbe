# Fases com desafio: redesenho das 10 fases da campanha (design)

Data: 2026-12-11. Estado: **aprovado** em 2026-12-11. Etapas 1 e 2 (as cinco fases de trilha) e etapa 3 (os cinco cercos) implementadas em
2026-12-12; etapa 4 implementada em 2026-12-12. O que mudou na implementação está em "Decisões de implementação", no fim.

## Intenção

O usuário jogou a campanha e não gostou: "as fases mal possuem um desafio interessante para vencer", "o desenho do cenário está fraco
e sem desafios para eu montar as torres". O jogo tem muito conteúdo (20 torres, cartas, combos, comandante, mutadores), mas as fases
não pedem nenhuma decisão difícil. Este projeto para de adicionar sistemas e refaz o desenho das fases, para que **onde** e **o que**
construir seja o centro do jogo.

## O que foi medido (2026-12-11)

| Fase (trilha) | Casas livres para torre | Bloqueadas | Caminho |
|---|---|---|---|
| 1 Aurora Road | 151 | 9 | 35 |
| 3 Echo Canyon | 123 | 38 | 35 |
| 5 Fungus Grove | 130 | 14 | 52 |
| 7 Ice Plateau | 121 | 33 | 42 |
| 9 Ash Fields | 24 | 145 | 27 |

- O tabuleiro de trilha tem 18 x 11 = 198 casas. Em quatro das cinco fases, mais de 60% delas aceitam torre.
- Só existem quatro tipos de casa: caminho, livre, bloqueada, amplificador (2 ou 3 por mapa).
- As fases 1 e 3 têm o mesmo comprimento de caminho (33,3) e quase o mesmo desenho. Só a fase 7 tem segunda entrada.
- O cerco (25 x 19) é campo aberto com 16 rochas; as fases de cerco mudam só as tocas ativas, as ondas e os créditos.
- Alvo de balanceamento atual: jogador experiente vence 90% ou mais no Commander. Ou seja, a fase foi calibrada para não apertar.

## Metas

1. **Posição importa.** Em cada fase, o mesmo conjunto de torres colocado em posições ruins perde. Medida: um bot que compra o
   mesmo que o experiente, mas escolhe as posições ao acaso, vence pelo menos 40 pontos percentuais a menos que o experiente.
2. **Cada fase tem um problema próprio**, que se explica em uma frase e muda como se constrói (tabela abaixo).
3. **O terreno tem regras** que o jogador lê no cenário antes de construir, sem abrir ajuda.
4. **O Commander exige um plano; o Ace exige domínio.** Novos alvos de vitória na seção "Dificuldade".
5. **Motivo para repetir:** cada fase tem dois desafios opcionais além de vencer.

## Não-metas

- Não cria torres, inimigos comuns, cartas nem sistemas de progressão novos. (Extrator atacável, árvore de pesquisa e Sabotador
  ficam para depois deste projeto.)
- Não muda a partida livre (Classic e Catalog), a chave de save `aegis-line:v1`, nem `tests/lane-regression.spec.ts` e sua fixture.
- Não troca os dez visuais; o terreno novo é desenhado dentro do visual de cada fase.
- Não muda as histórias das fases, salvo uma linha onde o problema novo precisa ser anunciado.

## Anti-metas (seria fracasso mesmo funcionando)

- Dificuldade por números: fase difícil só porque os insetos têm mais vida.
- Fase-quebra-cabeça com uma única solução. Cada fase deve aceitar pelo menos duas montagens vencedoras diferentes.
- Regra de terreno que o jogador só descobre perdendo: toda regra aparece no chão e na dica antes da primeira onda.
- Posição de construção que não se distingue do chão no celular.

## Caminhos considerados

- **A. Redesenhar as fases (escolhido).** Poucas posições, terreno com regras, um problema por fase, dificuldade mais alta.
  Custo: maior, mexe em mapa, bots e testes de balanceamento de todas as fases.
- **B. Só apertar os números.** Menos créditos, insetos mais fortes. Barato, mas não resolve a queixa: as fases continuariam
  iguais entre si e sem decisão de posição.
- **C. Mais sistemas** (pesquisa, Sabotador, Extrator atacável). Foi o que fizemos até aqui; aumenta conteúdo sem criar desafio.

## Regras novas de terreno

Valem só em fases que as declaram; a partida livre não declara nenhuma. Cada regra entra em uma fase e se repete nas seguintes.

| Regra | O que faz | Como se vê | Entra na fase |
|---|---|---|---|
| **Posição marcada** | Torre só em casa marcada. 20 a 30 por mapa de trilha. | Laje de concreto com borda; o resto é chão natural. | 1 |
| **Terreno alto** | Torre ali ganha +20% de alcance. 2 a 4 por mapa. | Plataforma elevada com rampa. | 1 |
| **Parede de visada** | Bloqueia tiro direto. Tiro em arco (Artillery, Mortar), aeronaves (Drone, Gunship), minas e auras ignoram. | Paredão ou ruína mais alto que as torres. | 3 |
| **Trecho coberto** | Insetos ali não podem ser alvejados por nada, exceto minas. 2 a 4 casas de caminho. | Túnel, galpão ou arco de rocha sobre a estrada. | 5 |
| **Piso especial** | Gelo: insetos 30% mais rápidos e lentidão não pega. Lama: 30% mais lentos. | Faixa de cor e brilho diferente na estrada. | 6 e 7 |

Regra de desenho: toda posição marcada tem um preço. Exemplos: cobre duas curvas, mas não é terreno alto; é terreno alto, mas só vê
um trecho curto; fica ao lado do amplificador, mas atrás de uma parede.

## As dez fases

| # | Fase | Modo | O problema da fase | O que muda no mapa |
|---|---|---|---|---|
| 1 | Aurora Road | Trilha | **Duas curvas, um morro.** Aprender que posição custa. | 26 posições, 2 de terreno alto. O morro vê as duas curvas mas fica longe do amplificador. |
| 2 | Salt Flats | Cerco | **A bomba fica fora da muralha.** Dois alvos para defender com um orçamento. | A bomba d'água é uma segunda estrutura, 6 casas ao sul da base. Se cair, a fase termina. |
| 3 | Echo Canyon | Trilha | **Você não vê a estrada inteira.** Paredes cortam a visada. | Cânion em ziguezague com paredes de visada; 22 posições; 3 patamares altos que enxergam por cima da rocha. O Ram só é visível em três janelas. |
| 4 | Mine Seven | Cerco | **O chão abre.** Um terceiro poço surge durante a partida. | Trilhos e fossos tiram metade do chão construível. Na onda 3 e na 6, um poço novo abre em um de três pontos, avisado uma onda antes. |
| 5 | Fungus Grove | Trilha | **Três galpões, três entradas.** Os insetos nascem no meio da estrada. | Cada galpão é uma entrada e um trecho coberto. Os galpões abrem em ordem (ondas 1, 3, 5). 28 posições; as do fim cobrem tudo, mas dão pouco tempo de tiro. |
| 6 | Acid Marsh | Cerco | **Ilhas no ácido.** Só se constrói em terra firme. | Poças de ácido cobrem 40% do campo: não aceitam construção e os Burrowers cruzam por baixo delas. Faixas de lama atrasam quem vem por terra. |
| 7 | Ice Plateau | Trilha | **Duas estradas e um atalho pelo ar.** | Estrada norte tem gelo (rápida, sem lentidão); a sul é longa. Flyers voam em linha reta sobre o penhasco. 24 posições; só 5 alcançam as duas estradas. |
| 8 | Fallen City | Cerco | **Escolte os sobreviventes.** | Prédios formam ruas e bloqueiam visada. Em quatro ondas, um grupo de sobreviventes cruza de uma borda até a praça. Cada grupo salvo paga créditos; perder dois encerra a fase. |
| 9 | Ash Fields | Trilha | **Cada posição conta, e algumas queimam.** | Mantém as 24 posições. Três respiradouros de lava: a cada duas ondas um deles desliga as posições vizinhas por uma onda, avisado antes. |
| 10 | Mother Nest | Cerco | **O ninho abre por dentro.** | As quatro tocas, mais dois buracos que abrem dentro do perímetro nas ondas 4 e 7. A Rainha derruba muros; o caminho dela é mostrado uma onda antes. |

Decisões minhas nesta tabela (corrija o que quiser): o número de posições por fase, os números de cada regra (+20%, 30%) e as ondas
em que cada evento acontece são pontos de partida, a acertar com medição e com o seu teste de jogo.

## Dificuldade

| Dificuldade | Experiente (hoje) | Experiente (novo) | Casual (hoje) | Casual (novo) |
|---|---|---|---|---|
| Cadet | sem alvo | 95% ou mais | 90% ou mais | 80% ou mais |
| Commander | 90% ou mais | 65 a 85% | 30 a 80% | 10 a 40% |
| Ace | 60 a 95% | 30 a 60% | até 20% | até 5% |

- Parado (sem construir) continua perdendo em todas.
- Novo teste por fase: posições ao acaso vencem pelo menos 40 pontos a menos que o experiente (meta 1).
- O Cadet continua sendo o modo para ver a história sem aperto.

## Desafios por fase

Cada fase ganha dois desafios opcionais, mostrados no briefing e marcados na jornada quando cumpridos. Um é comum (vencer sem
perder vida no Commander ou acima). O outro é próprio da fase. Exemplos: fase 3, vencer sem Artillery nem Mortar; fase 5, vencer
com no máximo 12 torres; fase 8, salvar os quatro grupos. As medalhas atuais (por vida restante) continuam.

Os desafios precisam de um campo novo no save. Entra como campo opcional dentro da chave `aegis-line:v1`, sem quebrar saves antigos.

## Restrições que este projeto toca

- **Visual das fases 1 a 3 congelado:** lajes, morros e paredes de visada mudam essas três fases. Precisa do aval do usuário.
- **Bots de balanceamento** (`scripts/bots.ts`): hoje escolhem casas livres; passam a escolher entre posições marcadas e a
  respeitar visada. Sem isso os testes de balanceamento não medem nada.
- **Fases 1 a 3 jogáveis como estão hoje:** deixam de existir na campanha. A partida livre mantém o mapa clássico.

## Ordem de entrega

Cada etapa termina jogável, com testes passando, e é mostrada ao usuário antes da seguinte.

1. **Fundação + fase 3.** Posição marcada, terreno alto e parede de visada no simulador, no desenho e na interface; bots novos;
   Echo Canyon refeita. É a etapa que diz se a direção está certa.
2. **Trilhas 1, 5, 7 e 9.** Trecho coberto, piso especial, respiradouros.
3. **Cercos 2, 4, 6, 8 e 10.** Segunda estrutura, poços que abrem, ácido, escolta, buracos internos.
4. **Dificuldade e desafios.** Novos alvos em todas as fases, desafios, marcação na jornada.

## O que fica para quem implementa

Formato dos dados de terreno em `LaneStage`/`SiegeStage`, como a visada é calculada, o desenho exato de cada mapa (casa a casa),
a arte das lajes e plataformas dentro de cada visual, e o texto final dos desafios.

## Decisões de implementação (2026-12-12)

Pontos em que a implementação se afastou do texto acima. Onde houver conflito, vale esta seção.

- **Alvos do Commander nas fases redesenhadas:** experiente 90% ou mais (não 65 a 85%), casual até 40%, e as compras do experiente em
  posições ao acaso vencem pelo menos 40 pontos a menos. Motivo: o bot experiente cai de 100% para 0% em uma faixa estreita de vida dos
  insetos; uma faixa de 65 a 85% ficaria em cima desse degrau e não se repetiria entre sementes.
- **Ace nas fases redesenhadas:** experiente 60 a 95%; casual até 40%, desde que fique 30 pontos ou mais atrás do experiente (antes: até
  20%). Só a fase 5 precisa dessa folga.
- **Terreno alto** enxerga por cima das paredes de visada, além dos +20% de alcance.
- **Parede de visada** só decide a escolha do alvo. Explosão, corrente, ricochete e campo de frio atravessam.
- **Atiram por cima da parede:** Artillery, Mortar, Polymer, Drone, Gunship e Mines.
- **Trecho coberto (fase 5):** nenhuma torre escolhe um inseto sob o teto; explosões e minas ainda o atingem. Os três galpões são as três
  entradas, com duas casas cobertas cada; o segundo abre na onda 3 e o terceiro na onda 5, cada um mais perto da base.
- **Gelo (fase 7):** insetos 30% mais rápidos e imunes a lentidão na estrada norte até a junção. Os Flyers voam em linha reta da entrada
  norte até a antena, fora da estrada. A lama ficou para a fase 6.
- **Respiradouros (fase 9):** três; nas ondas 2, 4 e 6 um deles, em ordem, desliga as torres a até 1,5 casa. O anel aparece uma onda antes.
- **Números finais de posições:** fase 1, 21 lajes, 2 morros, 3 amplificadores; fase 3, 22, 3 e 2; fase 5, 25, 2 e 2; fase 7, 19, 2 e 2;
  fase 9 mantém a faixa junto à estrada, cerca de 24 posições.
- **Vida dos insetos (Commander / Ace):** fase 1, 1,7 / 1,88; fase 3, 1,7 / 1,8; fase 5, 2,12 / 1,94; fase 7, 1,42 / 1,21; fase 9, 1,5 / 1,8.

### Etapa 3: os cinco cercos (2026-12-12)

- **Formato dos dados:** `SiegeStage.ground` (opcional; o cerco livre não tem) com `acid`, `mud`, `barren`, `tall`, `holes`, `outpost` e
  `escort`. Os mapas são desenhados em texto em `src/game/stages/siegeLayout.ts`, que recusa um desenho que mova a muralha, o prédio ou
  uma toca.
- **Fase 2, a bomba:** fica fora do canto sudoeste da muralha (casa 6,15), não 6 casas ao sul: ali ela ficaria a 3 casas da toca sul. Tem
  60 de vida e não é consertada. Os insetos vão para o alvo mais barato de alcançar, então a toca sul ataca a bomba e a norte ataca a
  base; murar a bomba desvia parte deles para a base.
- **Fase 4, trilhos e poços:** trilhos e fossos tiram cerca de um quarto do chão (110 casas), não metade, mas ficam nos melhores lugares:
  as quatro casas atrás dos portões e as faixas ao norte e ao sul. Dois de três pontos (norte, sul, nordeste) abrem nas ondas 3 e 6. O
  ponto é sorteado no início da partida e marcado por um anel uma onda antes. O que estiver no ponto ou ao lado dele é perdido, nada mais
  é construído ali, e dali em diante um inseto em cada três de toda onda sai do poço.
- **Fase 6, ácido e lama:** o ácido cobre 190 casas (40%). Não aceita construção e nada anda por ele, exceto o Burrower, que cruza por
  baixo. A lama (17 casas, diante de cada toca) tira 30% do passo de quem anda. O sul do mapa é um lago.
- **Fase 8, escolta e prédios:** os prédios (78 casas) bloqueiam passagem, construção e visada; quem atira em arco enxerga por cima. Nas
  ondas 2, 3, 5 e 6 um transporte entra por um canto e segue uma rua até dentro da muralha; a rua aparece pontilhada uma onda antes.
  Insetos a até 3,2 casas largam o caminho e atacam o transporte. Cada um salvo paga 70 créditos; o segundo perdido encerra a fase. A
  onda só termina quando o transporte chega ou cai.
- **Fase 10, buracos internos:** dois de quatro pontos junto ao prédio abrem nas ondas 4 e 7, com as mesmas regras dos poços da fase 4.
  O caminho da Rainha aparece pontilhado na onda anterior à dela (só nos cercos redesenhados, não no cerco livre).
- **Vida dos insetos (Cadet / Commander / Ace):** fase 2, 0,45 / 0,7 / 1,0; fase 4, 0,6 / 1,2 / 1,25; fase 6, 1,1 / 2,1 / 1,75;
  fase 8, 0,4 / 1,12 / 1,3; fase 10, 0,7 / 0,92 / 1,05. Créditos e vidas não mudaram.
- **Jogador simulado dos cercos (`scripts/siege-bot.ts`):** passou a trocar um ponto bloqueado pela casa livre ao lado, a pôr dois canhões
  junto à bomba, a contar os poços como origem de insetos, a vender o que está sobre o poço marcado (só o experiente) e a reagir quando a
  base é mordida fora do alcance das torres (canhão mais barato ao lado, ou detector se o inseto está oculto, vendendo a torre mais
  distante se faltar crédito). As três últimas reações só valem nas fases com `ground`; no cerco livre o bot joga como antes.
- **Não feito nesta etapa:** os soldados não enxergam diferente por causa dos prédios; o transporte atravessa a muralha mesmo que o
  portão tenha sido trocado por muro.
- **Ajustes da revisão independente:** a lama atrasa só o passo dos insetos (a mordida fica igual); os Burrowers medem o avanço pelo
  caminho deles, que ignora o ácido; os avisos da próxima onda (poço, transporte, rota da Rainha) aparecem só no intervalo, e o estado do
  transporte vem primeiro durante a onda; consultar a rota da Rainha não mexe no relógio da simulação. O teste de pressão da fase 4 foi
  regravado: o índice subiu um quinto com o casco 1,2 do Commander, e o respiro passou a ser medido contra as ondas vizinhas.

### Etapa 4: dificuldade e desafios (2026-12-12)

- **Alvos medidos nas dez fases** (20 sementes nas trilhas, 10 nos cercos; `tests/campaign-balance.spec.ts`):

  | Fase | Commander: experiente / casual / posições ao acaso | Ace: experiente / casual |
  |---|---|---|
  | 1 | 70% / 0% / 5% | 45% / 0% |
  | 2 | 80% / 20% / 0% | 50% / 0% |
  | 3 | 70% / 0% / 0% | 50% / 0% |
  | 4 | 80% / 10% / 10% | 30% / 10% |
  | 5 | 70% / 5% / 5% | 30% / 5% |
  | 6 | 70% / 40% / 10% | 40% / 0% |
  | 7 | 65% / 0% / 0% | 40% / 0% |
  | 8 | 70% / 20% / 0% | 40% / 0% |
  | 9 | 80% / 0% / 0% | 50% / 0% |
  | 10 | 80% / 0% / 10% | 50% / 0% |

  No Cadet, experiente e casual vencem 100% em todas; parado perde sempre.
- **Alavanca usada:** só o fator de casco dos insetos por dificuldade (`hp` em cada fase). Créditos, vidas e ondas não mudaram. É dificuldade
  por números em cima do terreno das etapas 1 a 3; a anti-meta do documento pede atenção a isso no teste de jogo.
- **Piso do casual no Commander (10%) abandonado.** Em seis fases o casual simulado fica em 0 a 5% quando o experiente está em 65 a 85%: a
  queda é um degrau, não uma rampa. O teste exige só o teto (40%).
- **Fase 4 no Ace:** o casual fica a até 20 pontos do experiente em todos os fatores tentados (1,25 a 1,58, e com menos créditos); o teste
  aceita 10% ali em vez de 5%.
- **Números frágeis:** a taxa do experiente cai de 100% para perto de 0% em poucos centésimos do fator (fase 1: 2,00 dá 95%, 2,09 dá 40%).
  Os valores valem para os bots; mudar uma fase pede nova medição.
- **Posições ao acaso nos cercos:** jogador novo do bot (`scatter`), que compra o mesmo que o experiente e põe em qualquer casa livre dentro
  da muralha, sem as reações de posição. A diferença para o experiente passa de 40 pontos nas dez fases.
- **Desafios:** dois por fase, valem no Commander e no Ace (decisão minha: no Cadet seriam triviais). O comum é "Untouched" (vencer sem perder
  integridade). Os próprios: 1 até 8 torres; 2 a bomba não leva dano; 3 sem Artillery nem Mortar; 4 sem acrescentar muro; 5 até 12 torres;
  6 sem perder soldado; 7 sem Drone nem Gunship; 8 salvar os quatro transportes; 9 sem Engineer nem Minelayer; 10 sem ataque de artilharia.
  Aparecem no briefing, no resultado da vitória e como dois losangos em cada fase da jornada.
- **Save:** campo opcional `challenges` dentro de `aegis-line:v1` (chaves como `phase-3:own`); saves antigos carregam sem ele.
- **Não verificado:** se cada desafio é alcançável por uma pessoa. Os bots não jogam para cumpri-los.
