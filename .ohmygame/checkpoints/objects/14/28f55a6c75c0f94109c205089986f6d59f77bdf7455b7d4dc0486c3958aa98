# Starship Defense — direção de arte

Vale para esta mudança e para todo o resto da construção. Condução: `threejs-game-director`, com
`threejs-aaa-vfx-builder` para a balística.

## Ideia central

Uma linha de frente de infantaria contra um enxame: metal pintado e gasto de um lado, quitina e gosma do outro.
Tudo o que causa dano é **um objeto que sai de um cano, viaja e bate em algo**.

## Identidade própria (regra fixa)

- Nenhum nome, personagem, facção, uniforme, brasão, nave, fala ou desenho de criatura de filme, livro, série ou jogo
  existente. A referência é só o clima: infantaria contra insetos.
- Exceção decidida pelo usuário em 30/11/2026: o soldado segue fielmente a imagem enviada (capacete e fuzil que
  lembram o filme), e o jogo se chama Starship Defense. Rever antes de publicar. O restante da regra continua valendo.
- Não usar "Federação"/"Federation" nem nomes de espécies de outras obras. As referências enviadas servem para forma,
  material e cor; o texto e os emblemas delas não entram no jogo.
- Nomes: Sentinel, Cryo, Ricochet, Artillery, Piercer; Scout, Strider, Hatchling, Bulwark, Flyer, Queen.

## Paleta

| Papel | Cores |
| --- | --- |
| Equipamento | verde-oliva gasto, cinza-chumbo, latão |
| Fogo e impacto | âmbar e laranja, núcleo quase branco só por 1–3 quadros |
| Frio | branco e azul pálido, apenas na torre Cryo |
| Enxame | terrosos (oliva, marrom, osso, vinho), violeta no Flyer, olhos acesos |
| Gosma | verde ácido |
| Cenário (próximas etapas) | deserto ocre e ferrugem, céu escuro; interface verde-oliva |

Azul elétrico e rosa neon são do tema antigo e saem junto com o cenário.

## Balística

Proibido: feixes, raios, linhas contínuas entre a arma e o alvo, colunas de luz.
Cada disparo tem: clarão na boca do cano, projétil visível, rastro curto (menor que uma casa do tabuleiro) ou fumaça,
e um impacto físico (faíscas, estilhaços, terra ou gosma). O dano acontece quando o projétil chega.

| Torre | Projétil | Silhueta do efeito | Tempo |
| --- | --- | --- | --- |
| Sentinel | balas traçantes e cápsulas de latão ejetadas | rajada fina e reta | clarão 60 ms, voo rápido |
| Cryo | lascas de gelo borrifadas em volta | anel de estilhaços e névoa baixa | instantâneo no raio, névoa 0,6 s |
| Ricochet | um balote pesado que quica entre alvos | ziguezague feito pelo próprio balote | um salto de cada vez |
| Artillery | granada de aço em arco com fumaça | parábola e cratera | voo 0,85 s, terra e fumaça 1 s |
| Piercer | projétil longo que atravessa a fila | reta pesada, recuo grande | clarão forte, voo muito rápido |
| Ataque orbital | salva de bombas caindo | traços verticais que descem e explodem | marca 0,85 s, impacto |

## Leitura e desempenho

- A forma precisa ler sem bloom; o brilho fica só em clarões, traçantes e olhos.
- Efeitos não escondem insetos, barras de vida nem a área que o jogador está mirando.
- Escudo: em repouso, só um anel violeta segmentado no chão mostra quanto resta; a casca aparece apenas no instante
  em que é atingida. Nunca bolhas permanentes sobre o enxame.
- Todos os efeitos usam estoques fixos de objetos instanciados, sem alocação por quadro e com semente determinística.
- Celular: menos cápsulas, estilhaços e fumaça; orçamentos de `tests/visual.spec.ts` continuam valendo.

## Cenário: posto de fronteira no deserto

Noite num deserto de ferrugem. O tabuleiro é o chão: nada flutua, nada é neon.

| Elemento | Forma | Cor e luz |
| --- | --- | --- |
| Terreno | plano na área de jogo, dunas e pedras em volta, mesas no horizonte | ocre e ferrugem, escurecendo longe |
| Céu | poeira no horizonte, estrelas, duas luas | azul-negro em cima, marrom embaixo |
| Pista | trincheira de terra batida com bordas levantadas e marcas de garra | terra escura; setas pintadas, fracas; vermelho quando vaza |
| Posições | chapas de aço parafusadas com cantos oliva | mais escuras que a areia, para ler onde construir |
| Bônus de dano | depósito de munição | faixa âmbar |
| Entrada | toca: monte de terra, boca escura e espinhos de quitina | brilho verde fraco quando nasce um inseto |
| Objetivo | base: casamata de concreto, porta blindada, antena, muro e refletores | luz quente; alarme vermelho no vazamento |
| Luz | luar frio de contorno, luz principal quente e baixa | insetos precisam destacar da pista |

