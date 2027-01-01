# Interessados: aceitos à vista, profissão e CRM mais completo (v3)

Situação: Em andamento · Onde: branch `interessados-4a7` (entregas 1 a 7 juntas) · Atualizado: 29/12/2026

## Objetivo
Quem atende acha os aceitos sem abrir o filtro, vê e filtra por profissão e ganha um CRM que avisa e acompanha.
Pedido do Saraiva e da equipe dele (28/12). Continua o [v2](interessados-crm-v2-21-12.md). Sete entregas, cada uma no próprio PR, nesta ordem.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Encerrados (recusadas + desistentes) | `?situacao=ENCERRADAS`, resolvido no servidor; contagem `encerradas` | Pedido; nome do valor pelo Claude |
| 2 | Respostas da inscrição na ficha | `GET /alunos/{alunoId}/inscricao` devolve o detalhe da inscrição; sem `ALUNO_SENSIVEL_LER`, respostas, objetivo e observação seguem nulos | Claude (mantém a regra de 19/10) |
| 3 | Fora do escopo | Sem WhatsApp automático, sem nota automática de interessado, nada muda de etapa, reabre ou aceita sozinho | Pedido |
| 4 | Onde ficam as respostas na ficha | Última linha do cartão Objetivo e observações (já exige `ALUNO_SENSIVEL_LER`); some no 404 | Claude, 29/12 |
| 5 | Nome da caixa do Kanban | "Mostrar aceitas e encerradas": ela mostra as três, e "Encerrados" na faixa não inclui aceitas | Claude, 29/12 |
| 6 | Preenchimento de quem já respondeu | Menu ⋯ de Interessados, "Preencher profissão de quem já respondeu" (`POST /alunos/profissoes/preencher`), só para quem tem as quatro permissões; pode repetir, só preenche o vazio | Claude, 01/01 (item 16 do plano único) |
| 7 | Sugestões em Meus dados do aluno | Não há: a lista das profissões usadas é da equipe; o aluno digita livre | Claude, 29/12 |
| 8 | Onde aparece "Como foi?" | No alto da própria inscrição, aberta logo depois do WhatsApp; "Depois" fecha e não volta a perguntar | Claude, 29/12 |
| 9 | "Não respondeu" com retorno vencido ou de hoje | A nova data vai no mesmo retorno; marcar um segundo deixaria o primeiro atrasado para sempre | Claude, 29/12 |
| 10 | "Reabrir e chamar" | São dois toques: reabrir (com o motivo já escrito) e depois Abrir WhatsApp; o navegador bloqueia a aba aberta depois de esperar a API | Claude, 29/12 |
| 11 | Onde se escolhem os destaques | Em Configurar, na faixa do link, com gravação própria | Claude, 29/12 |

## Passos
- [ ] 1. Achar os aceitos: faixa com contagem, data do aceite e "Abrir ficha", oferta depois de aprovar, respostas na ficha (servidor e tela feitos, e2e `interessados-aceitos.spec.ts`; falta publicar) — commit/run: servidor 60e71041a; tela no próximo commit da branch
- [ ] 2. Profissão: `aluno.profissao`, destino PROFISSAO, preenchimento de quem já respondeu, filtro em Alunos e Interessados (servidor e telas feitos, e2e `profissao.spec.ts`; falta publicar e rodar o preenchimento em cada consultoria) — commit/run: servidor 9886f5f94; telas no próximo commit da branch `interessados-profissao`
- [ ] 3. Avisar na hora: inscrição nova, resumo de retornos, pago antes do aceite, preferências (servidor, sino e preferências feitos, e2e `avisos-de-interessado.spec.ts`; ajuda e novidade feitas; falta publicar) — commit/run: na HEAD da branch `interessados-4a7`
- [ ] 4. "Para fazer agora": uma fila por pessoa, calculada no servidor (servidor e tela feitos, `ParaFazerAgora`, e2e `interessados-dia-a-dia.spec.ts`; falta publicar) — commit/run: servidor na HEAD da branch `interessados-4a7`; tela sem commit
- [ ] 5. Resultado do contato: "Como foi?", tentativas sem resposta, respostas por contatos nos indicadores (servidor e tela feitos, `ComoFoi`, mesmo e2e e `interessados-indicadores.spec.ts`; falta publicar) — commit/run: idem
- [ ] 6. Filtrar pelas respostas: até 3 perguntas em destaque (servidor e tela feitos, `FolhaDosDestaques`, mesmos e2e; falta publicar) — commit/run: idem
- [ ] 7. Depois do aceite (primeiros passos) e depois da perda ("Chamar de novo em") (servidor e tela feitos, mesmo e2e; falta publicar) — commit/run: idem

## Fora do escopo
- Metas, rodízio automático de responsável e exportar planilha: em "Pendências soltas" do [README](README.md).

## O que ficou para trás
- Aceitos continua na ordem da fila (entrada ou reabertura), não na data do aceite: o pedido não pede outra ordem.
