# Cartas de campo (Field Orders): desenho

Data: 2026-12-07. Projeto: Starship Defense (pasta `aegis-line`). Status: aguardando aprovação.
Referência visual do usuário: tela "Select a Tactical Upgrade" com três cartas (azul Rare, dourada Vanguard, verde Standard), molduras de metal com
cantos chanfrados, parafusos, radar e dados ao fundo, o mapa borrado atrás.

## 1. Intenção

Dentro da campanha, depois de algumas hordas, a partida pausa e o Comando oferece **três cartas**; o jogador escolhe **uma**, e ela vale até o fim
daquela fase. O porquê, nas palavras do usuário: dar dinamismo e obrigar o jogador a escolher caminhos diferentes a cada partida. Repetir uma fase
para melhorar a medalha deve render um jogo diferente.

Tema: logística de guerra, munição, reatores e fortificação de uma força estelar (tropas contra insetos). Nada de fantasia ("bênção", "magia").

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Duas escolhas por fase, nas fases 4 a 10, com três cartas sorteadas de um baralho de cerca de 20 cartas em 4 famílias e 4 raridades.
- Uma carta lendária, Protótipo (Prototype Clearance), que libera para aquela fase uma torre já conhecida mas fora do arsenal.
- A tela de escolha parece um terminal holográfico militar, no estilo da referência, com arte gerada pelo Codex.
- Os bots de teste escolhem cartas, e as metas de dificuldade das fases 4 a 10 contam com essas escolhas.

**Não-objetivos**
- Cartas no modo livre (Lane e Siege livres) ou nas fases 1 a 3.
- Cartas que persistem entre fases, coleção, desbloqueio permanente, moeda nova, XP ou nível de jogador.
- Rerrolar cartas, comprar cartas, pular a escolha por recompensa.
- Mudar regras de cerco, chefes ou ondas.

**Anti-objetivos** (falharia mesmo funcionando)
- Uma fase que só se vence com uma carta de sorte, ou que fica trivial com qualquer carta.
- Uma carta obrigatória: se uma carta for sempre a melhor, o "caminho diferente" morreu.
- Efeitos néon ou mágicos; projéteis continuam físicos.
- Quebrar o modo livre, a semente determinística ou o save `aegis-line:v1`.

## 3. Restrições (do programa em andamento)

- O modo livre não muda: `tests/fixtures/lane-baseline.json` e lane-regression intactos; difficulty e siege-difficulty verdes.
- As fases 1 a 3 estão congeladas: sem cartas nelas.
- Sem `Math.random` em `src/sim`: o sorteio usa um fluxo próprio da semente (como `mechRandom`), para não mexer no fluxo compartilhado.
- O save `aegis-line:v1` não muda: as cartas são da partida e não são salvas.
- Interface em inglês, verde-oliva; o texto deste documento está em português, os nomes das cartas no jogo em inglês.
- Nada pago sem um sim explícito com o custo. O Codex usa a conta do usuário: antes de gerar as imagens, digo quantas são e peço o sim.

## 4. Abordagens consideradas

1. **Cartas como dados, aplicadas pela simulação (escolhida pelo usuário).** Uma tabela `CARDS` descreve cada carta: família, raridade, alvo,
   atributo, operação e condição para aparecer. A simulação guarda as cartas da fase e as aplica onde já calcula `stats(tower)` e onde paga
   créditos. É determinística, testável pelo guarda de balanceamento, e uma carta nova é uma linha.
2. Copiar a tabela de torres com os números alterados, por fase: as cartas não se somam bem, o teto não se mede, e o modo livre corre risco.
3. Um efeito em código para cada carta: casos especiais espalhados, sem soma de efeitos para o guarda.

## 5. O desenho

### 5.1 Quando as cartas aparecem

- Só em fases que declaram `cards` no estágio (`LaneStage`/`SiegeStage` ganham `cards?: { after: number[] }`). Sem o campo, nada muda: assim o
  modo livre e as fases 1 a 3 ficam fora por construção.