Sem texto, brasão ou arquitetura copiados de obra alguma. Custo: o cenário deve usar menos triângulos que o anterior.

## Cerco: o forte

| Elemento | Forma | Cor e luz |
| --- | --- | --- |
| Muralha | bloco de concreto com rodapé, contrafortes, passarela e guarda-corpo; une-se às vizinhas | concreto claro, grade chumbo |
| Muro inicial | o mesmo, gasto | tom ferrugem, para ler que é fraco |
| Portão | folhas de aço com travessas em X sob uma verga | ferrugem, lâmpada âmbar pequena |
| Posto de vigia | torre curta com plataforma, guarda-corpo e teto, sem arma | concreto e chumbo, lâmpada âmbar |
| Dano | chapas enferrujadas encostadas, peça escurecida e arriada; entulho ao cair | |
| Base | modelo do prédio de comando, janelas âmbar, farol de alarme vermelho | |
| Aviso de onda | três setas no chão saindo de cada toca ativa | âmbar no preparo, vermelho no combate |
| Soldado | modelo do Meshy, um terço maior que a escala para ler; pernas animadas no código | armadura oliva com um pouco de luz própria, anel âmbar no chão; fuzil com balas traçantes e cápsulas |

Alvenaria fosca: precisa se destacar da areia na câmera tática.

## Cenário das fases 4-10

Cada fase da campanha a partir da 4 tem visual próprio: um marco do Meshy e o resto em código (src/render/biomes/), só com cor de vértice (sem textura nova).
O tabuleiro ocupa quase toda a tela, então em cada fase o próprio chão também precisa mostrar o lugar (poças, placas, células, fendas).
Registro completo em docs/cenarios-ledger.md.

| Fase | Visual | Marco e o que define o lugar |
| --- | --- | --- |
| 4 Mine Seven (cerco) | anoitecer de mina: holofote frio, pontos âmbar só no alto, chão de rejeito com água parada | torre de poço sobre um poço abandonado; trilhos com vagonetas, guinchos, pilhas de rejeito |
| 5 Fungus Grove (Trilha) | meia-luz úmida cinza-esverdeada, sem sol; estrada cinza-ocre | galpões com fungos na porta; fungos gigantes em osso e ocre emoldurando o tabuleiro, esporos |
| 6 Acid Marsh (cerco) | manhã perolada sobre várzea alagada, lama com poças | estação meio afundada; leques-sentinela que se fecham diante do enxame, poças ácidas, musgo prata |
| 7 Ice Plateau (Trilha) | dia de vento branco-frio, as duas luas grandes; estrada de neve batida | antena gelada no alto; seracs que soltam vapor, sastrugi a favor do vento, neve soprada |
| 8 Fallen City (cerco) | noite de chuva sobre placas de praça arrancadas, poças | praça no alto à direita; cascas de prédio com vergalhão, entulho, flora de Hadra, risco do destroço orbital |
| 9 Ash Fields (Trilha) | encoberto cinza quente, sol laranja-pálido; estrada de cinza batida | tronco-chaminé queimado; fendas de lava vermelha só nas casas bloqueadas, basalto, rebrota pálida |
| 10 Mother Nest (cerco) | caverna sem céu, luz fria no alto, chão de células de resina | chaminé do ninho; paredes orgânicas com veios âmbar que respiram, fios pendurados, ovos |

Regras que valem para todas: nada alto entre a câmera e o tabuleiro (na Trilha a câmera de 38° só vê a borda de cima e os lados); o enxame âmbar
é a coisa mais quente do quadro; a lava é mais vermelha e escura que o âmbar dos insetos; nada roxo nem neon.

## Interface: painel de campanha

Chapas de metal pintado em verde-oliva, com cantos chanfrados, rebites e uma faixa de perigo nas janelas.

| Papel | Cor |
| --- | --- |
| Chapa | verde-oliva escuro, borda gasta mais clara |
| Texto | osso; secundário em oliva claro |
| Ação principal, seleção e foco | âmbar, com texto escuro |
| Créditos | dourado |
| Perigo | vermelho-alaranjado |
| Progresso e vitória | verde-claro |

Medidores segmentados para integridade e ondas; anel de recarga no ataque de artilharia. A cor de cada torre aparece
no ícone e no pé do cartão, igual ao anel pintado no tabuleiro. Alvos de toque com pelo menos 40 px. Sem fontes
baixadas, emblemas ou textos de outras obras.

