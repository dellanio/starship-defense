# Vegetação alienígena exuberante para um jogo 3D visto de cima (planeta Hadra)

Contexto do projeto (lido em `docs/superpowers/specs/2026-12-01-campanha-design.md`): fases 6 a 10 são 6 Pântano Ácido (Cerco, névoa verde-oliva, estação meio afundada, "poças que ninguém atravessa"), 7 Planalto de Gelo (Trilha, duas trilhas), 8 Cidade Caída (Cerco, chuva à noite, ruínas), 9 Campos de Cinza (Trilha curta, cinzas, fendas de lava), 10 Ninho-Mãe (Cerco, caverna viva, brilho âmbar). A fase 5 já é "Bosque de Fungos" (penumbra, fungos altos de brilho fraco, esporos), então um bioma vegetal novo precisa se diferenciar dele. Câmera da Trilha a cerca de 38°; Cerco com câmera própria.

## 1. O que a astrobiologia diz sobre a cor das plantas em outros mundos, e quais cores mantêm os insetos legíveis?

### Takeaway
A cor da vegetação depende do espectro da estrela e da atmosfera: estrelas F (mais quentes) puxam a absorção para o azul (plantas que refletem laranja/amarelo ou um verde azulado, conforme a fonte), estrelas G/K preferem absorver no vermelho (aparência parecida com a da Terra) e anãs M podem gerar plantas escuras, quase pretas. Para Hadra, isso dá licença científica para uma paleta fora do verde puro; mas, como os insetos são marrom/âmbar/roxo, a vegetação deve ficar em matizes frios (verde-azulado, sálvia, prata, azul-acinzentado) e em um degrau de valor diferente, evitando o roxo "retinal" e o âmbar-laranja das estrelas F.

