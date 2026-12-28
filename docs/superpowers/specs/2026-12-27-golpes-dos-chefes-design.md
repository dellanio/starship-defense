# Golpes dos chefes e fechamento dos atos

Data: 2026-12-27. Pedido do dono: verificar se falta implementar algo no jogo e, se faltar, começar.

## O que faltava

O projeto da campanha (`2026-12-01-campanha-design.md`) promete chefes com aviso, golpe e janela de revide. Só o Ram e a Queen tinham luta própria.
Os outros sete eram o mesmo inseto, maior e com mais vida. Também faltavam os fechamentos dos Atos II e III.

## O ciclo (`src/sim/blows.ts`)

1. **Aviso, 2,2 s.** O chefe para, em guarda (leva metade do dano), e o alvo aparece marcado no chão.
2. **Golpe.**
3. **Sem guarda, 3 s.** Sem blindagem, e cada tiro vale 1,3 vez.

Repete a cada 9 s, ou 6 s abaixo de metade da vida. Um **Ataque** que acerta o chefe, ou um **PEM**, durante o aviso quebra o golpe: ele não sai, e a
janela dura 5 s. É a decisão nova: guardar a artilharia para o chefe ou gastar no enxame.

| Fase | Chefe | Golpe |
|---|---|---|
| 1 | Pack Leader | Apressa os insetos em volta por 5 s |
| 2 | Salt Tyrant | Ácido em três torres: 4 s sem atirar, estrutura ferida |
| 4 | Foreman | Pancada em volta: fere muros e torres, trava as armas |
| 5 | Matriarch | Põe seis filhotes à frente dela na estrada |
| 6 | Tunneler | Cava sob a torre mais próxima: 6 s sem atirar |
| 7 | Stormwing | Rajada: trava as torres por onde passa |
| 8 | Reaper | Marca a torre mais cara: 7 s sem atirar, perde um terço da vida |

O golpe vai com o nome do chefe: Foreman, Reaper e Matriarch voltam na fase 10 com o deles. Jogo livre não muda.

## Diferenças para o projeto antigo

- A Matriarch não põe ovos que o jogador possa marcar: os filhotes nascem no fim do aviso. Quebrar o golpe faz o papel de destruir os ovos.
- O Reaper trava e fere a torre, não a destrói. Perder a torre mais cara em 2 s, sem resposta possível para quem gastou o Ataque, seria punição, não decisão.

## Resultado medido

Os jogadores simulados experientes aprenderam a quebrar o golpe com o Ataque ou o PEM. A vida dos insetos foi recalibrada nas fases 1, 4, 6, 7, 8 e 10
(Commander, Ace ou ambos), porque o chefe parado mudou o tempo das lutas. As 53 verificações de equilíbrio passam.

| Fase | Commander experiente | Ace experiente | Commander casual |
|---|---|---|---|
| 1 | 80% | 40% | 0% |
| 2 | 70% | 40% | 0% |
| 4 | 70% | 60% | 0% |
| 5 | 70% | 55% | 0% |
| 6 | 80% | 50% | 0% |
| 7 | 75% | 45% | 0% |
| 8 | 70% | 40% | 0% |
| 10 | 70% | 40% | 0% |

- Nos cercos a taxa muda muito com um centésimo de vida: são 10 sementes por medida. Vale como faixa, não como número exato.
- Celular, pior onda do ninho: 299 mil triângulos (teto 300 mil). Veias, ovos e gotas do cenário usam malhas mais simples no celular para pagar os
  filhotes da Matriarch.
- Falta uma pessoa jogar: nenhum teste diz se o aviso de 2,2 s dá tempo de reagir.