- Fases 4 a 10: `after` marca duas hordas, perto de um terço e de dois terços, e nunca a horda final.
  Fase 4 (7 hordas): depois da 2 e da 5. Fase 5 (9 hordas): depois da 3 e da 6. Fases 6 a 10: a mesma regra pelas contas do plano
  (P6 7 hordas: 2 e 5; P7 e P8 8 hordas: 3 e 6; P9 6 hordas: 2 e 4; P10 8 hordas: 3 e 6).
- A oferta abre quando a horda marcada termina (o bônus de fim de horda já pago). O botão "Start Wave" fica bloqueado até a escolha;
  o jogo está entre hordas, então nada se move. Não há cronômetro e a oferta não pode ser fechada sem escolher.
- Recomeçar a fase recomeça o baralho: as cartas da tentativa anterior somem.
- (Decisão minha) Hordas chamadas antes da hora: a oferta abre quando a horda marcada é limpa, mesmo que ela tenha se fundido com a seguinte
  (abre depois da limpeza conjunta, com a próxima horda já paga). Enquanto a oferta está aberta, a contagem automática para a próxima horda
  (`nextWaveIn`) fica parada e "Call wave" fica bloqueado.
- (Decisão minha) Escopo de entrega: as fases 4 e 5 (as que existem) recebem `cards` agora; cada fase 6 a 10 recebe o seu `cards.after` e é
  calibrada já com cartas na tarefa do kit que a constrói. Cartas de torres que ainda não existem entram no baralho quando a torre entrar.

### 5.2 Sorteio

- Três cartas diferentes, que não repetem uma carta já escolhida na fase.
- Peso por raridade: Standard 60, Rare 28, Epic 10, Legendary 2. Cada carta sorteia primeiro a raridade, depois uma carta elegível dela; se a
  raridade não tem carta elegível, cai para a de baixo.
- Elegível: a condição da carta vale para o arsenal da fase (uma carta da Tesla só aparece com Tesla no arsenal; uma carta de muralha só no cerco)
  e, para o Protótipo, existe pelo menos uma torre candidata (5.4).
- O fluxo de sorteio é próprio, semeado pela semente da partida e pelo número da oferta, para que a mesma semente dê as mesmas cartas
  (os testes leem isso) e o fluxo das torres não mude.

### 5.3 Raridades e moldura

| Raridade (UI) | Nome de campo | Cor da moldura | Peso |
|---|---|---|---|
| Standard | Field Standard | aço cinza-oliva | 60 |
| Rare | Assault Tech | azul aço | 28 |
| Epic | Vanguard Prototype | roxo | 10 |
| Legendary | Command Approval | dourado | 5 |

Com peso 5, cada carta sorteada tem 5% de ser lendária; numa fase (6 cartas em 2 ofertas) a chance de ver alguma lendária é cerca de 26%.

### 5.4 O baralho inicial (20 cartas)

Os grupos de torres vêm de uma marca nova nos dados da torre, `kit?: ('ballistic' | 'energy' | 'chemical')[]`:
- ballistic: pulse, flak, disc, nova, rail, mortar, vulcan, optical, gunship, drone (o disco é um projétil físico);
- energy: arc, tesla, plasma, cryo;
- chemical: polymer, incin, overclock;
- extractor, radar, mines e engineer ficam sem grupo, e só as cartas "todas as torres" os alcançam.

Condição `minWavesLeft`: uma carta com ela só entra no sorteio se restarem pelo menos tantas hordas com bônus de fim de horda depois da oferta
(a horda final não paga bônus útil). Serve para que cartas de rendimento não apareçam mortas na segunda oferta.

