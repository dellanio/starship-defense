# Prédios: luz do céu, relevo e sombra de contato

Data: 2026-12-23. Pedido do dono: elevar a renderização a "padrão AAA", primeiro só nos prédios, para ele conferir. Desktop completo, celular leve.

"Prédio" é toda construção: base, bunker e muro da trilha, muros, portões e postos do cerco, quarteirões, casas e ruínas da cidade, bomba e o marco
de cada fase. As torres do jogador, o chão, as rochas e os insetos não mudam nesta etapa.

## O que entra

| Técnica | Desktop | Celular |
|---|---|---|
| Luz por imagem HDR | O céu, o chão e a luz principal da fase, desenhados uma vez e filtrados (PMREM) | O mesmo céu calculado no shader |
| Reflexos | Do mapa HDR da fase, borrados pela rugosidade | Do céu calculado |
| Relevo e rugosidade | Textura gerada de 256 px, projetada nos três eixos | Ruído calculado no shader |
| Sujeira | Escorridos, trincas, respingo perto do chão | Escorridos e respingo |
| Sombra de contato | Manchas no chão, pé das paredes escurecido e oclusão em espaço de tela | Manchas e pé das paredes |
| Profundidade | Névoa baixa entre prédios distantes | Igual |

Os quarteirões do cerco ganham andares, janelas (vidro, quebradas, algumas acesas) e platibanda, desenhados no material, sem mais geometria.

## Por que assim

- O celular já usava 40 de 40 texturas; por isso luz e relevo ali não usam nenhuma. O teto não muda.
- A oclusão usa a profundidade já desenhada: não redesenha a cena. Os materiais de prédio marcam o alfa com 0, e o passe só escurece o que tem a marca.
  É o primeiro efeito a sair quando a taxa de quadros cai.
- O ganho da luz compensa o brilho de cada céu, para um prédio à noite continuar legível.
- Arquivos HDRI de bibliotecas não foram usados: a rede do ambiente os bloqueia, e um céu alheio não combinaria com as dez fases.

## O que fica de fora

- Antisserrilhado temporal e borrão de movimento: tratam a imagem inteira, e prédio não se move. Só fazem sentido se a etapa for estendida à cena toda.
- Reflexo em espaço de tela: não aparece em concreto áspero.
- Tone mapping ACES e bloom discreto já existiam e continuam iguais.

## Resultado medido

- Pior quadro de onda avançada: desktop 593 mil triângulos, 210 chamadas, 55 texturas (tetos 600 mil, 300, 60); celular 293 mil, 157 e 40
  (tetos 300 mil, 160, 40). Nenhum teto mudou.
- Tempo por quadro numa máquina sem placa de vídeo, contra a versão anterior: celular de -2% a -4%; desktop de +5% (pântano) a +28% (cidade).
  Taxa de quadros em aparelho real ainda não foi medida.
- O último passe da imagem (tone mapping) foi embutido no anterior: um passe de tela cheia a menos em todos os aparelhos.