### Cited Findings
- Kiang e colegas (NASA GISS, 2007, revista Astrobiology) partiram de um levantamento da fotossíntese na Terra para prever limites em outros planetas; a cor de superfície depende da luz da estrela e do ar — [Nature news 2007](https://www.nature.com/news/2007/070409/full/news070409-7.html); [arXiv astro-ph/0701382](https://arxiv.org/abs/astro-ph/0701382)
- Release da NASA: "Green, yellow or even red-dominant plants may live on extra-solar planets"; a fotossíntese dominante poderia até ser no infravermelho. Estrelas F dão mais luz azul; K, mais luz vermelha; M, muito menos luz visível e muito mais infravermelho — [NASA news release](https://www.nasa.gov/news-release/nasa-nasa-predicts-non-green-plants-on-other-planets/)
- Artigo de Kiang na Scientific American: estrela F tem pico de luz na superfície no azul (~451 nm); plantas poderiam ser parecidas com as da Terra mas tingidas de azul, filtrando o excesso de azul com um pigmento tipo antocianina ou colhendo só o azul e refletindo o resto. Estrela K: pico ~667 nm, plantas parecidas com as terrestres. Estrela M: pigmentos captando todo o visível e o infravermelho; "With little light reflected, plants might even look black to our eyes" — [The Color of Plants on Other Worlds, Scientific American](https://www.scientificamerican.com/article/the-color-of-plants-on-other-worlds/)
- Outra matéria da Scientific American atribui a Kiang plantas "predominantemente laranja" em planetas de estrelas F, e pretas em anãs M — [Local Color: Plants under Alien Suns Could Come in a Variety of Hues](https://www.scientificamerican.com/article/local-color-plants-under-alien-suns-come-in-variety-of-hues/). **Conflito:** a mesma pesquisa é descrita como "azulada" (absorção no azul com antocianina) e "laranja" (refletindo o que não absorve) para estrelas F. Ambas são leituras possíveis de "absorve no azul"; não é dado consolidado.
- Uma matéria de 2007 relata que Kiang acha improvável que plantas sejam azuis, em qualquer ambiente planetário — resumo da busca sobre [Nature news 2007](https://www.nature.com/news/2007/070409/full/news070409-7.html) (não li o texto inteiro; contradiz em parte a hipótese "azulada" acima).
- Por que plantas absorvem onde absorvem: a fotossíntese depende da energia e do número de fótons; plantas terrestres usam o azul pela energia e o vermelho pela abundância, e o verde não oferece nenhum dos dois, por isso é refletido. Debaixo d'água, a vida se estratifica por pigmento (ficobilinas captam verde/amarelo; bacterioclorofilas, vermelho distante e infravermelho); plantas de sombra sob o dossel poderiam usar pigmentos diferentes dos do topo; antocianina funciona como protetor solar — [Scientific American](https://www.scientificamerican.com/article/the-color-of-plants-on-other-worlds/)
- Lehmer, Catling, Parenteau, Kiang e Hoehler (2021): picos ótimos de absorção modelados — F2V ~468–476 nm (azul); G2V ~644–672 nm; K2V ~675–746 nm; M1V ~753 nm; M5V ~987–1.050 nm (infravermelho próximo). O artigo não diz que cor a planta teria para um humano; o "red edge" refletido ficaria do lado de comprimento de onda maior que o pico. O modelo ignora estrutura celular, de dossel e de folha — [Lehmer et al. 2021, Frontiers in Astronomy and Space Sciences](https://www.frontiersin.org/articles/10.3389/fspas.2021.689441/full)
- Hipótese "Terra Roxa" (DasSarma e Schwieterman, 2018): vida baseada em retinal teria precedido a clorofila; o retinal absorve verde e amarelo, então essa vida pareceria roxa; o próprio DasSarma chama a ideia de pouco mais que especulação — [arXiv 1810.05150](https://arxiv.org/pdf/1810.05150); [NASA Astrobiology](https://astrobiology.nasa.gov/news/was-life-on-the-early-earth-purple/)
- Bactérias fotossintéticas de águas profundas parecem roxas e usam infravermelho; musgos e liquens usam mais o azul do visível; há plantas vasculares vermelhas de sombra na Terra — [Local Color, Scientific American](https://www.scientificamerican.com/article/local-color-plants-under-alien-suns-come-in-variety-of-hues/)
- Regra de art direction coerente com isso: escolher primeiro o sistema de cor de base (se a "clorofila" é vermelha, toda a vegetação vive nesse espectro, variando o tom pela concentração) e depois quebrar a paleta só com detalhes pequenos — Planet Nomads, [Game Developer](https://www.gamedeveloper.com/production/creating-biomes-for-a-sci-fi-sandbox-game-interview-with-planet-nomads-art-director)
- Legibilidade em vista de cima: dar o maior contraste local a jogador, telegrafias de inimigo e objetivos; manter a massa de folhagem um degrau de valor abaixo das silhuetas dos personagens e o chão um degrau mais plano ainda; reduzir a saturação nas áreas densas; reservar cores de alerta e mantê-las fora da folhagem passiva; ordem de correção: valor, depois saturação por densidade, depois conflito de matiz, depois ruído de material — [GamineAI, stylized foliage readability in top-down games](https://gamineai.com/blog/stylized-foliage-readability-top-down-games-color-script-rules-hold-up-motion-2026)

### Inferências
- Hadra não tem tipo estelar definido no spec. Duas leituras "científicas" servem ao projeto sem copiar ninguém:
  - **Estrela K (laranja) + pigmento tipo ficobilina/antocianina:** luz quente e dourada; plantas absorvem vermelho e refletem verde-azulado/sálvia, com face inferior das folhas vinho escuro (protetor). O céu quente ilumina, a folha fria contrasta: bom para insetos âmbar/marrom.
  - **Anã M:** plantas quase pretas, de verde-garrafa a carvão-azulado, com brilho de cera nas bordas. Excelente fundo escuro para insetos âmbar, mas o marrom escuro dos insetos se perde; exigiria contorno/emissivo leve neles. Usar só em uma fase (ex.: "noite" da Cidade Caída).
- Cores a evitar na vegetação de massa: roxo e magenta (conflito direto com insetos roxos e com a hipótese retinal, que puxaria para o roxo), âmbar/laranja/ocre (insetos e o brilho âmbar do Ninho-Mãe), marrom de tronco em grandes áreas (insetos marrons). Também evitar verde-oliva saturado como massa, para não engolir as torres e soldados do destacamento (paleta militar oliva).
- Cores seguras como massa: verde-azulado acinzentado (teal dessaturado), sálvia/prata, azul-ardósia, verde-garrafa escuro, branco-osso/creme para formas cristalinas. Acentos raros: vinho escuro (lado de baixo de folhas), creme-pérola (flores, esporos), um ciano muito dessaturado para o brilho suave.
- Regra prática de valor: oliva militar ≈ valor médio; insetos ≈ médio a médio-claro (âmbar) e médio-escuro (marrom/roxo). Então a folhagem de massa deve ser **mais escura e mais fria** (dossel e arbustos) e o chão de forração **mais claro e dessaturado** (musgo prateado), para que tanto o marrom quanto o âmbar recortem.

### Gaps
- Não consegui ler o texto completo dos artigos de 2007 na Astrobiology (Kiang et al., partes I e II); as cores por tipo de estrela acima vêm de reportagens e do artigo de divulgação da própria Kiang.
- Nenhuma fonte traz teste de legibilidade de inimigos marrom/roxo contra vegetação teal; a recomendação de matiz/valor é inferência a partir das regras gerais de legibilidade.

## 2. Que princípios de forma e de camadas os artistas usam para flora alienígena crível?

### Takeaway
Credibilidade vem de função antes de forma (cada estrutura "se justifica" por luz, água, vento, competição), de partir do familiar para o estranho, e de construir de cima para baixo: primeiro os gigantes e o dossel, depois arbustos, depois forração, com densidade irregular (aglomerado e clareira) e com o espaço vazio tratado como elemento.

### Cited Findings
- Na evolução especulativa, forma segue função: o "nasório" dos rinogrados de Gerolf Steiner varia entre espécies como os bicos dos tentilhões de Darwin; o "guia de campo de plantas imaginárias" de Leo Lionni (Parallel Botany) é marco do subgênero vegetal; muita obra amadora perde credibilidade por falta de base biológica — [Speculative evolution, Wikipedia](https://en.wikipedia.com/wiki/Speculative_biology)
- Formas e hábitos parecidos evoluíram de maneira convergente na Terra, então em planetas parecidos com a Terra se espera "plantas" com formas amplamente familiares — [World Economic Forum / The Conversation](https://www.weforum.org/stories/2016/08/what-would-alien-life-look-like-evolution-could-offer-a-clue/)
- Planet Nomads: tratar o bioma como organismo vivo, partir do clima (que é mais que temperatura), considerar a competição (na selva as plantas brigam por espaço), desenhar transições entre biomas; começar com biomas mais familiares para não afastar o jogador e ir para os radicais depois; começar pelos elementos mais proeminentes (árvores grandes) e descer para árvores menores, arbustos e plantas; o formato da folha sozinho muda muito o visual — [Game Developer](https://www.gamedeveloper.com/production/creating-biomes-for-a-sci-fi-sandbox-game-interview-with-planet-nomads-art-director)
- Linguagem de forma emocional (Jeremy Huxley, Naughty Dog): formas arredondadas, de folha larga e saudáveis acalmam; formas finas, pontudas, tortas ou caóticas criam tensão; os vazios entre plantas importam tanto quanto as plantas; densidade alta sugere medo/claustrofobia, uma planta sozinha sugere desespero ou, se nasce depois da destruição, esperança; ir do aberto ao denso sinaliza jornada difícil, o inverso, alívio — [80.lv, 3 ways to create vegetation that supports narratives](https://80.lv/articles/3-ways-to-create-vegetation-that-supports-narratives/)
- Uma artista de vegetação alienígena usou plantas marinhas como modelo para que a folhagem não ficasse estranha demais (e usou neons inspirados em synthwave, o que este projeto evita) — [80.lv, extraterrestrial vegetation in 3D scenes](https://80.lv/articles/extraterrestrial-vegetation-in-3d-scenes/)
- Outra artista de savana alienígena checava luz e composição alternando a tela para preto e branco e usava regra dos terços — [80.lv, setting up vegetation for alien island](https://80.lv/articles/setting-up-vegetation-for-alien-island-in-3d/)
- Não espalhar folhagem por igual: aglomerar com coragem e deixar outras partes quase vazias — [Game Developer, art tips for building forests](https://www.gamedeveloper.com/art/art-tips-for-building-forests)
- Deixar respiro; montar camadas de profundidade antes dos props ("se você não consegue nomear a camada de um prop, ele provavelmente não precisa estar lá"); problema de ponto focal costuma vir de props de alto contraste demais em volta do herói — [GamineAI, foliage and set dressing](https://gamineai.com/courses/build-stylized-3d-environment-art-blender/lessons/lesson-8-foliage-and-set-dressing-blender)
- Firewatch (Jane Ng, GDC): poucos módulos fortes, muito instanciados — "se 23 árvores bastam, não faça 25" — resumo de busca sobre [PC Gamer](https://www.pcgamer.com/why-less-is-more-when-it-comes-to-firewatchs-beautiful-trees/) (não consegui ler o corpo do artigo)
- Formas estilizadas montadas a partir de primitivas (esferas alongadas, meias esferas) até uma macroforma simplificada — [80.lv, vegetation study crafting stylized foliage](https://80.lv/articles/vegetation-study-crafting-stylized-foliage-from-scratch)

### Inferências (repertório de formas para Hadra, cada uma com uma "razão biológica")
- **Leques e frondes** (folhas em leque que giram para a estrela; enrolam como samambaia jovem quando o enxame passa): forma redonda e larga = calma; silhueta lida bem de cima como estrela/roseta.
- **Colônias de tubos** (feixes de tubos ocos como órgãos de cano, que respiram gás do pântano; bocas abertas para cima): de cima viram anéis concêntricos, motivo gráfico forte e distinto de inseto.
- **Fungos gigantes**: já usados na fase 5; reaproveitar só como eco (chapéus mortos, cinzentos), não como protagonista.
- **Plantas cristalinas/coralinas** (esqueleto mineral de sílica, como esponjas de vidro; acumulam sal ou gelo): branco-osso, azul-gelo; boas para a fase 7 ou como "ossos" de dossel.
- **Esporos flutuantes / balões** (bexigas de gás que carregam sementes; flutuam presas por um fio): dão verticalidade e movimento sem ocupar o chão.
- **Tapetes de forração** (musgo prateado, liquens em mosaico hexagonal, "grama" de filamentos que se deita com o vento): textura de chão, nunca obstáculo.
- **Camadas** (de cima para baixo, como Planet Nomads): gigantes/landmark (1 a 3 por mapa) → dossel (massas escuras, nas bordas) → arbustos (aglomerados, moldura de caminho) → forração (chão inteiro, baixa amplitude). Em vista de cima a câmera vê primeiro o dossel, então ele deve ficar fora do campo de jogo, e a forração é a camada que "conta" o bioma no espaço jogável.
- Linguagem de forma por intenção: o bioma "encantador" usa formas arredondadas e largas; perto do ninho ou de zonas infestadas, as mesmas espécies ficam finas, secas e pontudas (corrompidas pelo enxame) — conta a história sem texto.

### Gaps
- Não encontrei uma palestra de GDC específica sobre linguagem de forma de flora alienígena; os princípios vêm de entrevistas, artigos de 80.lv e da literatura de evolução especulativa.
- Não li resumos de livros específicos de biologia especulativa sobre plantas (ex.: Parallel Botany) além da menção na Wikipedia.

## 3. O que cria sensação de encantamento num ambiente vegetal visto à distância?

### Takeaway
Encantamento vem de contraste de escala (algo de tamanho conhecido ao lado de algo enorme), perspectiva atmosférica (névoa que esfria e dessatura o distante), luz que atravessa (feixes de luz e folhas translúcidas contra a luz), movimento coerente (um único vento move grama, arbustos, árvores e partículas) e pequenas partículas vivas (pólen, sementes). Nada disso precisa de neon.

### Cited Findings
- Escala: colocar um objeto de tamanho conhecido (pessoa, veículo) como régua; um elemento grande ao fundo sob névoa parece enorme; repetir um elemento em profundidade para ele diminuir com a distância — resumos de [3D Artist substack, Creating Vast Landscapes in 3D](https://3dartist.substack.com/p/creating-vast-landscapes-in-3d) e [80.lv, simple stylized environment scale and mood](https://80.lv/articles/simple-stylized-environment-scale-and-mood/) (heurísticas de praticantes, não estudos)
- Perspectiva atmosférica: o distante perde detalhe, saturação e contraste e esfria; a névoa deve esconder parte do fundo mantendo contraste suficiente — [3D Artist substack](https://3dartist.substack.com/p/creating-vast-landscapes-in-3d); [Creative Bloq](https://www.creativebloq.com/3d/these-blender-environment-art-tricks-make-scenes-feel-instantly-more-cinematic)
- Feixes de luz (god rays) são tratados como parte do mesmo kit que a perspectiva aérea, para dar vida e escala a cenas externas — [Creative Bloq](https://www.creativebloq.com/3d/these-blender-environment-art-tricks-make-scenes-feel-instantly-more-cinematic)
- Awe como resposta à vastidão: não é o tamanho em si, mas o quanto algo excede o que já sentimos ou entendemos — [National Gallery of Art](https://www.nga.gov/stories/articles/how-three-artists-invite-you-contemplate-enormity-world-awe)
- Folhas contra a luz: a receita comum é shader de dois lados, um termo de luz de costas guiado por mapa de espessura/transmitância e um realce dependente da visão quando se olha através da folhagem para a luz — [Unreal Forums, foliage lighting](https://forums.unrealengine.com/t/foliage-lighting/11452); [nedmakesgames, translucent foliage shader](https://nedmakesgames.github.io/blog/foliage-shader-graph); [Habel et al. 2007](https://cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT); no Blender Eevee Next a translucidez antiga sumiu e o contorno sugerido é aumentar o peso de subsurface — [80.lv](https://80.lv/articles/how-to-fake-translucency-in-eevee-for-vegetation-rendering)
- Ghost of Tsushima: plantas rigadas com juntas que respondem ao vento local; o mesmo ruído de rajada mais grosso nas árvores, arbustos e grama faz tudo combinar; cordas, tecidos e partículas usam a mesma entrada de vento; a folhagem reage também a passos dos personagens; ao longe a folhagem é trocada por uma textura pintada — [PlayStation Blog](https://blog.playstation.com/?p=345372); palestras: [Procedural Grass in Ghost of Tsushima, GDC Vault](https://gdcvault.com/play/1027214/contactUs) e [Blowing from the West, GDC Vault](https://gdcvault.com/play/1027350/Blowing-from-the-West-Simulating)
- Movimento e legibilidade: evitar cintilação de albedo/especular na folhagem animada, porque cria falsos sinais de movimento que competem com inimigos; julgar legibilidade em movimento (gravar 20–30 s, ver a 1x e 0,5x) e com o pós-processamento final — [GamineAI](https://gamineai.com/blog/stylized-foliage-readability-top-down-games-color-script-rules-hold-up-motion-2026)

### Inferências (para câmera alta, sem neon)
- Em vista de cima a "distância" é curta; o encantamento vem de **profundidade vertical** e **bordas**: gigantes cujo topo sai do quadro ou cujo sombra cruza o mapa; dossel desfocado/escurecido em primeiro plano nas bordas (moldura); névoa baixa entre camadas.
- **Contraste de escala**: os soldados e as torres (tamanho conhecido) ao lado de um landmark vegetal dezenas de vezes maior; repetir o gigante em versões menores mais longe.
- **Luz**: feixes inclinados atravessando aberturas do dossel e caindo em clareiras (que são justamente as áreas de construção, guiando o olho para a jogabilidade); translucidez em leques e frondes contra o sol baixo (borda acesa em verde-água/creme).
- **Partículas**: pólen creme, sementes-paraquedas, esporos lentos; densidade baixa, tamanho pequeno, cor fora da paleta dos insetos e dos efeitos de dano (nada âmbar/laranja que pareça faísca ou projétil).
- **Água**: espelhos d'água refletindo o céu e o dossel duplicam a verticalidade; ondulações por insetos que passam viram telegrafia gratuita.
- **Brilho contido**: no máximo um brilho suave e frio (creme ou ciano bem dessaturado) em estruturas pontuais (pontas de tubos, cápsulas de sementes), pulsando devagar; nunca contornos neon nem massas emissivas.
- **Movimento em três níveis**: (a) sway de vento global por vertex shader, com uma só rajada que varre o mapa; (b) "respiração" lenta de colônias de tubos/bexigas (escala 1–3%, período de vários segundos, fora de fase); (c) reação local: frondes se fecham quando um inseto passa perto ou com a onda de choque de explosões, e se reabrem depois — dá vida e serve de pista de onde o enxame está.

### Gaps
- As fontes sobre escala e god rays são tutoriais e fóruns, não estudos; não achei nenhuma análise específica de "awe" em câmeras de jogo vistas de cima.
- O número de lâminas/ms atribuído a Ghost of Tsushima por blogs não foi verificado e não foi usado.

## 4. Como manter a vegetação fora do espaço de jogo (plataformas, estradas, muros) e ainda emoldurá-lo?

### Takeaway
A vegetação de volume (dossel, gigantes, arbustos altos) vai para as bordas e para o que é inutilizável no mapa (poças, encostas, fora do quadro); o espaço jogável recebe só forração baixa, mais clara e dessaturada, com bordas suaves; a colocação deve ser checada na câmera real, em movimento, com o pós-processamento final.

### Cited Findings
- Diretrizes de um level designer para shooter: tirar galhos da zona de máxima legibilidade e manter troncos limpos na altura do jogador; isso reduziu ruído visual, melhorou a visibilidade dos inimigos e diminuiu ajustes de gameplay — [80.lv, level design tips for placing vegetation in fast paced multiplayer shooters](https://80.lv/articles/level-design-tips-for-placing-vegetation-in-fast-paced-multiplayer-shooters)
- Em vista de cima a folhagem é elemento de gameplay; passes de folhagem costumam ser julgados por "beauty shots" e não pela altura de câmera, velocidade do jogador, telegrafias e HUD; quando folhas, grama, props e inimigos têm valores e saturação parecidos, o jogador deixa de ler o espaço de combate; bordas da folhagem mais suaves que as do terreno, para os limites de caminho ficarem claros; manter a cor da sombra consistente entre aglomerados — [GamineAI](https://gamineai.com/blog/stylized-foliage-readability-top-down-games-color-script-rules-hold-up-motion-2026)
- Ao longe, trocar folhagem por uma textura pintada (barato e mantém a forma) — [PlayStation Blog, Ghost of Tsushima](https://blog.playstation.com/?p=345372)
- Usar poucos módulos fortes e instanciar muito — resumo de busca sobre a palestra de Firewatch, [PC Gamer](https://www.pcgamer.com/why-less-is-more-when-it-comes-to-firewatchs-beautiful-trees/)

### Inferências (regras concretas para o projeto)
- **Máscara de exclusão** gerada dos dados da fase: caminho da Trilha + margem, plataformas de torre + raio, muros/portões e o campo de tiro de soldados no Cerco ficam com forração de altura ≈ 0 (só cor/textura e no máximo grama rasteira que se deita). Arbustos começam a uma margem fixa; dossel e gigantes só fora do campo ou sobre células marcadas como bloqueadas (poças da fase 6, fendas da fase 9).
- **Gradiente de altura em degraus**: forração (jogável) → arbustos baixos (borda do caminho, nunca cobrindo a linha de tiro) → arbustos altos/tubos → dossel/gigantes (fora do mapa ou em ilhas inacessíveis). De cima, isso forma uma "bacia" que emoldura o campo como um vinheta natural.
- **Oclusão**: em câmera de 38° o dossel do lado de baixo da tela (mais perto da câmera) é o que cobre o jogo; deixar a borda inferior com vegetação baixa e colocar os gigantes na borda superior/lateral, onde eles crescem "para longe".
- **Sem colisão com o inseto**: insetos andando por baixo de copas somem; nada com altura de dossel sobre caminhos. Se um gigante precisar cruzar o caminho (landmark), usar arco alto e esmaecer a copa (dither/fade) quando houver unidade embaixo.
- **Cor no espaço jogável**: forração prateada/sálvia clara e dessaturada (um degrau acima do valor dos insetos marrons e roxos, um degrau abaixo do âmbar realçado), sem padrão de alto contraste que imite pernas ou carapaças.
- **Orçamento**: o projeto já tem limite de texturas no perfil de celular (siege-perf); a vegetação deveria usar um atlas único por fase, instanciamento e LOD com cartões pintados nas bordas.

### Gaps
- Fontes específicas para jogos de tower defense em vista de cima são escassas; a regra de "bacia" e da borda inferior baixa é inferência a partir de guias de shooter e de top-down em geral.

## Conceitos para uma fase vegetal em Hadra (originais; sem copiar filme ou jogo)

Paleta base comum: massa vegetal fria e escura (verde-azulado acinzentado, verde-garrafa, azul-ardósia), forração clara e dessaturada (sálvia-prata), acentos raros (vinho escuro no verso das folhas, creme-pérola em flores/esporos). Insetos marrom/âmbar/roxo e destacamento oliva continuam sendo as únicas coisas quentes ou saturadas no campo.

### Conceito A — "Várzea dos Leques" (substitui o visual da fase 6, Pântano Ácido; Cerco)
- **História:** a estação de pesquisa meio afundada ficou no meio de uma várzea que a colônia chamava de jardim. Os cientistas descobriram que os leques se fecham quando o enxame se aproxima: o "ponto fraco" que estudaram começa por aí (o alerta vivo). Mantém "poças que ninguém atravessa" como água parada e funda.
- **Paleta:** água verde-garrafa quase preta (reflexo), leques verde-água acinzentado com borda creme translúcida, forração de musgo sálvia-prata nas ilhas de construção, verso das folhas vinho; névoa baixa cinza-perolada (troca a névoa verde-oliva, que competia com o oliva militar).
- **Planta-assinatura:** o **leque-sentinela**, folha em leque de 2 a 6 m sobre haste fina, que acompanha a luz e se fecha em tubo quando insetos passam por perto (reação local; reabre devagar). De cima, rosetas largas nas margens das poças.
- **Landmark:** uma **colônia de tubos** gigante, como um órgão de cano do tamanho de um prédio, encostada na estação afundada; respira devagar soltando bolhas na água e uma névoa fina pelas bocas.
- **Clima:** manhã úmida, sol baixo e quente da estrela atravessando a névoa em feixes inclinados sobre as ilhas de construção; garoa intermitente que enruga os espelhos d'água.

### Conceito B — "Estufas Rompidas" (variação da fase 8, Cidade Caída; Cerco)
- **História:** a vegetação nativa invadiu a cidade da colônia pelas estufas de pesquisa quebradas; a praça onde os sobreviventes esperam o transporte está tomada por um jardim que cresceu sem ninguém. Mostra o tempo passado desde o silêncio e dá esperança (vida no meio da ruína).
- **Paleta (noite de chuva):** ruínas cinza-concreto, dossel quase preto azulado (leitura "anã M": plantas escuras que absorvem tudo), forração prateada que pega o brilho dos postes, acentos creme-pérola; luz de postes fria e branca, nada de neon.
- **Planta-assinatura:** a **hera-de-vidro**, trepadeira coralina de esqueleto de sílica, branca-osso e semitranslúcida, cobrindo fachadas e muros; a chuva escorre por ela e ela acende de leve (creme) só onde a luz bate por trás.
- **Landmark:** uma **árvore-cúpula** que cresceu de dentro da estufa central e estourou o domo de vidro; a armação metálica ficou presa na copa, a 30–40 m, com feixes de luz dos holofotes do transporte atravessando a copa nas ondas finais.
- **Clima:** chuva noturna contínua, poças refletindo as luzes, rajadas que balançam a copa toda de uma vez; sementes-paraquedas descendo com a chuva.

### Conceito C — "Rebrota nas Cinzas" (variação da fase 9, Campos de Cinza; Trilha curta)
- **História:** a marcha até o ninho atravessa uma planície queimada pelas fendas de lava, mas a flora de Hadra é adaptada ao fogo: brotos e bexigas de sementes nascem na cinza quente. Quanto mais perto do ninho, mais a rebrota fica seca, fina e pontuda (o enxame drena o solo): a linguagem de forma conta a aproximação.
- **Paleta:** chão cinza-grafite e cinza-claro, rebrota verde-azulado pálido e sálvia (muito contraste de valor com o chão escuro, sem competir com o âmbar das fendas), bexigas de sementes creme-pérola; o único quente do cenário são as fendas de lava e os insetos.
- **Planta-assinatura:** a **bexiga-semente**, balão translúcido creme preso por um filamento, que infla com o calor das fendas e flutua alguns metros acima da cinza; de cima, pontos claros pairando com sombras nítidas no chão.
- **Landmark:** o **tronco-chaminé**, um gigante morto e oco, carbonizado, com 50 m, que ainda solta fumaça pelo topo; em volta da base, um anel perfeito de rebrota verde-azulada (a vida voltando) — o lugar onde a Trilha faz a curva.
- **Clima:** céu encoberto com aberturas por onde entram feixes de luz pálida; cinza caindo devagar como neve misturada às sementes; rajadas quentes que soltam as bexigas em revoada.

### Onde cabe na campanha
- O conceito A é o mais natural: a fase 6 já é um pântano e a névoa verde-oliva atual compete com a paleta militar; trocar pelo cinza-perolado com vegetação teal melhora a leitura e cria a fase "encantadora" do ato III antes do gelo (7) e da ruína (8).
- B e C podem ser variações de visual sem mudar mapa ou regras (o spec trata cenário como dado); C também ajuda a ligar o ato IV à ideia de vida voltando, contrastando com o Ninho-Mãe (10), que deve ser a única vegetação "doente" (orgânica, âmbar) do jogo.
- Para não repetir a fase 5 (Bosque de Fungos), nenhum dos três usa fungo como protagonista nem brilho como iluminação principal.

### Gaps dos conceitos
- O tipo de estrela de Hadra não está definido no spec; os conceitos assumem luz quente (tipo K) de dia e plantas escuras à noite, o que é escolha de arte, não dado.
- Não verifiquei custos de desempenho de translucidez, névoa volumétrica ou feixes de luz no motor do projeto (Three.js, perfil de celular); devem ser medidos antes.
