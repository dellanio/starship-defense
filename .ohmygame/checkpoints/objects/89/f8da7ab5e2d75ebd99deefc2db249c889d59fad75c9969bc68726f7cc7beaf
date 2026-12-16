# Starship Defense — campanha (projeto)

Data: 2026-12-01. Estado: revisado por um leitor independente; aguardando aprovação. Condução:
`threejs-game-director`.

## O que foi pedido e decidido
- Pedido do usuário: "uma campanha com 10 fases e 4 chefões em uma jornada, cada cenário com ambiente e história
  distintos".
- Decidido pelo usuário: a campanha **alterna os modos** Trilha (Lane) e Cerco (Siege). Usar o diretor Three.js.
- Todo o resto abaixo é **proposta minha**, para ele corrigir.

## Intenção
Transformar partidas soltas numa jornada (leitura minha do pedido): cada lugar novo obriga a pensar de outro jeito e
cada chefão é um susto que se aprende a vencer.

- **Ciclo:** ler o terreno e o aviso da onda, construir sob pressão, vencer a fase, ganhar uma ferramenta, avançar.
  Perdeu a base: repete só aquela fase.
- **Ritmo da jornada:** Trilha quando o destacamento está **em marcha** (defende uma passagem), Cerco quando **finca
  posição** (defende o comando por todos os lados).

## Objetivos
- Dez fases jogáveis em ordem, quatro chefões, quatro atos, começo e fim.
- Cada fase com cenário próprio, história própria e **uma decisão nova** para o jogador.
- Funcionar no computador e no celular dentro dos limites atuais de desempenho.

## Fora do escopo
Escolha de caminhos, loja, melhorias permanentes, créditos que passam de uma fase para outra, salvar no meio da fase,
dublagem, multijogador, torres ou insetos comuns novos.

## O que seria um fracasso
- Fases que parecem o mesmo mapa pintado de outra cor.
- Perder ou alterar a Trilha e o Cerco atuais, que continuam como **partida livre**.
- Inseto que não se destaca do chão, ou cenário que esconde o que acontece.
- Copiar nomes, criaturas ou cenas de obras existentes (vale `docs/art-direction.md`).

## Regras fixas
Identidade própria, só projéteis físicos, nada neon, interface verde-oliva com textos em inglês, simulação
determinística separada do desenho, chave de gravação `aegis-line:v1` sem apagar o que existe, nenhum crédito do Meshy
sem aprovação.

## Abordagens consideradas
| Opção | Troca |
| --- | --- |
| Todas no Cerco (era a minha recomendação) | Menos trabalho, usa muralhas e soldados em tudo; jeito de jogar mais repetido. |
| **Alternar os modos (escolhida pelo usuário)** | Mais variedade e os dois modos aproveitados; mapas, chefões e equilíbrio precisam funcionar de dois jeitos. |
| Todas na Trilha | Mapas mais simples; sem muralhas, soldados e câmera nova. |

## A jornada
Planeta Hadra. A colônia parou de responder e o destacamento segue o rastro do enxame até o ninho.

| Ato | Fase e modo | Cenário | História |
| --- | --- | --- | --- |
| I. O silêncio | 1. Estrada de Aurora — Trilha | Noite de ferrugem, duas luas, a trincheira atual | Desembarque. Ninguém atende no posto no fim da estrada. |
| | 2. Salinas Brancas — Cerco | Sol a pino, sal rachado, bomba d'água gigante | Sem a bomba não há água para seguir. A equipe está cercada. |
| | 3. Cânion do Eco — Trilha | Fim de tarde, paredões vermelhos, ponte caída | O rádio repete um pedido de socorro de dias atrás. |
| II. Embaixo | 4. Mina Sete — Cerco | Escuro, lampiões âmbar, trilhos e elevador | O diário dos mineiros: o chão se abriu por baixo. |
| | 5. Bosque de Fungos — Trilha | Penumbra, fungos altos de brilho fraco, esporos | Um berçário. O ataque é organizado. |
| III. Quem sobrou | 6. Pântano Ácido — Cerco | Névoa verde-oliva, estação meio afundada | Os cientistas, cercados, estudaram o ponto fraco. |
| | 7. Planalto de Gelo — Trilha | Nevasca, gelo azulado, antena de rádio | Só daqui a frota escuta. Dois caminhos sobem até a antena. |
| | 8. Cidade Caída — Cerco | Chuva à noite, ruínas, praça da colônia | Há sobreviventes. O transporte precisa de tempo. |
| IV. A origem | 9. Campos de Cinza — Trilha | Céu encoberto, cinzas, fendas de lava | A marcha até o ninho, sem retaguarda. |
| | 10. Ninho-Mãe — Cerco | Caverna viva, paredes orgânicas, brilho âmbar | Fechar o lugar de onde tudo sai. |

## O que cada fase ensina
"Dados" muda só mapa, ondas, economia e arsenal; "regra nova" pede código próprio. Arsenal e insetos são
acumulativos: o que apareceu continua nas fases seguintes, nos dois modos (muralha e soldados só existem no Cerco).