| Carta (UI) | Família | Raridade | Efeito na fase | Aparece se |
|---|---|---|---|---|
| Salvage Crews | Logística | Standard | +15% créditos por abate | minWavesLeft 3 |
| Supply Drop | Logística | Standard | +80 créditos na hora | sempre |
| Requisition Priority | Logística | Rare | melhorias custam 15% menos | sempre |
| War Bonds | Logística | Rare | bônus de fim de horda +50% (não o prêmio por chamar cedo) | minWavesLeft 3 |
| Ballistic Ammunition | Balística | Standard | +8% dano das ballistic | há ballistic |
| Rapid Feed | Balística | Rare | +10% cadência das ballistic | há ballistic |
| Depleted Uranium Rounds | Balística | Rare | ballistic ignoram +25% da armadura (até 100%) | há ballistic |
| Heavy Shells | Balística | Epic | +20% raio de explosão (splash) | há nova ou mortar |
| Capacitor Banks | Tecnologia | Standard | +8% cadência das energy | há energy |
| Reactor Overcharge | Tecnologia | Rare | +12% alcance das energy | há energy |
| Chain Amplifier | Tecnologia | Epic | Tesla +2 saltos | há tesla |
| Cryo Saturation | Tecnologia | Epic | lentidão da Cryo +10 pontos | há cryo |
| Corrosive Mix | Tecnologia | Rare | +20% dano por segundo das chemical | há chemical |
| Reinforced Bulkheads | Fortificação | Standard | base +3 de integridade (Lane) / +15% (Siege), e +5% de dano em todas as torres enquanto a base estiver intacta | sempre |
| Field Repairs | Fortificação | Rare | muralhas novas custam 30% menos e as danificadas voltam a 100% agora | Siege |
| Strike Recalibration | Fortificação | Rare | recarga do Strike 25% mais rápida | sempre |
| Targeting Uplink | Fortificação | Epic | +10% alcance de todas as torres | sempre |
| Full Mobilization | Comando | Legendary | +25% cadência de todas as torres | sempre |
| Orbital Priority | Comando | Legendary | Strike recarrega 50% mais rápido e causa +35% | sempre |
| Prototype Clearance | Comando | Legendary | libera uma torre fora do arsenal, só nesta fase | 1ª oferta, há candidata |

**Protótipo.** Os arsenais da campanha são cumulativos (cada fase mantém as torres das anteriores), então a candidata é **uma torre que a
próxima fase vai apresentar**: um teste de campo antecipado, que nunca pula mais de uma fase à frente. Na fase 10, a última, não há candidata e a
carta não aparece. Ela só entra na **primeira oferta**, quando ainda dá tempo de construir e melhorar a torre, e nela leva metade das sorteadas
de raridade lendária (as outras duas lendárias dividem a outra metade): cerca de 7% das fases mostram o Protótipo. A carta escolhe a candidata
pelo mesmo fluxo de sorteio e já mostra qual é (imagem da torre, de `src/assets/icons/towers`). Escolhida, a torre entra na dock da fase pela
regra normal das divisões e some quando a fase termina.

Os números acima são o ponto de partida; o guarda (5.7) e a calibração (5.8) podem mexer neles, e cada mudança vai ao ledger.

### 5.5 Simulação

- `CombatSim` ganha `cards: CardId[]` e `offerCards(): CardId[] | null` / `takeCard(id)`. A oferta pendente fica no estado da simulação;
  `startWave` recusa enquanto houver oferta.
- Modificadores de torre entram em `stats(tower)` depois do bônus que já existe (amp): multiplicadores de dano, cadência, alcance, raio,
  dano por segundo, e somas de perfuração, saltos e lentidão. Mecânicas que leem `stats` recebem os valores já modificados sem mudar.
- Economia: créditos por abate, bônus de horda e custo de melhoria passam por um ponto único que lê as cartas.
- Base, Strike e muralhas: os campos existentes recebem o efeito no momento da escolha (integridade, recarga) ou na hora do uso (custo).
- Protótipo: o arsenal efetivo da partida passa a ser `stage.arsenal + protótipos`; `canBuild`/dock leem o arsenal efetivo.

### 5.6 Interface

- Tela "FIELD ORDERS / Select one" sobre o mapa borrado, com scanlines e dados ao fundo, três cartas lado a lado
  (no celular em retrato, empilhadas e roláveis; em paisagem, lado a lado e menores).
- Carta: moldura da raridade, emblema da família no topo, nome, efeito em uma ou duas linhas com o número, ilustração, faixa da raridade.
- Escolha: no desktop, clique ou teclas 1/2/3; no toque, um toque destaca e um botão "Confirm" confirma, para evitar escolha acidental.
- Na partida, uma fileira pequena de "ordens ativas" no HUD com o emblema de cada carta e o efeito ao passar o mouse ou tocar.
  O inspetor da torre mostra os valores já com as cartas (setas como as de melhoria).
