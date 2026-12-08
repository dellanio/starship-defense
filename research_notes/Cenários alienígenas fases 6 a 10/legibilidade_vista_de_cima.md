# Legibilidade e beleza de cenários vistos de cima (estratégia, tower defense, isométrico)

Contexto do jogo: Three.js, câmera a ~38-60° do horizonte; modo "lane" (estrada com pads ao lado) e modo "siege" (base murada em grade, tocas nos quatro lados). Insetos marrom/âmbar/roxo, torres em metal verde-oliva militar. Inimigo sempre destacado do chão.

Aviso geral: as fontes encontradas são majoritariamente entrevistas, blogs de estúdio e resumos de palestras. **Quase nenhuma dá números** (faixas de valor, limites de saturação, % da tela). Os números que aparecem abaixo vêm marcados como fonte quando a fonte os dá; os demais estão em "Inferências" e devem ser tratados como pontos de partida a calibrar, não como regra publicada.

## 1. O que diretores de arte e palestras dizem sobre legibilidade x beleza em vista de cima/isométrica?

### Takeaway
Consenso forte: legibilidade vem primeiro e a beleza entra por cima dela. O método recorrente é (a) hierarquia explícita em camadas (UI > efeitos > personagens/unidades > ambiente), (b) estrutura de valores testada em escala de cinza antes de cor, (c) chão com faixa de valor estreita e mais escura que as unidades, e (d) silhueta como principal portador de informação.

