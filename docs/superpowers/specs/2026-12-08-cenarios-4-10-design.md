# Cenários próprios para as fases 4 a 10 (design)

Data: 2026-12-08. Base: pesquisa `reports/Cenários alienígenas fases 6 a 10.md` (notas em `research_notes/Cenários alienígenas fases 6 a 10/`)
e a spec da campanha `docs/superpowers/specs/2026-12-01-campanha-design.md` (seção "A jornada" e "Arte e som").

## Intenção
Hoje o jogo tem três visuais (`src/render/looks.ts`): `aurora` (noite de ferrugem, duas luas), `salt` (salina ao meio-dia) e `canyon`
(cânion ao entardecer). As fases 1 a 3 usam cada um uma vez; as fases 4 a 10 reaproveitam os mesmos três. O usuário quer que
cada fase de 4 a 10 tenha um cenário próprio que encante, com um bioma de vegetação alienígena exuberante, para que a jornada
pelo planeta Hadra pareça uma viagem por mundos diferentes. A spec da campanha já pedia "cada fase com cenário próprio".

## Metas
- Sete visuais novos, um por fase de 4 a 10, cada um distinto dos outros nove por valor, hora do dia e matiz.
- A fase 6 (Pântano Ácido) é também a fase da vegetação exuberante ("Várzea dos Leques").
- Cada fase tem um marco grande próprio gerado no Meshy; céu, chão, clima, partículas, vegetação e adereços são feitos em código.
- Insetos e torres continuam legíveis em todos os cenários, inclusive com a onda cheia e no celular.
- Cada cenário passa nos limites de desempenho e na avaliação visual de dez categorias
  (`threejs-aaa-graphics-builder/references/visual-scorecard.md`: nenhuma abaixo de 2, média de pelo menos 2,3), como a spec da campanha exige.

## Não-metas
- Não muda jogabilidade, mapas, ondas, economia nem histórias das fases.
- Não muda as fases 1 a 3 nem os visuais `aurora`, `salt`, `canyon` (eles também servem a partida livre).
- Não muda a partida livre (Classic e Catalog) nem a Trilha da partida livre.
- Não faz chefões novos nem som novo além do som ambiente de cada cenário (sintetizado, como hoje).

## Anti-metas (seria fracasso mesmo funcionando)
- Inseto ou torre que some no chão (ex.: inseto âmbar sobre resina âmbar).
- Neon, brilho de festa, "verde tóxico" saturado. Brilho só contido e quente/frio suave.
- Cenário que copia o visual de um jogo ou filme específico.
- Partículas ou vegetação tapando pads, estrada, muralha ou insetos.
- Celular saindo do orçamento (texturas, triângulos, chamadas) ou com quadro acima de 33 ms.

## Restrições
- Determinismo: nada de `Math.random` no cenário; tudo vem de RNG semeado por fase.
- `tests/lane-regression.spec.ts` e `tests/fixtures/lane-baseline.json` não podem mudar.
- Orçamento (cena mais pesada, cerco com 200 insetos): computador 600 mil triângulos / 300 chamadas / 60 texturas;
  celular 300 mil / 160 / 40 (é o limite global; ver "Orçamento" nas decisões). No celular sobram ~47 mil triângulos
  e hoje 2 texturas (38 de 40 na medição de `catalog-perf`).
- Créditos Meshy só com aprovação do usuário a cada lote, com o valor dito antes (text-to-3D: 30 créditos por modelo).
- Modelos crus do Meshy ficam fora do git (como `art/towers/models/glb/`).
- Paleta do jogo: UI verde-oliva, torres em metal oliva militar, insetos marrons / âmbar / roxos.

## Abordagens consideradas
- **A. Tudo em código, sem créditos** (o que a spec da campanha previa). Custo zero e controle total, mas os marcos ficariam
  visivelmente mais simples que as torres, que são modelos Meshy, bem no centro da tela.
- **B. Híbrido: o marco de cada fase no Meshy, o resto em código. Escolhida pelo usuário.** Sete modelos (~210 créditos),
  cortados no Blender como as torres. O marco de uma fase substitui o de outra (o cenário é montado uma vez por fase).