- Som: um "teletipo" curto ao abrir, um baque de carimbo ao confirmar (amostras livres ou sintetizadas, no padrão de `audio.ts`).

### 5.7 Balanceamento

- Regra nova no guarda (`tests/balance-rules.spec.ts`, R2k): para cada torre e cada par de cartas que podem sair juntas numa fase, o valor por
  crédito com as duas não passa de 1,5x o valor sem cartas (o mesmo teto da sinergia R2i). Cartas de economia entram como créditos equivalentes.
- `economics.ts` aprende a aplicar uma lista de cartas a um nível de torre, para o guarda e para os bots usarem a mesma conta.
- O Strike entra na conta: o dano efetivo por segundo dele (dano da horda sobre a recarga, nos bugs que o raio pega em cada arquétipo) é somado
  como uma "torre" extra do jogador. O par Orbital Priority + Strike Recalibration é o caso mais forte e tem de caber no mesmo teto de 1,5x
  sobre o poder de fogo total de um arsenal de referência por fase.

### 5.8 Bots e metas de dificuldade

- Regra fixa de escolha para os bots: maior raridade; empate, Balística > Tecnologia > Logística > Fortificação; o Protótipo escolhido pela
  regra de compra normal do bot (a torre entra na lista de compra).
- As metas do ledger (cadete casual >= 90; comandante expert >= 90 e casual 30-80; ás expert 60-95 e casual <= 20) passam a ser medidas com os
  bots escolhendo cartas, nas fases 4 a 10. As fases 4 e 5, calibradas no Kit 1, são recalibradas (só o hp por dificuldade, como sempre).
- Teste de faixa (decisão minha sobre o formato): em cada fase com cartas, entre as cartas que podem sair ali, o par mais fraco e o mais forte
  pelo valor da conta do guarda (5.7) são forçados nas duas escolhas; o bot comandante no expert, comprando normalmente, joga 30 sementes com
  cada par e vence entre 70% e 100%. Quando falha, a alavanca são os números das cartas, nunca o hp da fase (que é calibrado com a regra de
  escolha dos bots).

### 5.9 Arte (Codex)

Gerada depois da aprovação, com o sim do usuário para a quantidade:
- 4 molduras de raridade (PNG com transparência, recortadas para 9-slice em CSS ou usadas inteiras);
- 4 emblemas de família;
- 16 ilustrações, só para as cartas gerais. As 4 cartas de torre (Chain Amplifier, Cryo Saturation, Heavy Shells, Prototype Clearance) usam a
  imagem da torre que já existe (`src/assets/icons/towers`) sobre um fundo de projeto técnico tratado em CSS;
- 1 fundo de terminal (scanlines e radar), opcional, se o CSS não bastar.
Primeira entrega: 24 imagens (25 com o fundo).
Estilo: o das imagens das torres (render 3D pintado, metal verde-oliva gasto), sem néon. Tudo convertido para WebP leve, como os ícones.

## 6. Testes

- Sorteio: mesma semente dá as mesmas três cartas; sem repetição; elegibilidade; queda de raridade; Protótipo só com candidata e nunca uma
  torre futura.
- Simulação: cada carta muda exatamente o atributo dela (um teste por carta); cartas somam; recomeçar a fase limpa; `startWave` bloqueado com
  oferta pendente; modo livre e fases 1 a 3 nunca oferecem.
- Guarda R2k; metas de dificuldade com cartas; teste de faixa.
- Navegador, nos três projetos: a oferta aparece depois da horda certa, escolher com a entrada real aplica a carta, o HUD mostra as ordens
  ativas, nada sai da tela ou fica coberto.

## 7. Deixado para quem constrói

- Textos finais das cartas (inglês, curtos) e o efeito exato no inspetor.
- Leiaute fino da tela em cada tamanho, dentro do estilo descrito.
- Os números das cartas, dentro do teto R2k e das metas de dificuldade, com cada mudança no ledger.
- Onde exatamente o pagamento de créditos converge num ponto único, se hoje estiver espalhado.
