# Aegis Line — modo Cerco (projeto)

Data: 2026-11-30. Estado: aguardando aprovação.

## Intenção
Hoje o enxame segue uma trilha fixa. O pedido é uma partida em que se **defende uma base** em campo aberto, com um
**enxame de muitos insetos vindo de várias direções**, no clima do jogo que serviu de referência (a imagem enviada
mostra um posto murado com construções no centro). Defesa escolhida: **muralhas e torres**.

Segunda referência enviada (`art/meshy/reference/fort-full.jpg`): prédio de comando no centro, muralha quadrada com
portões e postos de vigia nos cantos.

## Objetivos
- Reforçar e ampliar um perímetro de muralhas e torres em volta da base.
- Sentir o enxame: muitos insetos ao mesmo tempo, abrindo brechas e obrigando a reagir.
- Saber de onde vem o próximo ataque a tempo de se preparar.
- Funcionar no computador e no celular.

## Fora do escopo
Soldados ou unidades comandadas, coleta de recursos, várias bases, vários mapas, multijogador. O único modelo novo do
Meshy é o prédio da base, já gerado; outro gasto de créditos só com a sua aprovação.

(Em 30/11/2026 os soldados entraram no escopo, com portões que abrem só para eles: ver
`2026-11-30-soldado-design.md`.)

## O que seria um fracasso
- Fechar a base inteira com muralha e vencer sem pensar.
- Um enxame que vira mancha e esconde o que está acontecendo.
- Perder ou piorar o modo de trilha atual.
- Copiar nomes, emblemas ou construções do jogo de referência (vale `docs/art-direction.md`).

## Regras fixas
Identidade própria, só projéteis físicos (sem feixes), interface verde-oliva, simulação determinística separada do
desenho, orçamento de `tests/visual.spec.ts`.

## Abordagens consideradas
1. **Simulação própria do Cerco ao lado da atual, dividindo o combate** (escolhida): torres, projéteis, dano e
   insetos são extraídos para um núcleo comum; cada modo tem seu mapa e seu movimento. O modo de trilha fica estável;
   o custo é separar o núcleo com cuidado.
2. **Uma simulação só, com duas formas de mover**: menos arquivos, mas cada regra do Cerco passa por dentro do modo
   que acabou de ser balanceado.
3. **Substituir a trilha**: o mais simples de manter, mas joga fora um modo pronto e testado.

## Como se joga
1. No menu, escolher o modo (**Lane** ou **Siege**, interface em inglês como o resto) e a dificuldade.
2. Antes de cada onda, marcadores no campo e no painel mostram **de quais lados** o enxame virá e com quais insetos.
3. Construir e vender a qualquer momento; **reparar só no intervalo** entre ondas.
4. Chamar a onda cedo continua dando bônus; sem chamar, ela começa sozinha. O ataque de artilharia continua.
5. Vence quem sobrevive à última onda com a base de pé. Perde quando a integridade da base chega a zero.

## Campo
- Grade de **25 x 19** casas (ímpar, para centralizar), base de **3 x 3** no centro, quatro tocas, uma na casa do
  meio de cada borda.
- Algumas rochas fixas criam gargalos naturais. Qualquer outra casa livre aceita construção, menos a faixa de 2 casas
  em volta de cada toca e casas com inseto em cima.
- Os depósitos de munição (+30% de dano) continuam, em poucas casas perto da base.
- Câmera enquadra o campo todo, com o mesmo zoom, arrasto e câmera livre; zoom máximo maior se os insetos ficarem
  pequenos no celular.

## Início da partida (escolhido: muro pronto e fraco)
- Perímetro quadrado de **11 x 11** casas em volta da base, como na imagem.
- Em cada lado, um **portão** de 3 casas, mais fraco que a muralha; em cada canto, um **posto de vigia** sem arma.
- Portões e postos contam como muralha (vida, reparo). Não há tropas, então os portões não abrem.
- O muro inicial tem pouca vida e vendê-lo não devolve créditos.
- O jogador reforça (muralha nova no lugar da inicial), acrescenta torres e tapa as brechas.

## Estruturas
| Estrutura | Papel |
| --- | --- |
| Muralha (nova, 1 casa, barata) | bloqueia e aguenta dano; segmentos vizinhos se unem; um só nível |
| As cinco torres | mesmos papéis e níveis; agora têm vida e podem ser destruídas |
| Base | tem integridade; insetos encostados a atacam continuamente |

- Estrutura destruída vira entulho, que **ocupa a casa até o intervalo** (não bloqueia insetos). Não se constrói a
  menos de 1,5 casa de um inseto. Assim não dá para repor muralha no meio do ataque para fugir do reparo.
- Reparo: botão único "reparar tudo" e reparo individual, com custo proporcional ao dano.
- Venda devolve 70% do investido, proporcional à vida restante.
- Atalho 6 e sexto cartão para a muralha. Com a muralha selecionada, **arrastar desenha uma fileira** no computador e
  no toque, já na etapa 1; mover a câmera passa para botão direito ou WASD (computador) e dois dedos (toque).
  No toque, a fileira aparece como prévia e um único "Deploy" confirma; a muralha continua selecionada.