- **C. Meshy também para vegetação e adereços.** Mais rico, porém estoura texturas e triângulos no celular e plantas geradas
  não balançam bem ao vento. Descartada.

## Decisões tomadas com o usuário
- Escopo: fases 4 a 10 (sete cenários).
- Vegetação exuberante na fase 6, somada ao pântano ácido (não no lugar dele).
- Abordagem B.
- Teto de 300 créditos Meshy para os marcos (ver "Créditos Meshy").

## Decisões propostas por mim (o usuário pode corrigir na revisão)
- **Uma estrela só, tipo K, branco-quente**, a mesma do sol de `salt` (`[1, 0.95, 0.8]`). Por fase muda a atmosfera que filtra essa luz,
  a hora do dia, o valor do chão, um marco e um elemento no céu. Sem sistema binário.
- **Sem gigante gasoso.** As duas luas de `aurora` são as luas de Hadra; elas reaparecem grandes e nítidas na fase 7, quando a
  nevasca abre.
- **Névoa da fase 6 em cinza-perolado**, não oliva (oliva se confunde com a UI e as torres).
- **Fase 10 tem um ponto de luz fria** como contraponto; o âmbar fica nas paredes, acima da altura dos insetos.
- **Primeiro a fase 6 inteira** (é a mais difícil), com captura de tela aprovada pelo usuário, antes das outras seis.

- **Onde fica o marco (minha decisão, a conferir na revisão):** o marco é cenário na borda do campo, fora das células jogáveis, perto
  do objetivo na leitura da cena, mas nunca o substitui. A base defendida (`createBase` na Trilha, a base do Cerco) e as tocas
  continuam os modelos atuais, compartilhados com a partida livre e as fases 1 a 3. Por fase: 4, o castelo de poço sobre a boca do poço
  leste, na borda (o poço oeste ganha uma estrutura menor feita em código); 5, os três galpões ao longo da estrada, do lado de fora dos
  pads, um deles rompido; 6, a estação afundada logo fora da muralha; 7, a antena logo atrás da base, no fim da estrada; 8, o prédio
  principal num lado da praça, fora da muralha; 9, o tronco-chaminé na borda; 10, a chaminé do ninho atrás da base, na borda. Nenhum
  marco pode tapar pads, estrada, tocas ou insetos nas três telas.
- **Orçamento (minha decisão):** o limite é o orçamento global da cena (celular 300 mil triângulos / 160 chamadas / 40 texturas;
  computador 600 mil / 300 / 60), não o custo do cenário antigo. Cada fase gasta a folga medida na etapa 1 da entrega. Se faltar
  textura, o cenário se ajusta (céu ou atlas menores, mais cor de vértice); mexer nos atlas das torres ou dos insetos só com aprovação.

## Regras comuns de legibilidade (da pesquisa)
- Valor antes de matiz: o chão jogável fica numa faixa estreita de valor; o inseto se separa dele por valor, ou por luz de contorno.
  Cada cenário é conferido em escala de cinza com a onda cheia, no computador e no celular.
- Roxo, âmbar e marrom saturados ficam fora do chão jogável (vão para borda, céu ou pontos de luz altos).
- Partículas de ambiente com opacidade baixa (~0,2-0,3, a calibrar) e concentradas fora do campo.
- Elementos altos (vegetação gigante, ruínas, torres de gelo) só na borda e em células não jogáveis; no campo, só cobertura baixa.
  Na Trilha (câmera ~38°) os elementos altos ficam no alto e nas laterais da tela, nunca na borda de baixo.
- Gradiente de contraste: campo mais nítido, borda mais escura e enevoada, para parecer mundo e não tabuleiro.
- Os números acima não têm fonte publicada; são ponto de partida a calibrar na tela.

## Direção por fase
Hex são propostas (inferência), a ajustar na tela. "Marco Meshy" é o modelo pago da fase.