### Cited Findings
- Diablo III (GDC 2012, Christian Lichtner): legibilidade foi "o princípio mais importante" da direção visual; a arte existe para facilitar a tarefa do jogador — [gameranx, GDC 2012: The Art of Diablo III](https://gameranx.com/features/id/5666/article/gdc-2012-the-art-of-diablo-iii/); palestra em [GDC Vault: The Art of Diablo](https://gdcvault.com/play/1015306/The-Art-of-Diablo)
- Diablo III separou "background environment, midground action, foreground UI" para que cada camada tenha foco; o fundo foi estilizado e escurecido ("dimmed"), personagens receberam iluminação de alto contraste; iterações iniciais eram "cluttered and indistinct" — [Game Developer, GDC 2012: Diablo III's art director shows off design process](https://gamedeveloper.com/design/gdc-2012-diablo-iii-s-art-director-shows-off-design-process)
- Diablo III: iluminação de palco com alto contraste, "baked", resolveu problemas de leitura de profundidade sob câmera isométrica — [Game Developer, mesma matéria](https://gamedeveloper.com/design/gdc-2012-diablo-iii-s-art-director-shows-off-design-process)
- Diablo III: estilo pintado evita texturas muito nítidas e linhas duras ("moving painting") — [gameranx](https://gameranx.com/updates/id/6411/article/blizzard-diablo-iii-has-a-timeless-stylized-aesthetic/)
- Blizzard: "Every artistic decision ... supports the gameplay"; o time listou as funções de gameplay a suportar antes de definir o estilo; princípios: silhuetas fortes, cor ousada, estilização sobre realismo — [80.lv, Blizzard Art Philosophy in Diablo III](https://80.lv/articles/blizzard-art-philosophy-in-diablo-iii/)
- League of Legends, atualização de Summoner's Rift (2014): Riot declarou controlar cor e nível de detalhe, "clamp value ranges" (limitar faixas de valor) e reduzir oclusão de personagens; hierarquia oficial: UI, depois efeitos, depois campeões/tropas/monstros, e por último o ambiente — [PCGamesN, many changes planned for Summoner's Rift](https://www.pcgamesn.com/league-legends/here-are-many-changes-riot-have-planned-league-legends-summoners-rift)
- Riot: o mapa deve "sit behind and frame them clearly" durante lutas; simplificar formas e valores; manter só informação útil e digerível; arte de ambiente guia o fluxo do jogador — [PCGamesN, how Riot's Summoner's Rift update is improving clarity](https://www.pcgamesn.com/how-riots-summoners-rift-update-is-improving-clarity-in-league-of-legends)
- Riot Art Edu: o ambiente pode ocupar até ~90% da tela; ele deve "solve for gameplay without breaking the game's fantasy"; áreas de combate x não combate e pontos de interesse são comunicados "through the environment alone" — [Riot Games, Environment Art](https://riotgames.com/en/artedu/environment-art)
- Em DOTA 2, heróis e unidades são as áreas mais claras e de maior contraste; o chão usa cinzas mais escuros e pouca diferença claro/escuro; teste: camada preta em modo Saturation para ver os valores; "Contrast draws attention, and if everything is drawing attention, nothing will" — [Icewyrm Games, Reducing Visual Confusion In Your Game](https://icewyrmgames.github.io/research/reducing-visual-confusion-in-your-game)
- Esquema inverso também funciona (Limbo: fundo claro, jogo escuro); o importante é planejar uma estrutura de valores por cena — [Icewyrm Games](https://icewyrmgames.github.io/research/reducing-visual-confusion-in-your-game)
- Dorfromantik: "Readability through value and then add atmosphere and emotion through hue and saturation"; tudo checado em escala de cinza; pergunta recorrente do estúdio: isto "is creating too much visual noise"? — [80.lv, How Dorfromantik expands its cozy world](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)
- Thronefall: "the silhouette of objects is the element that communicates the most information"; contorno em volta dos objetos e paleta muito limitada — [Game Developer, Thronefall](https://gamedeveloper.com/design/mastering-minimalism-and-layering-complexity-with-strategy-game-thronefall)
- Bad North: "The core value behind the art of Bad North is readability" — [Nintendo UK interview](https://www.nintendo.co.uk/News/2018/April/Interview-Taking-on-hordes-of-invading-Vikings-in-Bad-North-1368315.html)
- Ashes of the Singularity II (Oxide): tons neutros no terreno deixam unidades saltarem; cor e linguagem de forma separam tropas do "palco"; caminhos e gargalos legíveis "at a glance"; quando afastado, o detalhe do terreno não pode poluir nem esconder unidades; detalhe extra (rastros, poeira, chão queimado) aparece no zoom próximo — [PCGamesN, Ashes of the Singularity 2 environments](https://www.pcgamesn.com/ashes-of-the-singularity-2/environments)
- Tempest Rising: unidades vermelhas sobre campo de tom avermelhado ficavam difíceis de distinguir; a correção foi desenhar as cores do terreno para contrastar com as unidades (resumo de busca; corpo do artigo não pôde ser lido) — [Creative Bloq, Tempest Rising](https://www.creativebloq.com/3d/video-game-design/how-tempest-rising-uses-unreal-engine-5-to-channel-the-heart-of-90s-strategy-games-without-losing-its-soul)
- Tempest Tower (tower defense, câmera top-down, Half Past Yellow): materiais e shaders são "crucial for readability in our top-down perspective"; rampa de sombreamento com bandas duras nos inimigos e transição suave/baixo contraste nos elementos de fundo; máscaras de emissão em partes-chave; rim light via MatCap e Fresnel "regardless of the main light source"; texturas de fundo conferidas contra uma tabela de valores para que "the background never has too much attention-grabbing contrast" — [Unity Blog, Half Past Yellow on creating enemy visuals for Tempest Tower](https://unity.com/blog/half-past-yellow-creating-enemy-visuals-tempest-tower)
- Defense Grid: blocos angulosos e antigos para as torres x aparência "smooth bio-tech" dos atacantes, para diferenciar defesa e inimigo; o time cortou o número de torres e inimigos para não confundir — [Game Developer, How Defense Grid went from bleak to beautiful](https://www.gamedeveloper.com/pc/feature-how-i-defense-grid-i-went-from-bleak-to-beautiful)
- Disco Elysium: há "constant struggle with readability of shapes and detail" no isométrico; uma iteração de textura foi rejeitada por legibilidade — [Disco Elysium devblog, texturing game assets](https://discoelysium.com/devblog/2016/07/18/texturing-game-assets)
- Uncharted 4 (Teichmann): separar visualmente piso e paredes; regras visuais consistentes que o jogador aprende uma vez; "good playability should always be first" — [Game Developer, Uncharted 4 artist readability tips](https://gamedeveloper.com/design/-i-uncharted-4-i-artist-shares-tips-on-making-your-game-more-readable)
- Sable (GDC 2022): "Lighting is really important to readability and depth"; sombras projetadas sempre que possível para o jogador ler posição sobre a superfície — [Game Developer, How Shedworks refined the art of Sable](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability)

### Inferences
- Para este jogo, a hierarquia de Riot se traduz em: HUD > tiros/efeitos de torre > insetos > torres > estrada/pads > chão decorativo > borda. O chão deve ser a camada mais "calma".
- Insetos marrom/âmbar sobre chão de terra marrom é exatamente o caso "vermelho sobre vermelho" de Tempest Rising. Separar por **valor** (chão mais escuro e menos contrastado, ou nitidamente mais claro) e por **matiz** (chão puxando para frios/verde-acinzentado/azulado quando o inseto é âmbar) é obrigatório por fase.
- Ponto de partida numérico (não publicado; calibrar com teste em cinza): manter a textura do chão jogável numa faixa de luminância estreita (por exemplo, cerca de 15-20 pontos de L* entre o mais claro e o mais escuro do chão) e garantir que o inseto difira da média do chão em pelo menos ~20-25 pontos de L*, ou receba rim light que crie essa diferença na borda.
- Rim light/Fresnel nos insetos (como em Tempest Tower) é a ferramenta mais barata no Three.js para garantir leitura em qualquer bioma, independentemente da direção do sol.
- Contraste de forma entre torres (angulosas, militares) e insetos (orgânicos, arredondados) é o mesmo princípio de Defense Grid e já está a favor do projeto; o cenário não deve usar formas orgânicas arredondadas da mesma escala dos insetos no espaço de jogo.

### Gaps
- Nenhuma fonte acessada publica faixas numéricas de valor/saturação. O comunicado de Riot fala em "clamp value ranges" mas sem números.
- O guia de VFX de League (PDF) e o artigo completo de Tempest Rising não puderam ser lidos (redirecionamento/truncamento).
- O dev journal #6 de Ashes II (Stardock) devolveu 403; só foi usada a cobertura da PCGamesN.

## 2. Como cada bioma da campanha parece novo sem mudar a legibilidade?

### Takeaway
Os estúdios mudam paleta, luz, névoa e props por bioma, mas fixam as regras de legibilidade (estrutura de valores, contraste inimigo/fundo, silhueta) e **revalidam cada novo bioma** contra elas. Recolorir o mesmo kit por conjuntos de cor por bioma é um atalho comum.

### Cited Findings
- Tempest Tower: cada zona nova traz paleta e iluminação novas, e o desafio central é "keep our enemies visible and distinct against entirely new backdrops and lighting conditions"; paletas novas podem fazer inimigos "visually blend into the background", então cada textura nova passa pela tabela de valores; probe lighting leve integra inimigos ao ambiente — [Unity Blog, Tempest Tower](https://unity.com/blog/half-past-yellow-creating-enemy-visuals-tempest-tower)
- Dorfromantik: conjuntos de cor por bioma recolorem o mesmo asset (sem texturas únicas por variação); máximo de cinco canais de vertex color por asset para limitar ruído; paletas exigiram muita iteração porque biomas se confundiam; névoa "very subtle" varia por bioma; modo noturno é um conjunto de cor, não um novo relighting; uma luz principal com sombras levantadas — [80.lv, Dorfromantik](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)
- Sable: névoa ajustada por bioma/ambiente dá variedade e humor e serve de base para o ciclo dia/noite — [Game Developer, Sable](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability)
- Diablo III: esquemas de cor distintos por ambiente, amarrados a eventos da história, para o jogador associar o que acontece a onde está — [80.lv, Diablo III](https://80.lv/articles/blizzard-art-philosophy-in-diablo-iii/)
- Defense Grid: abandonou cenário pós-apocalíptico porque "grey-brown dark destroyed city environments ... start to all look the same"; algumas fases tardias quebram o estilo base de propósito — [Game Developer, Defense Grid](https://www.gamedeveloper.com/pc/feature-how-i-defense-grid-i-went-from-bleak-to-beautiful)
- Summoner's Rift: a revisão visual manteve paredes, alcance de torres, largura das lanes e interação com mato iguais — mudança só de pele — [PCGamesN, Summoner's Rift changes](https://www.pcgamesn.com/league-legends/here-are-many-changes-riot-have-planned-league-legends-summoners-rift)

### Inferences
- Alavancas por bioma que não tocam a legibilidade, em ordem de impacto: (1) matiz dominante do chão e do céu/névoa; (2) cor e ângulo da luz principal; (3) cor e densidade da névoa de distância/borda; (4) família de props na borda (rochas, cristais, ossadas, vegetação alienígena); (5) escala da textura do chão; (6) um elemento de assinatura (landmark) por fase.
- Alavancas que devem ficar fixas em todas as fases: faixa de valor do chão jogável, contraste mínimo inseto/chão, leitura da estrada/pads e da grade do siege, cor das tocas, contorno/rim dos insetos.
- Como os insetos são marrom/âmbar/roxo, evitar biomas cujo chão jogável fique em âmbar ou roxo de valor semelhante; se o bioma for "roxo alienígena", levar o roxo para a borda, céu e props altos, e manter o chão jogável mais neutro/escuro.
- Variar a direção da luz entre fases muda a leitura das sombras e dos volumes; manter a luz sempre vinda "de trás/lado" da câmera (nunca contra) evita silhuetas chapadas. Isto é inferência, sem fonte específica.
- Escala de textura do chão: macro-variação grande (manchas) + micro-detalhe de baixo contraste é mais calmo que detalhe médio repetitivo, que vira ruído na distância da câmera (inferência alinhada a DOTA 2/Icewyrm e Ashes II).

### Gaps
- Não encontrei fonte que dê regras explícitas sobre variar direção da luz ou escala de textura entre biomas de uma campanha.
- Nenhuma fonte deu "orçamento de cores por bioma" numérico; o mais próximo é o limite de cinco canais de cor por asset em Dorfromantik.

## 3. Falhas comuns (chão ruidoso, baixo contraste, partículas sobre a ação)

### Takeaway
As falhas documentadas são: fundo, inimigos e piso no mesmo cinza; terreno da mesma matiz das unidades; detalhe de terreno que compete no zoom afastado; contraste espalhado em tudo; ambiente geral "murky"; e efeitos ambientes opacos ou nítidos demais. A defesa é hierarquia de opacidade/nitidez para efeitos e checagem em cinza.

### Cited Findings
- DIGHARD (build inicial): fundo, inimigos e superfícies andáveis quase no mesmo cinza; a silhueta do herói mal aparecia; correção: escurecer o fundo, clarear o piso andável e o personagem — [Icewyrm Games](https://icewyrmgames.github.io/research/reducing-visual-confusion-in-your-game)
- Tempest Rising: unidades vermelhas em campo avermelhado se perdiam (resumo de busca) — [Creative Bloq](https://www.creativebloq.com/3d/video-game-design/how-tempest-rising-uses-unreal-engine-5-to-channel-the-heart-of-90s-strategy-games-without-losing-its-soul)
- Ashes II: no zoom afastado o detalhe de terreno não pode poluir nem esconder unidades — [PCGamesN](https://www.pcgamesn.com/ashes-of-the-singularity-2/environments)
- Summoner's Rift antigo: o ambiente "competia visualmente" com os outros elementos do jogo — [PCGamesN](https://www.pcgamesn.com/league-legends/here-are-many-changes-riot-have-planned-league-legends-summoners-rift)
- Reclamações de jogadores (anedóticas): unidades se misturando ao terreno em 0 A.D.; Warcraft III Reforged "too murky" em lutas grandes — [Wildfire Games forum](https://wildfiregames.com/forum/topic/21957-strike-tactics-learning-from-the-mistakes-of-feudal-wars/); [Blizzard forums, Art Style and Colors](https://us.forums.blizzard.com/en/warcraft3/t/art-style-and-colors/8366)
- Tempest Tower: um inimigo provocava tripofobia quando muitos apareciam juntos; foi redesenhado para "still read as a clear threat" — padrões repetitivos em massa viram ruído — [Unity Blog](https://unity.com/blog/half-past-yellow-creating-enemy-visuals-tempest-tower)
- Guia de VFX de League: efeitos mais importantes têm alta opacidade, contraste forte e silhueta clara; efeitos ambientes/secundários, baixa opacidade e formas borradas; opacidade escala com o impacto de gameplay (resumo de busca do PDF; não lido diretamente) — [League VFX Style Guide (PDF)](https://nexus.leagueoflegends.com/wp-content/uploads/2017/10/VFX_Styleguide_final_public_hidpjqwx7lqyx0pjj3ss.pdf); [Dev: League's VFX style guide](https://nexus.leagueoflegends.com/en-us/2017/10/dev-leagues-vfx-style-guide/)
- Efeitos ambientais devem usar contraste controlado e movimento intencional sem esconder personagens, perigos ou elementos interativos — [RMCAD, The Art of Environmental Effects](https://www.rmcad.edu/blog/the-art-of-environmental-effects-bringing-game-worlds-to-life/)
- Usar partículas com parcimônia, transparência e posicionamento cuidadoso para manter linha de visão; opções de acessibilidade para reduzir efeitos — [Wayline, Particle effect apocalypse](https://www.wayline.io/blog/particle-effect-apocalypse-avoiding-visual-excess)
- Sable: linhas distantes com "fading opacity" evitam pop-in, que sem isso era "ugly and a real problem" — [Game Developer, Sable](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability)

### Inferences
- Regra prática para clima/partículas neste jogo (não publicada; calibrar): partículas ambientes (poeira, esporos, chuva, cinzas) com opacidade baixa (por exemplo ≤ 0,2-0,3 por partícula), sem bordas nítidas, valores próximos ao do chão, e preferencialmente concentradas na borda do mapa ou num plano acima/abaixo da altura dos insetos; nunca com a cor âmbar/roxa dos insetos nem com a cor dos tiros.
- Névoa/neblina de clima deve afetar a distância e a borda, não o espaço jogável; se o bioma pede tempestade, transmiti-la por cor da luz, movimento de nuvens/sombras e partículas na borda.
- Teste de aceitação por fase: screenshot do pior caso (onda cheia, todos os tipos de inseto, efeitos ligados) em escala de cinza; cada inseto precisa ser localizável em menos de um segundo. Teste em tamanho de celular também, pois a câmera alta encolhe os insetos.

### Gaps
- Nenhum número publicado de opacidade/densidade de partículas ambientes foi encontrado em fonte primária.

## 4. Tratamento da borda do campo para parecer mundo e não tabuleiro

### Takeaway
Pouca fonte formal; práticas recorrentes são estender o terreno além da área jogável e "terminá-lo" ali, reduzir detalhe/contraste/sombra fora da área jogável, fechar com névoa/escuridão/queda de altura ou barreiras naturais coerentes com o cenário, e usar a borda para narrativa (o mapa "não jogável" pode ter outra linguagem visual, como o fog of war cartográfico de Civ VI).

### Cited Findings
- Sugestão de fazer o mapa real 10-20% maior que a área jogável para "finish off" as bordas; em alguns mapas a área construível é só ~20% do total (fórum, anedótico) — [SpringRTS forum, Map edges, how can they be fixed?](https://springrts.com/phpbb/viewtopic.php?p=499653)
- Proposta de renderizar o além-borda sem textura de detalhe, sem grama, sem features e sem sombras, para o limite ficar legível; ou repetir o terreno fora da área e fazer fade para preto (fórum) — [SpringRTS forum](https://springrts.com/phpbb/viewtopic.php?p=506516)
- Névoa como barreira; escuridão total; névoa para afinar a base de mapas verticais; barreiras naturais (oceano, cachoeira, prédios); casar o tratamento com o tom do jogo (fóruns) — [gamedev.net, map borders in an open world game](https://gamedev.net/forums/topic/659628-map-borders-in-an-open-world-game); [Unity discussions, level boundaries subtly](https://discussions.unity.com/t/level-boundaries-subtly/504712)
- Civilization VI: área não explorada estilizada como cartografia antiga (manchas marrons e esboços) que "derrete" revelando o terreno real; árvores desenhadas na borda contrastam com árvores detalhadas perto das unidades — [Digital Trends, The art of Civilization VI](https://digitaltrends.com/gaming/art-civilization-vi)
- Sable: névoa de distância "really, really key" para leitura a média e longa distância; linhas e detalhes perdem opacidade com a distância — [Game Developer, Sable](https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability)
- Riot: ambiente pode ocupar até ~90% da tela — ou seja, a maior parte do quadro é cenário e precisa ter qualidade de "mundo" — [Riot Games, Environment Art](https://riotgames.com/en/artedu/environment-art)

### Inferences
- Para o modo lane: o terreno deve continuar além do quadro da câmera em todas as direções (inclusive no limite máximo de zoom/pan e no aspecto landscape do celular), com detalhe e contraste caindo da estrada para fora. Gradiente sugerido: faixa jogável (contraste normal) → faixa de transição (props médios, contraste menor) → borda (silhuetas grandes e escuras, névoa da cor do céu do bioma).
- Para o modo siege: as tocas ficam nos quatro lados, então a borda é também o ponto de entrada inimiga. A borda pode ser mais "selvagem" (rocha, colmeia, raízes alienígenas) contanto que as tocas e os primeiros metros de caminho mantenham o contraste de espaço jogável.
- Queda de altura (terreno que desce em penhasco ou sobe em cristas fora da área) e vinheta suave no pós-processo/na própria iluminação reforçam "mundo" e puxam o olho para o centro; manter a vinheta leve para não escurecer insetos chegando pela borda (inferência; nenhuma fonte deu intensidade).
- Silhuetas grandes na borda (rochedos, carcaças, formações) devem ter valor próximo entre si e mais escuro/menos saturado que a área jogável, para emoldurar sem competir; nunca ter a altura de projetar silhueta sobre os pads/estrada do ponto de vista da câmera (risco de oclusão, que Riot listou como problema a reduzir).

### Gaps
- Não encontrei palestra GDC ou breakdown de estúdio sobre tratamento de borda especificamente em tower defense/RTS; o material é de fóruns e deve ser tratado como prática comunitária.

## 5. Narrativa ambiental onde a câmera vê, e landmarks

### Takeaway
Narrativa ambiental funciona melhor em pontos focais poucos e claros, e em mudanças de estado do terreno provocadas pelo jogo, sem invadir a leitura do espaço jogável.

### Cited Findings
- Dorfromantik: peças com história atuam como pontos focais (ruína decadente que vira castelo intacto, árvore nua que vira árvore viçosa) — [80.lv, Dorfromantik](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)
- Civilization VI: o terreno registra a história (danos em monumentos após guerra, estágios de construção visíveis) — [Digital Trends](https://digitaltrends.com/gaming/art-civilization-vi)
- Ashes II: terreno reage ao jogo (rastros, vegetação esmagada, chão queimado, crateras); esse detalhe aparece no zoom próximo — [PCGamesN](https://www.pcgamesn.com/ashes-of-the-singularity-2/environments)
- Riot: áreas de combate, pontos de interesse e controle de território são comunicados pelo ambiente sozinho — [Riot Games, Environment Art](https://riotgames.com/en/artedu/environment-art)

### Inferences
- Colocar a história (destroços de nave, posto militar abandonado, ninhos antigos, marcas de batalhas anteriores) na faixa de transição e na borda, voltada para a câmera (lado sul/visível do relevo), com um landmark único por fase que identifique o bioma num relance.
- Marcas no chão jogável (queimaduras, crateras, rastros de inseto) devem ter baixo contraste e valor próximo ao do chão, nunca a cor dos insetos.
- Um landmark de borda distinto por fase também ajuda a orientação no siege (qual lado é qual) sem precisar de UI.

### Gaps
- Nenhuma fonte deu proporção de tela ou densidade recomendada para props narrativos.
