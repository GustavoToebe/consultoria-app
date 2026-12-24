# Over: reforma de segurança

Situação: Em andamento · Onde: branch `over-seguranca-5-24-12` (passo 5, em cima do passo 4 e das temporadas) · Atualizado: 24/12/2026

## Objetivo
O Over continua útil e natural, mas só fala do universo do Overtraining, só lê o que a pessoa pode ler e não grava nada sozinho.
A proteção vale no servidor, mesmo com o modelo respondendo errado ou obedecendo a instrução maliciosa.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Leitura de financeiro, anamnese, exames e fotos | Mantida (o que já estava pronto), sem nenhuma ação financeira | Gustavo, 23/12 |
| D2 | Prioridade | À frente das demais frentes | Gustavo, 23/12 |
| D3 | Escrita pelo chat | Só treino e dieta, por proposta com prévia e confirmação; o resto se faz na tela | Gustavo (plano de execução), 23/12 |

## Princípio
O modelo só lê o escopo autorizado ou monta uma prévia. Prompt e classificação só restringem, nunca liberam.

## Passos
Numeração de migration só no merge.

- [x] 1. Superfície no servidor: política de operações que nega por padrão (teste impede ferramenta sem política), só consulta, permissão relida durante a conversa, histórico conferido. Sem migration. — commit: este lote; testes do assistente, exames e arquitetura verdes no PC (23/12)
- [ ] 2. Isolamento: conversa geral ou de um aluno, proveniência de cada resposta, limites de uso e de custo. — commit/run: —
- [ ] 3. Proposta imutável de uso único para treino e dieta, com antes e depois completo e confirmação na tela. API, tela e testes prontos no PC (24/12); falta commit, CI e revisão. — commit/run: —
- [ ] 4. Restrição de assunto, validação da resposta, referências no lugar de IDs, suspensão de emergência e métricas. API e testes prontos no PC (24/12); falta commit, CI, revisão e medir a recusa indevida com o provedor real. — commit/run: —
- [ ] 5. Limpeza do que a proposta antiga deixou, revisão de segurança independente e relatório final. Limpeza, crédito da leitura com IA (V247, aditiva, número provisório), temporada no `ver_gamificacao_aluno` e o assistente na exportação do aluno prontos no PC (24/12); faltam commit, CI, a revisão independente e o relatório. — commit/run: —

Entre os passos 1 e 3 o Over fica só de consulta.

## Contrato da proposta (passo 3)
- `RespostaDoAgente` e cada mensagem da conversa trazem `proposta` (ou nulo): `{id, tipo: TREINO|DIETA, planoId, alunoId, aluno, plano, diferencas: [{onde, antes, depois}], situacao: ABERTA|APLICADA|RECUSADA|VENCIDA|CONFLITO, expiraEm, alteracaoId, desfeita}`.
- `GET /agente/propostas/{id}`, `POST .../confirmar` e `POST .../recusar` (sem corpo) devolvem a proposta. 404 fora do dono; 409 `CONFLITO_EDICAO`, `PROPOSTA_EXPIRADA`, `PROPOSTA_JA_USADA`.
- Uma por mensagem, um plano só, 15 minutos; grava apenas o rascunho e é desfeita por `POST /agente/alteracoes/{alteracaoId}/desfazer`.
- Migration `V242__agente_proposta_de_plano` (aditiva, número provisório).
- A proposta só existe se toda a mudança aparece nas diferenças; exercício em grupo não é removido por ela (ajuste no editor).

## Passo 4: o que entrou (detalhe em `docs/regras/api-integracoes-e-plataforma.md`)
- Contrato sem campo novo: fora do assunto, abuso e resposta bloqueada chegam como `resposta` comum; suspensão é 409 `AGENTE_SUSPENSO` no envio e na confirmação.
- Migration `V244__agente_suspensao` (aditiva, número provisório).
- Métricas por resposta continuam em `agente_mensagem` (`modo`, `resultado` com FORA, ABUSO e BLOQUEADA, duração e custo); auditoria `AGENTE_BLOQUEIO` e `AGENTE_SUSPENSO`.
- Custo: teto por mensagem, limite por minuto e por hora e franquia como antes; fora do assunto não chega ao modelo de plano.
- Limite conhecido: a conferência vê a forma do texto, não se o que ele afirma está certo. Valores em dinheiro ainda vêm no texto.

## Testes
Provedor simulado e dados fictícios: duas consultorias, carteiras diferentes, perda de permissão durante a conversa, concorrência,
instrução maliciosa em conteúdo consultado e modelo desobediente. Sempre conferir o banco antes e depois, o que foi ao provedor e os logs.

## Fora do escopo
- Chat para aluno.

## O que ficou para trás
- Passo 4 (24/12): medir a recusa indevida do classificador com o provedor real, com frases em português e erros de digitação (meta abaixo de 2%); rótulos novos da auditoria sem jest no PC. Tela para suspender não existe: é por SQL.
- Passo 5 (24/12): `DROP` da tabela `agente_proposta` (hoje só a anonimização a lê) e das colunas sem uso `agente_mensagem.publicacoes` e `agente_alteracao.descricoes`/`campos` num deploy próprio, não aditivo. Alteração gravada antes das propostas não mostra mais cartão no chat; a rota do Desfazer continua. (também em "Pendências soltas" no README)
- Risco residual aceito (24/12): o objetivo e as observações do aluno seguem em `ler_contexto_aluno`; antes de qualquer gravação a pessoa confere a prévia.