| Fase | Modo | Hora e luz | Escuro / médio / acento | Céu | Marco Meshy | Clima e partículas |
| --- | --- | --- | --- | --- | --- | --- |
| 4 Mina Sete | Cerco | anoitecer; holofotes de obra brancos e frios; lampiões âmbar só no alto | #15130F / #4A4740 pedra de rejeito / #9FB4C2 luz fria | crepúsculo fechado, poeira | castelo de poço de mina (torre de elevador com roldanas) sobre a boca do poço | poeira fina subindo dos dois poços |
| 5 Bosque de Fungos | Trilha | penumbra úmida; luz difusa esverdeada-acinzentada | #1A1C17 / #5C5A4E solo de micélio / #E8DCC0 brilho creme sob os chapéus | céu baixo, coberto | os três galpões compridos da estação de pesquisa, um rompido pelos ovos | esporos lentos cor de osso |
| 6 Pântano Ácido + Várzea dos Leques | Cerco | manhã fria de névoa | #1E261A / #7E8C86 cinza-perolado / #D2B53A crosta de enxofre; flora #3F7A74 teal e #8FA79A sálvia | névoa clara, sem disco de sol | estação de pesquisa meio afundada, com perfuratriz tombada; ao lado, colônia de tubos do tamanho de um prédio (em código ou Meshy, ver abaixo) | névoa rasteira, pólen claro; leques-sentinela que se fecham quando o enxame se aproxima |
| 7 Planalto de Gelo | Trilha | dia de vento; branco frio | #1C2B3B / #8FB3CC / #3E9CC4 gelo azul; luz vermelha pequena #C8463A na antena | a nevasca abre e mostra as duas luas grandes | antena de rádio de retransmissão sob crosta de gelo | neve soprada na direção das estradas; sastrugi (cristas de neve) alinhados com elas; torres de gelo de fumarola na borda |
| 8 Cidade Caída | Cerco | noite de chuva; ardósia azulada; holofotes brancos do transporte | #11151B / #3F4B55 ardósia molhada / #E9EEF0 holofote | nuvens baixas; um destroço orbital como risco pálido | praça da colônia com o prédio principal em ruínas | chuva, poças que refletem os holofotes; flora de Hadra tomando os vãos (eco discreto da fase 6) |
| 9 Campos de Cinza | Trilha | céu encoberto, cinza quente e chapado | #1A1918 basalto / #8B8681 cinza / #B8401E lava mais vermelha e escura que o âmbar dos insetos | disco de sol laranja-pálido atrás da cinza | tronco-chaminé oco e queimado com anel de rebrota na base | cinza caindo; fendas de lava só em células bloqueadas; faixas escuras sem cinza avisam lava por perto |
| 10 Ninho-Mãe | Cerco | sem sol; luz pontual | #1D110B / #3A2A22 chão escuro pouco saturado / #F0A33A âmbar nas paredes altas; ponto frio #A9C4CC | sem céu (caverna) | chaminé central do ninho (estrutura de cupinzeiro) | fios pendurados do teto, paredes que "respiram" devagar, poeira em suspensão |

Notas por fase:
- **4:** a spec pedia "escuro, lampiões âmbar, trilhos e elevador". Insetos são âmbar, então a luz que ilumina o chão é fria e
  os lampiões âmbar ficam altos, como pontos. Trilhos e vagonetas como adereços repetidos.
- **5:** fungos altos em tons de osso e ocre-acinzentado, brilho creme contido sob os chapéus; nada roxo (cor dos insetos).
  Diferente da fase 6: penumbra, fungos e tons quentes-acinzentados contra dia frio, plantas verde-azuladas.
- **6:** leques-sentinela (plantas em leque que se fecham quando o enxame chega, uma pista de onde vêm os insetos), tapetes de musgo
  prateado, tubos coloniais, bexigas de sementes flutuando. Poças ácidas com crosta amarela e ferrugem nas células bloqueadas.
  A colônia de tubos pode ser um segundo modelo Meshy se o primeiro marco não bastar para a cena (decisão na revisão da fase 6).
- **7:** dois materiais com motivo físico: gelo azul onde o vento limpou a neve, branco onde ela está solta.
- **8:** o concreto é ardósia média, não preto, para insetos marrons e roxos não sumirem na noite.
- **9:** quase sem cor; a única cor quente é o perigo (a lava).
- **10:** o pior caso de legibilidade (inseto âmbar sobre resina âmbar): chão escuro e pouco saturado, âmbar só nas paredes
  acima da altura dos insetos, luz de contorno fria nos insetos nesta fase e o ponto de luz fria.

