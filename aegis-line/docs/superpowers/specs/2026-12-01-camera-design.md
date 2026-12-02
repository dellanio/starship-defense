# Câmera do Cerco: ângulo diagonal, tamanho maior e acompanhamento do combate

Etapa 1 do pedido "movimentação de câmera, tamanhos e detalhes gráficos no nível do Cinderwatch"
(https://kevintngo.github.io/cinderwatch/). Luz e cenário são a etapa seguinte, com desenho próprio.

## Intenção

Hoje o Cerco é visto de frente, com o campo inteiro: tudo fica miúdo e parado. O jogador quer ver torres, soldados e
insetos grandes, num ângulo de maquete, com uma câmera que vá até onde a luta está sem tirar o controle dele.

Referências visuais deste projeto, feitas com a câmera livre atual (o código não mudou):
`artifacts/camera/1-hoje.png`, `2-base-inteira.png`, `3-perto-do-combate.png`.

## Abordagens consideradas

| Opção | Troca |
| --- | --- |
| **A1. Seguir quando preciso (escolhida pelo usuário)** | Movimento e tamanho da referência sem perder as quatro frentes; exige alertas e regras para não atrapalhar quem constrói. |
| A2. Só manual | Simples, nada se move sozinho; ganho de tamanho menor e sem o movimento pedido. |
| A3. Sempre perto | Maior tamanho; esconde frentes do cerco. |

Antes disso o usuário escolheu manter o realismo (modelos atuais) em vez de refazer tudo em blocos e pixels.

## O que o jogador vê

### Visão de base (posição de repouso)
- Em tela deitada: giro de 45° e inclinação de 38° em relação ao chão, enquadrando a base inicial com folga
  (quadrado de x, z entre ±6,0 e ±6,5) na área livre do HUD. De **1,3 a 1,45 vez** maior que hoje.
- Em tela em pé (celular): mesma inclinação, **sem a diagonal** (visão reta, como hoje gira o campo). De **1,5 a 1,65
  vez** maior; na diagonal o ganho seria bem menor.
- Muralhas construídas fora desse quadrado continuam possíveis: o zoom manual afasta até o campo inteiro.

### Acompanhamento automático
A câmera desliza (sem cortes, aproximadamente 1 s para chegar) para um destes alvos, nesta ordem de prioridade:

| Prioridade | Situação | Foco | Aproximação sobre a visão de base |
| --- | --- | --- | --- |
| 1 | Invasão: insetos no pátio inicial ou mordendo a base, somando peso 3 ou mais | os invasores | 1,35 vez |
| 2 | Rainha viva a até 2 casas de uma construção | a Rainha | 1,6 vez |
| 3 | Um lado claramente pior: pressão de pelo menos 8 e o dobro do segundo | os insetos desse lado e o que atacam | 1,8 vez (cerca de 2,4 vezes o tamanho de hoje) |
| 4 | Nenhum dos anteriores | visão de base | 1 |

Definições e regras (decisões minhas, para ajuste):

- **Pressão de um lado:** insetos fora do pátio inicial que mordem uma construção ou estão a até 2 casas de uma de pé.
  Assim vale também para muralha ampliada, vendida ou rompida; nada depende do quadrado original estar fechado. O lado
  é a direção do inseto vista do centro. Comum e voador valem 1, Bulwark e Rainha 3.
- **Invasão:** o pátio inicial é o quadrado de hoje. Um voador solto não puxa a câmera (precisa somar 3).
- **Troca de alvo:** a invasão interrompe na hora. As outras trocas esperam o alvo atual completar 4 s. Entre dois
  lados, o novo precisa ter 1,5 vez a pressão do atual.
- **Saída:** um lado deixa de valer abaixo de pressão 5 ou de 1,3 vez o segundo (folga para não oscilar). Um alvo que
  deixou de valer é mantido até completar os 4 s.
- **Intervalo entre ondas e fim de partida:** visão de base na hora.
- Esses números são ponto de partida e ficam num único lugar para ajuste.

### Controle do jogador
| Ação | Efeito |
| --- | --- |
| Arrastar, roda, pinça, WASD ou setas | a câmera passa a ser manual e fica onde foi deixada |
| Botão **Follow** (aparece só no manual) ou tecla R | volta ao automático; com o automático desligado, volta à visão de base |
| Zoom | suave, em direção ao cursor; vai do campo inteiro até cerca de 2,6 vezes a visão de base |
| Tocar para construir ou selecionar | não muda o modo da câmera |
| C (câmera livre) | como hoje; ao sair, volta ao estado anterior |
| Configurações > **Auto camera** | ligada por padrão; desligada, a câmera só se move pelo jogador |

Uma partida nova começa no automático.

**A câmera automática não se mexe enquanto o jogador está agindo:** mira do ataque aéreo, painel de uma peça aberto,
muralha sendo desenhada ou aguardando confirmação, dedo ou botão pressionado no campo, mouse movido sobre o campo no
último segundo (nos últimos 3 s com uma ferramenta de construção na mão), jogo pausado. Ela fica exatamente onde está.
A ferramenta escolhida, sozinha, não segura a câmera: no computador ela continua na mão depois de usar, e a câmera
volta a seguir quando o mouse para (decisão proposta por mim).

### Alertas de borda
Quando um lado com pressão de pelo menos 8, ou a Rainha, está fora da tela, aparece na borda, naquela direção, uma
seta com a quantidade de insetos (ou o nome da Rainha). Tocar nela leva a câmera até lá e passa para o manual.
Os alertas respeitam a área do HUD, têm pelo menos 44 px no toque e não piscam com movimento reduzido.

## Requisitos que o ângulo mais baixo cria
- **De mãos vazias**, clicar no corpo de uma torre ou muralha seleciona aquela peça, e não a casa atrás dela.
- **Com ferramenta ou mira na mão**, o clique continua valendo pelo chão, como hoje (a prévia mostra onde vai cair, e
  com torre na mão uma muralha inicial segue sendo chão para construir). Assim nenhuma casa parcialmente encoberta fica
  impossível de usar.
- Soldados (que não são clicáveis: agem sozinhos), portões e casas livres junto à face interna das muralhas precisam
  continuar visíveis; as casas, clicáveis. Se 38° esconder demais, a inclinação sobe, no máximo até 45°, e a folga do
  quadrado desce até ±6,0 para não perder o tamanho (medido: 1,3 vez ou mais a 45° com ±6,0).
- A neblina acompanha a distância atual da câmera: afastar para o campo inteiro não pode lavar a imagem, aproximar
  não pode escurecê-la.
- O tremor de impacto mantém na tela a mesma intensidade de hoje em qualquer zoom.
- Tela de menu (passeio da câmera), câmera livre e fim de partida continuam funcionando.

## Fora desta etapa
- Luz, névoa, sombras de contato, desfoque de maquete, cenário e a grade repetitiva do chão (etapa 2).
- Aumentar o tamanho dos modelos: primeiro o usuário joga com a câmera nova e diz se ainda estão pequenos.
- Giro automático, giro manual fora da câmera livre, projeção isométrica verdadeira: a lente continua a atual, que é
  a das prévias.
- **Modo Lane:** continua como está. Na diagonal, com o campo inteiro, ele ficaria cerca de 30% menor.
- Regras, equilíbrio e a simulação não mudam.

## Como saber que ficou pronto
- Nas três telas de teste, a visão de base mostra as quatro muralhas e os quatro portões dentro da área livre do HUD,
  com tamanho de pelo menos 1,25 vez o de hoje em tela deitada e 1,4 vez em tela em pé.
- A decisão de para onde olhar é uma função sem efeito sobre a partida, testada caso a caso (cada linha da tabela de
  prioridade, duração mínima, troca de alvo).
- Testes com entrada real: arrastar vira manual, Follow volta, mouse em movimento com ferramenta segura a câmera e ela
  volta a seguir 3 s depois de parar, alerta leva ao lado, clique no corpo de peça seleciona a peça, construção
  funciona nas três telas.
- A campanha completa do Cerco continua vencível por entrada real, e a bateria inteira passa. Imagens de referência
  mudam de propósito e são conferidas uma a uma.
- Desempenho com 200 insetos não piora mais de 10% na mediana, inclusive no modo aproximado.
- Um celular de verdade e a opinião do usuário sobre o movimento continuam sendo verificações que só ele pode fazer.

## Deixado para quem construir
Onde o código mora (a decisão de foco separada da câmera), a curva exata de suavização, o desenho do botão Follow e
dos alertas dentro do estilo verde-oliva atual, e o ajuste fino dos números da tabela.
