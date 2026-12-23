# Revisão de sobrevivência: visual e pressão até a fase 10

Data: 2026-12-22. Pedido do dono: o visual está longe de `docs/references/bugs-gameplay-mockup.jpg`, e as fases não sustentam tensão.
Esta proposta foi escrita antes da implementação da Parte 2; a seção "Resultado medido", no fim, foi preenchida depois.

## Parte 1. Defeitos vistos nas capturas (1920x1080, enxame em campo)

| Critério | Onde foi visto | Defeito | Correção |
|---|---|---|---|
| Densidade | aurora, canyon, grove, plateau, ash | Fila única, sem massa atrás | Espalhamento na estrada, ondas 1,5 a 3 vezes maiores, horda à espera na boca do ninho |
| Densidade | salt, mine, marsh, city, nest | Manchas laranja sem leitura de corpo | Carapaça quase preta, contorno frio, corpos caídos no chão |
| Luz | salt, plateau, marsh | Dia claro e uniforme | Noite por fase, holofotes quentes, ambiente pela metade |
| Luz | canyon | Vermelho saturado em tudo | Saturação e exposição próprias da noite |
| Terreno | todas | Plano com textura | Normal procedural, blocos de rocha em camadas, borda da trincheira |
| Combate | todas | Quase sem traçantes, chama ou gosma | Traçantes longas, clarão de boca maior, manchas de gosma que duram |
| Base e torres | lanes | Base pequena, sem foco de luz | Holofote na base e no último trecho da estrada |
| Câmera | todas | Sem o enxame chegando | Horda desenhada onde a câmera alcança |
| HUD | todas | Barras ciano e anéis violeta sobre o combate | Barras âmbar, só nos grandes quando há multidão |

Regras que vencem a imagem: sem feixe contínuo, sem nomes de outras obras, sem azul elétrico ou rosa neon.

## Parte 2. As dez fases como estavam

| Fase | Objetivo | Mecânica própria | Decisão forçada | Onde a tensão cai |
|---|---|---|---|---|
| 1 Aurora Road | Segurar a trincheira | Pads marcados e elevações | Alcance ou dano | Entre todas as ondas; nenhuma ameaça nova depois da 2 |
| 2 Salt Flats | Defender muro e bomba | Bomba fora do muro | Dividir as armas | 30 s de pausa por onda; só dois insetos |
| 3 Echo Canyon | Segurar o cânion | Rocha corta a linha de tiro | Arco ou elevação | Onda 1 e 2; depois da morte do Ram |
| 4 Mine Seven | Defender o muro | Poços que se abrem | Não construir no anel | Onda 4 (respiro) |
| 5 Fungus Grove | Esvaziar três galpões | Entradas em sequência | Onde investir cedo | Ondas 4 e 7; chefe era um Bulwark comum |
| 6 Acid Marsh | Defender em solo tomado | Ácido e Burrowers | Detector ou poder de fogo | Onda 4; sem chefe |
| 7 Ice Plateau | Segurar a antena | Gelo e rota aérea | Norte, sul ou ar | Ondas 4 e 7; sem chefe |
| 8 Fallen City | Trazer sobreviventes | Comboio e prédios | Rua ou muro | Ondas 4 e 7; chefe era três Flyers |
| 9 Ash Fields | Segurar a faixa | Respiradouros | Pads que apagam | Onda 4; só seis ondas, menos que a fase 5 |
| 10 Mother Nest | Matar a Queen | Buracos dentro do muro | O que perder | Ondas 4 e 7, no lugar em que deveria haver o pico |

Causas comuns:

1. Uma onda só começa quando a anterior acaba. A pressão volta a zero de seis a oito vezes por fase.
2. O jogador para de crescer: nada novo depois da fase 4, torres param no Mk III, e os créditos das últimas ondas não têm uso.
3. O Comandante não luta nem evolui, e nada passa de uma fase para a outra.
4. Quatro fases não trazem inimigo novo, e só três têm chefe próprio.