| Fase | Decisão nova | Inseto novo | Ganha | Ataque | Custo |
| --- | --- | --- | --- | --- | --- |
| 1 T | cobrir as curvas | Scout, Strider | Sentinel, ataque aéreo | uma trilha (a atual) | dados |
| 2 C | muralhar, reparar e criar o funil num campo sem rochas | — | muralha, reparo | N e S | dados |
| 3 T | concentrar fogo nas curvas fechadas | Hatchling | Cryo | trilha de curvas fechadas | **Aríete** |
| 4 C | reagir a uma toca que se abre mais perto, avisada uma onda antes | Bulwark | Artillery | 2 lados + toca nova | regra nova |
| 5 T | gastar fogo nos ovos ou nos insetos | — | Piercer | trilha longa | **Matriarca** |
| 6 C | defender com pouco chão livre (poças que ninguém atravessa) | — | soldados | 3 lados | dados |
| 7 T | dividir a defesa entre dois caminhos que se juntam | Flyer | Ricochet | duas trilhas | regra nova |
| 8 C | remendar um muro irregular e cheio de falhas | — | — | 4 lados | dados + **Ceifadora** |
| 9 T | escolher bem poucas posições numa trilha curta | — | — | trilha curta | dados |
| 10 C | fechar o forte a partir só dos portões e vencer a Rainha | — | — | 4 lados + tocas novas | **fúria da Rainha** |

- Cada fase tem de 5 a 8 ondas, com mapa, ondas, créditos iniciais e integridade próprios.
- A fase 10 começa com os quatro portões e os cantos, sem os trechos de muralha, para os soldados continuarem tendo
  por onde sair.
- Rejogar uma fase usa o arsenal daquela fase.

## Chefões
Todos se vencem com o que o jogador já tem naquela fase. Cada golpe avisa antes e abre uma janela para revidar. A
fase só é vencida com o chefão morto.

| Chefão | Aviso | Golpe | Janela de revide | Abaixo de metade da vida |
| --- | --- | --- | --- | --- |
| **Aríete** (fase 3, Trilha): besouro blindado | abaixa a cabeça por 2 s e o trecho até a próxima curva acende no chão | investe pela reta, muito mais rápido | bate no paredão da curva, fica tonto e sem blindagem | investidas com metade do intervalo |
| **Matriarca** (fase 5, Trilha) | o saco de ovos incha | para e deixa ovos à frente, perto da base; se eclodirem, soltam filhotes | parada e mole enquanto põe; ovos podem ser marcados | põe em dois trechos de uma vez |
| **Ceifadora** (fase 8, Cerco): voadora de lâminas | a sombra marca uma torre por 2 s | passa por cima do muro e destroça a torre | fica no chão alguns segundos, sem escudo | chama voadores |
| **Rainha** (fase 10, Cerco): a atual | rugido e chão tremendo | solta filhotes e derruba o que está em volta | cansada depois de cada ninhada | fica mais rápida e abre duas tocas |

### Regras das lutas
- **Chefão na base (Trilha):** ele não some. Fica ali batendo na integridade até morrer ou a base cair; torres e
  ataque aéreo continuam valendo. Na última reta o Aríete investe contra a própria base, causa dano, fica tonto (é a
  última janela) e depois passa a bater sem investir.
- **Ovos:** sem marca, as torres ignoram os ovos; o ataque aéreo e o dano em área os atingem. De mãos vazias, clicar
  ou tocar num ovo o marca: as torres que o alcançam atiram nele primeiro. Um ovo marcado por vez. É a escolha da fase:
  largar os insetos para destruir o ovo, ou não.
- **Ceifadora:** a torre marcada não pode ser vendida durante o aviso. Sem torre de pé, ela mergulha sobre o comando e
  pousa junto dele entre os ataques, então a luta sempre termina.
- **Entulho nas lutas de Cerco:** nas ondas dos chefões, o entulho some depois de 20 s e a casa volta a aceitar
  construção. Fora delas vale a regra atual.
- **Tocas da Rainha:** os dois lugares aparecem marcados no intervalo antes da última onda. Se ela cair abaixo de
  metade, abrem 10 s depois, soltam filhotes e fecham quando ela morre.

A Rainha da partida livre continua como hoje.

## Toca nova (fase 4)
- Abre sempre fora da muralha inicial, mais perto da base que as tocas das bordas.
- O lugar é marcado quando começa a onda anterior à que vai usá-la. Desde a marca, nada se constrói na casa dela nem
  nas oito vizinhas; o que já estiver ali pode ser vendido e, se ficar, desaba sem devolução quando ela abrir.
- Muralhar em volta, a uma casa de distância, é permitido.

## Progresso, telas e dificuldade
- Menu: **Campaign** em destaque; Lane e Siege continuam como partida livre.
- Mapa da jornada com as dez fases; uma fase abre quando a anterior é vencida, em qualquer dificuldade. Fases abertas
  podem ser rejogadas.
