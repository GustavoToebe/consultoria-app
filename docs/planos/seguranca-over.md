# Over: reforma de segurança

Situação: Em andamento · Onde: branch `over-seguranca-23-12` · Atualizado: 23/12/2026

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
- [ ] 3. Proposta imutável de uso único para treino e dieta, com antes e depois completo e confirmação na tela. — commit/run: —
- [ ] 4. Restrição de assunto, validação da resposta, referências no lugar de IDs, suspensão de emergência e métricas. — commit/run: —
- [ ] 5. Limpeza do que a proposta antiga deixou, revisão de segurança independente e relatório final. — commit/run: —

Entre os passos 1 e 3 o Over fica só de consulta.

## Testes
Provedor simulado e dados fictícios: duas consultorias, carteiras diferentes, perda de permissão durante a conversa, concorrência,
instrução maliciosa em conteúdo consultado e modelo desobediente. Sempre conferir o banco antes e depois, o que foi ao provedor e os logs.

## Fora do escopo
- Chat para aluno.

## O que ficou para trás
- (cada sobra também vai para "Pendências soltas" no README)
