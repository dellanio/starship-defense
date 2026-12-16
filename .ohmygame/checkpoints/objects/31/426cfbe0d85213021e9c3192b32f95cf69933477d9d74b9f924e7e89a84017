# Starship Defense — soldado do Cerco (projeto)

Data: 2026-11-30. Estado: aprovado, com o seu acréscimo (atirar de cima da muralha; preferir portões longe dos insetos).

## Intenção
O soldado enviado na imagem vira uma defesa que **anda sozinha**, **sai da muralha** e **sobe nela para atirar**.
Decisões suas: soldado que anda, automático, saindo da muralha, atirando de cima dela e preferindo portões longe dos
insetos para que eles não entrem. O resto é proposta aprovada ou detalhe a meu critério.

## Objetivos
- Ver o soldado correr ao lado atacado, sair pelo portão, atirar e voltar.
- Dar risco: lá fora ele pode cair.
- Acabar com a onda que se arrasta por causa de um inseto sozinho roendo a base.

## Fora do escopo
Dar ordens ao soldado, melhorias, outros tipos de soldado, modo de trilha.

## O que seria um fracasso
- O soldado vencer sozinho, ou cair tão rápido que não vale a pena.
- Ficar indo e voltando entre os lados sem atirar.
- O portão aberto virar um jeito de perder sem entender por quê.
- Mudar qualquer resultado do modo de trilha.

## Abordagens consideradas
1. Pátio, imortal: a mais simples; vira uma torre que anda, sem risco.
2. Pátio, pode cair: pouco mais trabalho; só há risco quando abrem brecha.
3. **Sai da muralha (escolhida por você):** o soldado aparece no campo e disputa espaço com o enxame; exige regra
   de portão, caminho próprio e cuidado para ele não morrer à toa.

## Regras

### Quantos
- Só no Cerco. **1 de graça** no começo e até **3 comprados** (4 no total), por um cartão "Soldier" (tecla 7).
  Comprar já o faz sair do prédio; não se escolhe casa, e não há venda.

### Portões
- O portão **abre só para o soldado**. Para os insetos ele continua fechado o tempo todo e aguenta dano como hoje.
- Para **sair**, só usa portão **livre** (nenhum inseto de chão a menos de 3 casas dele por fora); entre os livres,
  o de caminho mais curto até onde vai. Sem portão livre, não sai.
- Para **voltar**, prefere o portão livre mais perto; sem nenhum livre, usa o mais distante dos insetos.
- Portão destruído é uma passagem aberta para os dois. Entulho não bloqueia o soldado.
- Muralha, torre, posto, rocha e prédio bloqueiam o caminho no chão.

### Em cima da muralha
- Sobe, por dentro, em **casa de muralha** de pé (a inicial ou a sua; não em portão, torre nem posto, que tem
  telhado); leva 0,6 s. Um soldado por casa. Não anda por cima: para mudar de lugar, desce.
- Escolhe, no lado atacado, a casa de onde alcança mais insetos. Lá de cima o alcance sobe para 3,5.
- Insetos de chão não o alcançam: eles roem o muro. A área da Rainha o atinge.
- Se o muro cai, ele cai para dentro e perde um quarto da vida. Vender a casa só o faz descer.

### Para onde vai, em ordem
1. Inseto roendo a base.
2. Inseto dentro do pátio (a área cercada pelo muro inicial).
3. O lado com mais insetos de chão do lado de fora, desde a saída das tocas (até 7 casas do muro):
   - **chegando** (nenhum inseto a menos de 1,5 casa daquele trecho) e há portão livre: sai e atira **até 2 casas
     além do muro**;
   - **no muro** (ou sem portão livre): sobe na muralha daquele lado e atira de cima; sem casa para subir, atira do
     pátio, por cima das estruturas.
4. Sem ameaça próxima: espera por dentro, junto ao portão do primeiro lado atacado na onda.

- Reavalia a cada 2 s e só troca de lado se o outro estiver bem pior (metade a mais de insetos), para não ficar
  indo e voltando. Com vários soldados, cada um conta os colegas já indo para um lado, e eles se dividem.
- No intervalo, todos voltam para perto do prédio e recuperam a vida.

### Combate
- Fuzil de projéteis físicos, em rajadas curtas. Atira parado: primeiro em quem rói a base, senão no mais próximo.
- Fora do muro, se um inseto de chão chega a menos de 1,5 casa, volta por um portão e sobe na muralha.
- Insetos de chão que o alcançam no chão param e o mordem; **não o perseguem** nem mudam de rota. Voadores o
  ignoram; a área da Rainha o atinge. Ele não bloqueia nem empurra insetos.
- Cai com a vida zerada e **volta do prédio 20 s depois** (ou na hora, se a onda acabar). Quem ficar sem caminho
  de volta no intervalo reaparece no prédio.
- A artilharia não o fere. Não se constrói na casa em que ele está, no chão ou em cima.
- Ajustados com as partidas automáticas (eram custo 120 e ameaça a até 4 casas): custo 90, vida 220, dano 9, 4 tiros por segundo, alcance 3 (3,5 de cima),
  velocidade 1,6 (mais rápido que a linha de frente, mais lento que o Scout).

## Tela
- Sétimo cartão com preço e contagem (1/4); desligado no limite ou sem créditos; mostra a volta de quem caiu.
- Barra de vida sobre o soldado ferido. Precisa caber nas três telas testadas.

## Arte
- Modelo já gerado (`art/meshy/soldier-source.glb`), sem novos créditos do Meshy.
- No Blender: separar as pernas, gerar uma versão de perto e uma de longe, comprimir texturas.
- Caminhada feita no código, giro para o alvo, subida e descida do muro, coice e clarão no tiro, queda ao morrer.
  Portão baixa quando ele passa. Sons de fuzil aproveitados do jogo.

## Equilíbrio e verificação
- Continuam valendo, com o soldado de graça: **não construir nada perde** e **só muralha perde**, nas três
  dificuldades; as metas de vitória do Cerco são conferidas com os jogadores simulados.
- Testes de regra: sair só por portão livre, inseto não passar junto, subir e atirar do muro, cair com o muro,
  escolher e trocar de lado, atirar de dentro quando fechado, cair e voltar, voltar no intervalo, buscar o inseto na
  base, resultado repetível.
- Partida automática com mouse e teclado, capturas e medidas nas três telas, modo de trilha sem mudança.

## Substitui
A linha "Fora do escopo: soldados" e a regra "os portões não abrem" do projeto do modo Cerco, somente para o soldado.

## Fica a critério de quem construir
Organização dos arquivos, algoritmo de caminho, ritmo exato das rajadas e da caminhada, posição do cartão.