- Antes de cada fase, duas ou três linhas de história sobre uma imagem do próprio cenário; depois de cada chefão, um
  fechamento curto do ato; tela final. Tudo pode ser pulado.
- Medalhas por fase e dificuldade: 1 por vencer, 2 com metade da integridade, 3 com 80%.
- As três dificuldades atuais valem na campanha.

## Câmera
- Fases de Cerco usam a câmera do projeto `2026-12-01-camera-design.md`; onde ele fala da Rainha, vale para qualquer
  chefão. Aquele projeto vem **antes** da campanha.
- Fases de Trilha usam o ângulo baixo (cerca de 38°), reto, com o campo inteiro: medido entre 0,94 e 1,01 vez o
  tamanho de hoje nas três telas. A Trilha da partida livre fica como está.

## Arte e som
- Cada cenário define céu, horizonte e neblina, as três luzes, cores e textura do chão, silhueta do fundo, rochas,
  um marco grande, partículas de clima, aparência das tocas (e da trincheira, na Trilha) e um som ambiente.
  Como cada cenário pertence a um só modo, ele é montado uma vez.
- Cenários modelados em código, sem créditos. A luz e o cenário previstos como etapa 2 da câmera passam para cá.
- Chefões 1 a 3: modelos no Meshy animados em código; estimativa de 15 a 30 créditos cada pelo que já foi pago
  (saldo anotado 1612). Para cada um: imagem de referência (enviada pelo usuário ou gerada no Meshy, com o valor
  informado antes), aprovação do usuário, modelo.
- Enquanto o modelo não estiver aprovado, a fase pode ser jogada com um chefão provisório feito em código, mas a parte
  só conta como pronta com o modelo final.
- Som sintetizado como hoje (não há chaves de geração de áudio ou imagem 2D nesta máquina).

## Limites técnicos
| Cena mais pesada | Computador | Celular simulado |
| --- | --- | --- |
| Cerco, 200 insetos: limite de triângulos / chamadas | 600 mil / 300 | 300 mil / 160 |
| Cerco hoje (medição registrada em 2026-12-01) | 404 mil / 161 | 253 mil / 125 |
| Trilha: limite de triângulos / chamadas (`tests/visual.spec.ts`) | 750 mil / 300 | 300 mil / 160 |

No Cerco para celular sobram cerca de 47 mil triângulos: o cenário novo substitui o deserto sem custar mais que ele, e
o chefão tem versão leve.

Hoje os mapas (`src/sim/map.ts`, `src/sim/siege/map.ts`), as ondas e os portões lidos pelos soldados são constantes no
código, e a Trilha tem um só caminho. A primeira obra é a partida receber os dados de cada fase nos dois modos, com os
testes de repetição idêntica da Trilha (`tests/lane-regression.spec.ts`) passando sem mudança.

## Entrega em partes
Cada parte é jogável e passa pelos testes antes da próxima.
0. Câmera do Cerco.
1. Estrutura da campanha (fases como dados, mapa da jornada, história, progresso) e **fases 1 a 3 com o Aríete**, já
   com acabamento final, o que prova os dois modos. **Parada para o usuário jogar e corrigir o rumo.**
2. Fases 4 e 5, com a Matriarca.
3. Fases 6 a 8, com a Ceifadora.
4. Fases 9 e 10, Rainha, equilíbrio da jornada inteira e versão final.

## Como saber que ficou pronto
- Por fase, com jogadores simulados (os de `scripts/bots.ts` e `scripts/siege-bot.ts`, ampliados para os mapas e
  chefões): sem construir perde sempre; em Commander o jogo ótimo vence pelo menos 90% e o casual entre 30% e 80%; em
  Cadet o casual vence pelo menos 90%; em Ace o ótimo vence de 60% a 95% e o casual no máximo 20%.
- Cada chefão tem testes do aviso, do golpe, da janela de revide, da segunda metade e das regras da luta (chefão na
  base, ovo marcado, venda bloqueada, entulho que some, tocas que abrem e fecham).
- A campanha é vencível do começo ao fim por entrada real, e o progresso sobrevive a recarregar a página.
- Cada cenário passa nos limites de desempenho e na avaliação visual de dez categorias (nenhuma abaixo de 2, média de
  pelo menos 2,3).
- A partida livre continua passando nos testes atuais.
- Só o usuário verifica: se é divertido, quanto dura de verdade e como roda no celular dele.

## Riscos
1. Chefão gerado que não anima bem pode exigir nova tentativa e créditos.
2. Equilíbrio de dez fases nos dois modos é a parte mais demorada.
3. Dez cenários bem acabados é muito trabalho; o que não passar na avaliação é refeito antes de avançar.

## Fica a critério de quem construir
Formato dos mapas, composição das ondas, economia, vida e números dos chefões, organização dos arquivos, textos finais
em inglês a partir da tabela da jornada, desenho das telas dentro do estilo atual.
