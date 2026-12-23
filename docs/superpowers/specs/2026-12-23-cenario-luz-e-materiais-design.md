# Cenário: a luz e os materiais dos prédios no resto da cena

Data: 2026-12-23. O dono aprovou estender ao cenário o que foi feito nos prédios (`2026-12-23-predios-luz-e-materiais-design.md`).

## O que entra (`src/render/sceneryLight.ts`)

| Parte | O que muda |
|---|---|
| Pedras, tocas, basalto, gelo, entulho de mina | Cantos suavizados sem perder a lasca, camadas de rocha, trincas, e a poeira (ou neve) da fase no topo e no pé |
| Chão e estrada | Relevo fino, rugosidade variada, luz do céu da fase; escurece em volta das pedras |
| Ácido e lama | Superfície irregular que se move devagar e reflete o céu |
| Fungos, paredes do ninho, trilhos, musgo | Relevo e luz da fase |
| Desktop | A oclusão em espaço de tela passa a valer também para pedras e chão |

O celular calcula céu e relevo no shader, sem textura a mais, como nos prédios.

## Regras que valeram

- Nenhum triângulo, chamada ou textura a mais: a margem de triângulos já era de poucos milhares.
- A sombra das pedras no chão fica gravada nas cores dos vértices do terreno ao montar a fase: não custa nada por quadro.
- O relevo do chão é mais fino que os insetos. O enxame tem de se destacar dele, e o teste de leitura do pântano mede isso.
- As marcas de construção do cerco continuam tinta lisa: a poeira das pedras as escondia.

## O que fica de fora

- Antisserrilhado temporal, borrão de movimento e reflexo em espaço de tela.
- Folhagem (leques, brotos), ovos, chapas de construção, torres e insetos.
- A forma das pedras: continuam com poucos triângulos, e de muito perto a silhueta mostra isso.

## Resultado medido

- Pior onda avançada: celular 296 mil triângulos, 154 chamadas, 40 texturas; desktop 543 mil, 203 e 55. Tetos iguais.
- Programas de shader na partida: 64 no desktop e 59 no celular, um a menos em cada.
- Contraste do enxame contra o chão do pântano (mediana; mínimo exigido 9): desktop de 12,7 para 15,0; celular de 11,4 para 12,8.
- Tempo por quadro sem placa de vídeo, contra a versão só com prédios: celular igual, dentro da variação da medida; desktop de 0% a +14%.
  Taxa de quadros em aparelho real ainda não foi medida.
