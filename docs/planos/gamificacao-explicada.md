# Gamificação explicada

Situação: Em andamento · Onde: branch `gamificacao-explicada-23-12` · Atualizado: 23/12/2026

## Objetivo
Em Configurações › Gamificação o treinador entende como tudo funciona (patentes, XP, sequência, emblemas e ranking) e vê
quantos alunos estão em cada parte; o aluno lê a mesma explicação em Conquistas › Como funciona. Nenhuma regra muda.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| E1 | Fonte dos números | Só a API (`GET /consultoria/gamificacao/regras` e `GET /aluno/gamificacao/regras`), dos mesmos lugares que calculam | Gustavo |
| E2 | Layout | Chaves com exemplo no topo (23/12, no lugar da prévia do Início); cartões 2 a 6 em 2 colunas na tela larga (área útil de 1240 px ou mais), 1 abaixo | Gustavo |
| E3 | Patentes | 8 em linha (lista no celular); tocar abre divisões, tempo estimado e alunos | Gustavo |
| E4 | Emblemas | Galeria por família com filtro de família e raridade. As famílias nascem fechadas com os desenhos à vista (regra 4.8) e o filtro abre as que têm resultado | Gustavo (galeria) · execução (fechadas) |
| E5 | Aluno | "Como funciona" abre numa folha; sem número de outros alunos e sem os secretos; some com a gamificação desligada | Gustavo |
| E6 | Tempo estimado | "Cerca de", treinando 4 vezes por semana; de 2 anos em diante, só anos | Gustavo |

## Passos
- [ ] 1. API: rota de leitura das regras, com contagens só da própria consultoria — commit/run: —
- [x] 2. App: `dominio/explicacaoDaGamificacao`, cartões em `gamificacao/explicacao/`, tela do treinador e folha do aluno — commit/run: —
- [x] 3. Ajuda aponta para "Como funciona" e guias em PDF gerados — commit/run: —
- [x] 4. Testes: valores iguais aos do Java (8 patentes, 4 tipos de XP, 54 emblemas), desligada, sem aluno, aluno sem secretos nem contagens, larguras de 360 a 3440 — commit/run: —
- [x] 5. Filtro Patente na lista de Alunos (`GET /alunos?patente=`, `COMUNIDADE_MODERAR`) e "Ver na lista de alunos" na patente aberta — commit/run: —
- [x] 6. Alunos da patente organizados (branch `alunos-da-patente-23-12`): XP em `AlunoNaPatente`, divisões como filtro, busca, ordem, colunas pela largura do cartão, 12 por página, "Quase lá" e vazios (`dominio/alunosDaPatente`, `DetalheDaPatente`, `AlunosDaPatente`) — commit/run: —
- [x] 7. "O que o aluno vê" em dois cartões iguais, com exemplo fixo no lugar da prévia do Início (`treinador/gamificacao/OQueOAlunoVe`) — commit/run: —

## Fora do escopo
- Mudar pontos, patentes, emblemas ou quem entra no ranking.

## O que ficou para trás
- Nada. Onde o texto pedido divergia do código, a tela segue o código (a regra não mudou): reabrir treino pode tirar também o
  XP da semana; Diário é visto pela equipe com `ALUNO_SENSIVEL_LER`; plano misto exige só os treinos de dia fixo; semana sem
  plano com treino conta na sequência; quem mais fica fora do ranking e o empate; Diamante leva cerca de 1 ano e 3 meses.