## Parte 2. Proposta

### Maré em vez de fila de ondas
Cada fase é dividida em marés. Dentro de uma maré, a onda seguinte entra poucos segundos depois que a atual termina de sair do ninho, com o campo ainda
ocupado. O campo só esvazia no fim da maré, e aí vêm a pausa, o reparo e a carta. O enxame cresce onda a onda dentro da fase e de uma fase para a outra.
Com mais corpos, cada um tem menos vida, paga menos e morde menos; o que sobe é o total. A curva inteira fica em uma tabela, em
`src/game/stages/survival.ts`.

Nos cercos, cada maré pesa em um lado do muro, e o lado muda na maré seguinte. O painel da próxima onda mostra de onde ela vem, então a escolha é reforçar
esse lado ou guardar crédito para o próximo.

### Inimigos: algo novo em toda fase, um mini chefe e um chefe

| Fase | Inimigo novo | Mini chefe | Chefe |
|---|---|---|---|
| 1 | Scout e Strider | Alpha Scout | Pack Leader (Strider) |
| 2 | Spitter: para e cospe ácido de longe | Alpha Strider | Salt Tyrant (Spitter) |
| 3 | Hatchling | Alpha Spitter | Ram |
| 4 | Bulwark | Alpha Spitter | Foreman (Bulwark) |
| 5 | Broodsac: estoura em filhotes ao morrer | Alpha Bulwark | Matriarch (Broodsac) |
| 6 | Burrower | Alpha Broodsac | Tunneler (Burrower) |
| 7 | Flyer | Alpha Burrower | Stormwing (Flyer) |
| 8 | Stalker | Alpha Flyer | Reaper (Stalker) |
| 9 | Mender: cura quem está por perto | Alpha Stalker | Furnace Ram |
| 10 | Howler: apressa quem está por perto | Todos os anteriores | Queen |

Mini chefes e chefes são versões de elite: maiores, com barra de vida e nome, e deixam créditos ao morrer.

### Setores: o jogador atravessa a colônia
Cada fase abre com um setor de aproximação: outro mapa, outro cenário, três ondas em maré e um mini chefe. Vencido o setor, o pelotão avança. O que sobrou de
integridade vira créditos para o setor principal, e a carta escolhida continua valendo. Derrota no setor principal recomeça do setor principal.
Em campo há caixas de suprimento; o Comandante precisa andar até elas e ficar alguns segundos para abrir.

### Comandante e habilidades
O Comandante passa a existir em todas as fases, inclusive nos cercos, e atira com rifle. Medalhas e desafios já ganhos valem pontos, então saves antigos recebem
os seus. São três ramos, com redistribuição livre:

- **Assault:** dano, cadência, perfuração, alcance.
- **Engineering:** créditos iniciais, abates, desconto de melhoria, muros e integridade.
- **Command:** vida e rifle do Comandante, área de comando, recarga das habilidades, última defesa.

### Crescimento dentro da fase
Cartas entram também nas fases 1 a 3, uma por maré. Torres Mk III aceitam duas patentes de veterano, um destino para os créditos até a última onda.

### Quase derrota recuperável
Uma vez por setor, quando a base cai a 30%, entra a **Last Stand**: os insetos junto à base são atordoados, o ataque de artilharia fica pronto e as torres
atiram mais rápido por alguns segundos.

### Economia
Preços de compra não mudam: cada torre tem uma razão medida entre valor e custo. A correção é no pagamento. Medido depois da primeira implementação, o
jogador terminava as fases com quase todas as torres no Mk I, e ninguém comprava uma patente de veterano. Agora o pagamento por abate e por onda vencida sobe ao
longo da fase, até 1,75 vez na fase 1 e 3 vezes na fase 10 (`payFor`), e a vida dos insetos sobe junto, menos do que o pagamento.

