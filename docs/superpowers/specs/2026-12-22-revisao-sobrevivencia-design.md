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
Preços de compra não mudam: cada torre tem uma razão medida entre valor e custo. A correção é no fim da curva. O pagamento total por onda cresce com o enxame,
e as patentes de veterano absorvem esse crescimento.

### O que não muda
Projéteis físicos, simulação com semente e sem `Math.random`, chave `aegis-line:v1`, tetos de triângulos, chamadas de desenho e texturas, e o jogo livre.

## Resultado medido

Preenchido ao fim da implementação.
