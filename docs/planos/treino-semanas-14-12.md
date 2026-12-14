# Treino separado por semanas (lote 3B, Plano-Mestre 14/12, D5)

Situação: Em andamento · Onde: branch `lote/treino-semanas` (de `integra/fase2`) · Atualizado: 14/12/2026

## Objetivo
O treinador monta um plano com até 8 semanas diferentes (Semana 1, Semana 2…), e não só uma semana que se repete. O aluno abre na semana que corresponde à data (contada desde o início da pasta) e pode trocar de semana à vontade, também sem internet.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Formato (D5) | `ConteudoTreino.semanas` (JSONB, sem migration): com 1 semana as sessões ficam em `sessoes` e não há `semanas`; com 2 a 8, cada `semanas[w].sessoes` guarda as suas e `sessoes` fica `[]`. Qualquer outra forma (uma semana só, mais de 8, raiz e semanas juntas, semana vazia) dá 422 `PLANO_INVALIDO` | Plano-Mestre 14/12 |
| 2 | Leitura do plano inteiro | `ConteudoTreino.todasAsSessoes()` na API e `todasAsSessoes` (`dominio/semanasDoTreino.ts`) no app; `sessoesPorCaminho()` dá o caminho `semanas[w].sessoes[i]` da validação | Claude (lote 3B) |
| 3 | uids | Únicos no plano todo (todas as semanas); "+ Adicionar semana" copia a semana aberta com uids novos (`dominio/adicionarSemana.ts`) | Plano-Mestre 14/12 |
| 4 | Semana sugerida ao aluno | `floor(dias desde treino.inicio / 7) % semanas` (2 semanas = alterna; depois da última volta à Semana 1); antes do início ou sem início, Semana 1. `treino.inicio` é o período da pasta | Claude, a confirmar |
| 5 | Troca de semana do aluno | `?semana=N` na tela Treino (abas "Semana N", a sugerida com "Agora"); só muda o que ele vê, o registro aponta para o uid da sessão e continua idempotente | Plano-Mestre 14/12 |
| 6 | Início do aluno, prévia "Ver como o aluno", Frequência do treinador | Início e prévia usam a semana sugerida; o "Treinos previstos" da Frequência usa a Semana 1 (`shortcut:` no `CartaoFrequencia`) | Claude, a confirmar |
| 7 | XP e progresso da semana | Contam pela semana do plano com mais sessões feitas na semana do calendário (empate = a primeira, ou a sugerida no app) | Claude, a confirmar |
| 8 | Receita de plano com semanas aplicada no editor | Traz só a Semana 1 (`shortcut:` em `aplicarReceitaDePlano`); a prévia do "Usar semana" mostra a Semana 1 e avisa "Este modelo tem N semanas: aqui entra só a Semana 1."; a linha do modelo (`metadadosDoModelo`) conta o plano todo com "N semanas · " na frente, porque o "Aplicar ao aluno" da API leva todas | Claude, a confirmar |
| 9 | Itens do plano (atualização) | Os nomes de exercício se repetem por semana (sem deduplicar, como as variações da dieta) | Claude, a confirmar |
| 10 | Contadores do editor | "Sessões" e Resumo da semana contam a semana aberta; o botão da validação ("Pronto para publicar" / "N problemas") e os pontos para revisar contam o plano todo, e "ir à pendência" abre a semana dela; o ícone de erro na aba da semana aparece sempre (validação local e servidor), não só depois da 1ª tentativa (revisão de 14/12) | Claude, a confirmar |
| 11 | Modelo "Dia de treino" (`SESSAO_TREINO`) | Uma sessão na raiz e sem `semanas` (nem lista vazia), senão 400 | Claude (revisão 14/12) |

## Passos
- [x] 1. API: `semanas`, `todasAsSessoes`, validação por semana, leitores (publicação, `IndiceVersao`, execução, XP, notas, itens do plano, avisos) — commit: —
- [x] 2. Contrato e domínio no app (`tipos.ts`, `semanasDoTreino.ts`, `adicionarSemana.ts`, espelho da validação, formato do pacote offline) com testes — commit: —
- [x] 3. Editor: `AbasDeSemanaDoTreino` (abas, "Adicionar semana", "Remover semana" com painel), Resumo da semana por semana, erro leva à semana — commit: —
- [x] 4. Aluno: semana sugerida, troca livre por `?semana=`, Início e prévia — commit: —
- [x] 5. PDF do treino: um bloco por semana; leitura do treinador (`TreinoEmLeitura`) com abas — commit: —
- [ ] 6. e2e da frente e capturas (390 e 1280, três temas) — commit: —

## Fora do escopo
- Importação (planilha, IA, completa), seeds e semanas padrão continuam gerando uma semana só.
- Duplicar ou reordenar semanas (só adicionar a partir da aberta e remover).

## O que ficou para trás
- Capturas e e2e não rodados no lote (Pendências soltas).
- Construtor de 4 argumentos de `ConteudoTreino` grava `semanas` nulo: quem reconstrói o record tem de levar `semanas` (ver AGENTS.md).