## Como fica no código (o que já está decidido)
- `Look` ganha os sete visuais novos (`LookId` cresce) e os tipos que eles pedem: novos `backdrop`, `landmark` e `weather`;
  campos opcionais no céu para as luas grandes e o destroço orbital. Os três visuais atuais ficam idênticos.
- Cada fase de 4 a 10 aponta para o seu visual em `src/game/campaign.ts`.
- O marco Meshy é cortado por um script Blender no padrão de `tools/blender/catalog_towers.py` / `aircraft.py`
  (índice com escala e posição, atlas de cor/normal/orm), e carregado só quando a fase é montada.
- Infraestrutura feita uma vez e usada por todas as fases: céu assado em textura cúbica por fase, neblina por altura,
  vegetação e adereços instanciados com vento no shader de vértice (fase por instância, semeada), translucidez falsa nas folhas,
  partículas em volume preso à câmera (chuva, neve, cinza, esporos, pólen), superfícies emissivas animadas (lava, paredes do ninho)
  com proteção contra NaN antes do bloom, poças baratas.
- Os shaders do cenário são compilados enquanto a tela de história da fase está aberta (`renderer.compileAsync`), para não travar
  o primeiro quadro.
- No celular: o tier baixo usa só o mapa de cor dos marcos (como as torres), e cada fase cabe em ~1-2 texturas novas
  (céu assado + um atlas por fase), o resto em cor de vértice ou procedural.

## Créditos Meshy
- Sete marcos, um por fase, ~30 créditos cada (pré-visualização 20 + refino 10): ~210 créditos. Mais 30 se a colônia de tubos da
  fase 6 virar modelo próprio.
- Fluxo por marco: prompt escrito a partir desta tabela, pré-visualização inspecionada antes do refino, e só então o refino.
- **Teto aprovado pelo usuário: 300 créditos** para todos os marcos, incluindo até uma nova tentativa por marco quando a
  pré-visualização não servir (+20 cada) e a colônia de tubos da fase 6, se virar modelo. Esgotado o teto, o marco é feito em código.
- Lotes: primeiro o marco da fase 6 (e talvez a colônia de tubos), aprovado pelo usuário com o valor; depois os outros seis num
  segundo lote, também com o valor dito antes.

## Ordem de entrega
1. Medir o orçamento real de texturas e triângulos do cerco e da Trilha com um visual de campanha montado (as 38 de 40 foram medidas
   na partida livre), para saber quanto cada fase pode gastar.
2. Infraestrutura comum + fase 6 completa (com o marco Meshy), avaliação de dez categorias, capturas nas três telas, conferência em
   escala de cinza com a onda cheia. **O usuário aprova a fase 6 antes de seguir.**
3. Fases 4, 5, 7, 8, 9 e 10, cada uma com a mesma verificação.
4. Suíte completa no computador; desempenho nas três telas; revisão final.

## Verificação (o que conta como pronto)
- Por fase: capturas nas três telas (computador, celular em pé, celular deitado) com a onda cheia; avaliação de dez categorias
  com nota mínima 2 e média 2,3; conferência de legibilidade em escala de cinza; desempenho dentro do orçamento
  (`siege-perf`, `catalog-perf` ou um teste novo de desempenho por fase).
- Testes de que cada fase de 4 a 10 usa o seu visual e de que os visuais `aurora`, `salt`, `canyon` não mudaram.
- `lane-regression` passa sem mudança; fases 1 a 3 idênticas; jornada das dez fases continua vencida pelo bot.

## O que fica com quem constrói
- Valores finais de cor, intensidade, neblina e opacidade de partículas, ajustados na tela.
- Densidade e distribuição da vegetação e dos adereços em cada fase.
- O texto dos prompts do Meshy (a partir da tabela) e o corte no Blender.
- Como medir a legibilidade de forma automática (por exemplo, diferença de luminância entre insetos e chão numa captura), se for viável.
- Como organizar o código dos cenários (ex.: um módulo por bioma em `src/render/`), seguindo o padrão do projeto.