### O que não muda
Projéteis físicos, simulação com semente e sem `Math.random`, chave `aegis-line:v1`, tetos de triângulos, chamadas de desenho e texturas, e o jogo livre.

## Resultado medido

Jogadores simulados, com o que alguém que chega em ordem carrega (dois pontos de habilidade por fase vencida). Trilhas: 20 sementes; cercos: 10.
"Ao acaso" é o especialista com as mesmas compras em posições sorteadas. Quem não constrói nada perde sempre.

| Fase | Commander especialista | Commander casual | Commander ao acaso | Ace especialista | Ace casual | Cadet casual |
|---|---|---|---|---|---|---|
| 1 | 80% | 0% | 0% | 45% | 0% | 100% |
| 2 | 70% | 0% | 0% | 40% | 0% | 100% |
| 3 | 85% | 5% | 20% | 50% | 0% | 100% |
| 4 | 70% | 0% | 10% | 60% | 0% | 100% |
| 5 | 70% | 0% | 5% | 50% | 5% | 100% |
| 6 | 80% | 0% | 10% | 40% | 0% | 100% |
| 7 | 80% | 5% | 15% | 35% | 0% | 100% |
| 8 | 80% | 20% | 0% | 40% | 0% | 100% |
| 9 | 80% | 0% | 0% | 40% | 0% | 100% |
| 10 | 80% | 0% | 0% | 40% | 0% | 100% |

Nos setores de aproximação, no Commander, o especialista passa sempre e o casual vence de 40 a 60% das vezes.

Arsenal do especialista (Commander, semente 1) no fim de uma partida vencida: fase 4, 16 torres com 24 de 80 patentes; fase 6, 20 torres com 42 de 100;
fase 8, 20 com 50; fase 10, 20 com 59. Antes do pagamento crescente a fase 10 terminava com 27 de 105. O dinheiro não sobra: há sempre patente por comprar.

Limites destes números:

- O casual simulado não usa artilharia, EMP nem o Comandante. A distância entre ele e o Cadet (0 a 20% contra 100%) é grande; falta saber onde cai uma pessoa.
- Nos cercos a taxa de vitória salta com centésimos no fator de vida. Os valores são repetíveis, com sementes fixas, e não estáveis a qualquer mudança.
- O especialista simulado dos cercos passou a escolher posições pela cobertura e a usar Comandante, Supply e EMP. As taxas não se comparam com as de antes.

## Modelos próprios dos seis insetos novos (2026-12-23)

Burrower, Stalker, Spitter, Broodsac, Mender e Howler deixaram os corpos emprestados e têm modelo do Meshy (174 créditos: seis imagens a 9 e seis
modelos a 20). Os chefes e mini chefes que usam essas espécies (Salt Tyrant, Matriarch e outros) ganham o modelo junto, em tamanho maior.

O orçamento de desenho só era testado sem torres no campo. Com o arsenal montado e uma onda final, o celular passava do teto de 160 chamadas e
300 mil triângulos, e a cidade passava dos 600 mil no desktop. Medido no pior quadro, contando o redesenho do mapa de sombras:

| | Teto | Antes | Depois |
|---|---|---|---|
| Celular, chamadas | 160 | 209 | 154 |
| Celular, triângulos | 300 mil | 446 mil | 297 mil |
| Desktop, chamadas | 300 | 225 | 214 |
| Desktop, triângulos | 600 mil | 623 mil | 580 mil |

O que mudou: cada inseto é uma malha só, com pernas e olhos no shader; as marcas do chão do cerco são planas; o cenário do celular e as casas da cidade
usam caixas sem chanfro; no celular só a cabeça das torres projeta sombra, e o marco e as ruínas distantes não projetam. `tests/scenery-budget.spec.ts`
agora mede também a onda cheia com o arsenal montado. A folga do celular em triângulos é de 1%: a próxima adição ao cenário precisa pagar por si.