## Enxame
- Cada inseto segue um mapa de distâncias até a base. Casa ocupada **não é proibida**: custa mais conforme a vida da
  estrutura. Se o desvio for curto, contornam; se for longo, **roem a estrutura** mais barata e abrem brecha. Assim,
  fechar tudo nunca trava o ataque.
- **Funil curto (escolhido):** o desvio só compensa enquanto for curto (ponto de partida: até cerca de 8 casas a mais
  em relação a atravessar uma muralha inteira; ajustado jogando). Num corredor longo, o enxame rói a parede.
- Não passam na diagonal entre duas estruturas encostadas.
- Insetos se empurram de leve para não empilhar no mesmo ponto.

| Inseto | Papel no Cerco |
| --- | --- |
| Scout | rápido, aproveita a primeira brecha |
| Strider | linha de frente |
| Hatchling | massa numerosa |
| Bulwark | arrombador: dano alto em muralhas; ataca também torres encostadas no caminho |
| Flyer | passa por cima das muralhas, em linha reta |
| Queen | destrói estruturas em volta e solta filhotes |

Os demais insetos atacam apenas o que bloqueia o caminho e a base.

- Torres: o alvo "First" passa a ser o mais perto da base. Granadas e projétil perfurante miram à frente pela
  velocidade do alvo. Disparos passam por cima das muralhas. O Cryo continua reduzindo velocidade (e ataque).

## Ondas e dificuldade
- A primeira onda espera o jogador. O intervalo começa quando não resta inseto vivo, dura **30 s** e a onda começa
  sozinha ao fim dele. Chamar cedo só vale **durante o intervalo** (não há ondas sobrepostas).
- Primeira versão com **10 ondas**, começando em um lado e terminando nos quatro, com a Rainha na 5 e na 10.
- Tamanho cresce de cerca de 30 a 300 insetos por onda, com **até 200 vivos ao mesmo tempo** (o excedente espera na
  toca). A regra é igual em todos os aparelhos.
- Vida e recompensa próprias deste modo; o balanceamento da trilha não muda.
- Metas iguais às aprovadas: Cadet, o iniciante vence com algumas perdas; Commander, o casual vence cerca de metade;
  Ace, só jogo muito bom vence. Construir nada perde; só muralha perde.

## Leitura e desempenho
- Terceiro nível de detalhe dos insetos, bem leve, com patas ainda em movimento. (Previsto no Blender; na etapa 2
  passou a ser reduzido ao carregar o jogo, com meshoptimizer, porque a redução no Blender não chegava a poucas
  centenas de triângulos.) Capacidade de desenho sobe de 96 para o necessário.
- Barra de vida só em insetos grandes e em estruturas danificadas; créditos ganhos aparecem somados, não um aviso por
  morte; sons de morte e impacto limitados por segundo.
- Dano em muralha visível em três estados; borda da tela avisa o lado que está sendo rompido.
- Meta nesta máquina com 200 insetos: quadro mediano até 20 ms no computador e no celular simulado, até 600 mil
  triângulos no computador e 300 mil no celular. Se não couber: primeiro reduzir o limite de vivos até o **piso de
  150**; abaixo disso, quem cede é o visual no celular (detalhe e sombras). O celular real só será medido por você.

## Arte
- **Base:** modelo do Meshy (`art/meshy/base-source.glb`, 13.307 triângulos, tarefa em `art/meshy/base-tasks.json`),
  ajustado à área 3 x 3, com texturas comprimidas e janelas âmbar acesas.
- **Muralha, portões e postos:** modelados no código seguindo a imagem (concreto escuro, passarela gradeada,
  guarda-corpo, chapas enferrujadas nos danos), em peças repetíveis e leves.
- Tocas e deserto atuais.

## Entrega em etapas
Cada etapa é jogável e passa pelos testes antes da próxima.
1. **Núcleo jogável**: campo, muralhas, navegação, ataque às estruturas, ondas por lados. Visual simples.
   Parada para você jogar e corrigir o rumo.
2. **Enxame grande**: modelos leves, limite de 200, desempenho medido.
3. **Acabamento**: base, muralhas, avisos, efeitos, som e interface no celular.
4. **Balanceamento e versão final**: jogadores simulados do Cerco, metas, bateria completa nos dois modos.

## Verificação
Testes de regra para navegação (contornar, romper, voar), dano e reparo, direções das ondas e determinismo; partida
automática com mouse e teclado; capturas e medidas de desempenho no computador e no celular simulado; testes atuais do
modo de trilha sem mudança de expectativa.

## Fica a critério de quem construir
Custos, vidas, danos e composição exata das ondas (ajustados na etapa 4), formato das rochas, algoritmo de afastamento
entre insetos e organização dos arquivos.
