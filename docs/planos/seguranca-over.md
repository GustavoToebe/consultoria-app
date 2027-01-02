# Over: reforma de segurança

Situação: passos 1 a 5 concluídos na `main` (PRs #528, #530, #532, #535 e #537); passo 6 na branch `over-sem-trava` · Atualizado: 24/12/2026

## Objetivo
O Over continua útil e natural, mas só fala do universo do Overtraining, só lê o que a pessoa pode ler e não grava nada sozinho.
A proteção vale no servidor, mesmo com o modelo respondendo errado ou obedecendo a instrução maliciosa.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Leitura de financeiro, anamnese, exames e fotos | Mantida (o que já estava pronto), sem nenhuma ação financeira | Gustavo, 23/12 |
| D2 | Prioridade | À frente das demais frentes | Gustavo, 23/12 |
| D3 | Escrita pelo chat | Só treino e dieta, por proposta com prévia e confirmação; o resto se faz na tela | Gustavo (plano de execução), 23/12 |
| D4 | Anamnese, exames e fotos na mesma mensagem da proposta | Liberado, para ajuste de plano de treino e de dieta; cai a trava "quem leu dado de saúde não propõe" | **decisão do Gustavo, 24/12** |
| D5 | Antes de revisar um plano | O Over consulta sozinho o que ajuda e mostra na prévia "O que levei em conta" (dado e origem) | decisão do Gustavo, 24/12 |
| D6 | Opção na ficha | "Não usar IA com os dados de saúde deste aluno", desligada por padrão | decisão do Gustavo, 24/12 |
| D7 | Teto de créditos por mensagem | 300 (era 200): duas datas de fotos, exames e o ajuste não cabiam com folga | decisão do Gustavo, 24/12 (autorizou se preciso) |

## Princípio
O modelo só lê o escopo autorizado ou monta uma prévia. Prompt e classificação só restringem, nunca liberam.

## Passos
Numeração de migration só no merge.

- [x] 1. Superfície no servidor: política de operações que nega por padrão (teste impede ferramenta sem política), só consulta, permissão relida durante a conversa, histórico conferido. Sem migration. — PR #528
- [x] 2. Isolamento: conversa geral ou de um aluno, proveniência de cada resposta, limites de uso e de custo. — PR #530
- [x] 3. Proposta imutável de uso único para treino e dieta, com antes e depois completo e confirmação na tela. — PR #532
- [x] 4. Restrição de assunto, validação da resposta, referências no lugar de IDs, suspensão de emergência e métricas. — PR #535 (publicado junto com o #536). Falta medir a recusa indevida com o provedor real.
- [x] 5. Limpeza do que a proposta antiga deixou, revisão de segurança independente, temporada no `ver_gamificacao_aluno` e o assistente na exportação do aluno (V247). — PR #537 (247e13387)

- [ ] 6. Sem a trava de dado de saúde (D4 a D7): consulta por conta própria, lesões e respostas de atualizações, "O que levei em conta", oferta de continuar na conversa do aluno, opção da ficha (V353, número provisório), aceite conferido em todo caminho que manda dado de saúde ao provedor e teto de 300. Aguarda lote, e o aviso de privacidade atualizado antes de publicar (não é desta branch).

Entre os passos 1 e 3 o Over fica só de consulta.

## Contrato da proposta (passo 3)
- `RespostaDoAgente` e cada mensagem da conversa trazem `proposta` (ou nulo): `{id, tipo: TREINO|DIETA, planoId, alunoId, aluno, plano, diferencas: [{onde, antes, depois}], situacao: ABERTA|APLICADA|RECUSADA|VENCIDA|CONFLITO, expiraEm, alteracaoId, desfeita}`.
- `GET /agente/propostas/{id}`, `POST .../confirmar` e `POST .../recusar` (sem corpo) devolvem a proposta. 404 fora do dono; 409 `CONFLITO_EDICAO`, `PROPOSTA_EXPIRADA`, `PROPOSTA_JA_USADA`.
- Uma por mensagem, um plano só, 15 minutos (plano novo: 60, renovados a cada `/escolhas`); grava apenas o rascunho e é desfeita por `POST /agente/alteracoes/{alteracaoId}/desfazer`.
- Migration `V242__agente_proposta_de_plano` (aditiva).
- A proposta só existe se toda a mudança aparece nas diferenças; exercício em grupo não é removido por ela (ajuste no editor).
- **Plano novo (A4 do `over-do-treinador-24-12.md`, V366):** `proposta.novo` (nulo nas demais) = `{treino | dieta (conteúdo do editor), porQue: [string], fontes: [{id, nome}], naoEncontrados: [{uid, onde, nome, candidatos: [{id, nome}]}]}`; `planoId` nulo até aplicar, `diferencas` vazia, sem situação `CONFLITO`. `POST .../escolhas {escolhas: [{uid, bibliotecaId | null = tirar}]}` devolve a prévia atualizada (404 item fora da pendência ou da biblioteca). `confirmar` aceita `{pastaId}` opcional (padrão: pasta aberta mais nova), cria um rascunho novo e responde 409 `PROPOSTA_COM_PENDENCIA` ou `ALUNO_SEM_PASTA`. Desfazer arquiva o rascunho se ninguém o editou.

## Passo 4: o que entrou (detalhe em `docs/regras/api-integracoes-e-plataforma.md`)
- Contrato sem campo novo: fora do assunto, abuso e resposta bloqueada chegam como `resposta` comum; suspensão é 409 `AGENTE_SUSPENSO` no envio e na confirmação.
- Migration `V244__agente_suspensao` (aditiva).
- Métricas por resposta continuam em `agente_mensagem` (`modo`, `resultado` com FORA, ABUSO e BLOQUEADA, duração e custo); auditoria `AGENTE_BLOQUEIO` e `AGENTE_SUSPENSO`.
- Custo: teto por mensagem, limite por minuto e por hora e franquia como antes; fora do assunto não chega ao modelo de plano.
- Limite conhecido: a conferência vê a forma do texto, não se o que ele afirma está certo. Valores em dinheiro ainda vêm no texto.

## Passo 6: o que entrou (detalhe em `docs/regras/api-integracoes-e-plataforma.md` e `api-aluno-ficha-e-dados.md`)
- Contrato: `proposta.consideracoes: [{dado, origem}]`, `alunoSugerido: {id, nome}` na resposta (01/01/2027: virou a lista `alunosSugeridos`), `AlunoDetalhe.semIaNaSaude` e `PUT /alunos/{id}/ia-nos-dados-de-saude {naoUsar}`.
- A proteção contra instrução em texto do aluno é o que já valia: texto lido é dado, ferramenta com permissão e escopo da pessoa, prévia completa, clique, só rascunho e Desfazer.
- Portão único do dado de saúde: `alunos/SaudeNaIa` (aceite, ativo, acesso ligado, opção da ficha), nas ferramentas, no histórico que leu saúde, na leitura de exame e no "Trazer pronto" do plano de um aluno.
- Lembrete na conversa: com o aluno em foco barrado pelo portão, o campo avisa para não escrever dados de saúde dele (`GET /agente/alunos/{alunoId}/saude`, só `bloqueada`).
- Limites conhecidos: o servidor confere que a origem citada foi lida na mensagem, não que o texto do dado esteja certo; o que a equipe digita na conversa e nas preferências vai à IA como foi escrito; a importação assistida de documentos não identifica aluno, então não há o que conferir nela.

## Testes
Provedor simulado e dados fictícios: duas consultorias, carteiras diferentes, perda de permissão durante a conversa, concorrência,
instrução maliciosa em conteúdo consultado e modelo desobediente. Sempre conferir o banco antes e depois, o que foi ao provedor e os logs.

## Fora do escopo
- Chat para aluno.

## O que ficou para trás
- Passo 4 (24/12): medir a recusa indevida do classificador com o provedor real, com frases em português e erros de digitação (meta abaixo de 2%); rótulos novos da auditoria sem jest no PC. Tela para suspender não existe: é por SQL.
- Passo 5 (24/12): `DROP` da tabela `agente_proposta` (hoje só a anonimização a lê) e das colunas sem uso `agente_mensagem.publicacoes` e `agente_alteracao.descricoes`/`campos` num deploy próprio, não aditivo. Alteração gravada antes das propostas não mostra mais cartão no chat; a rota do Desfazer continua. (também em "Pendências soltas" no README)
- O objetivo e as observações do aluno em `ler_contexto_aluno` passam pelo portão de `SaudeNaIa` (passo 6).
