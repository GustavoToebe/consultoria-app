# Assistente de IA com mais autonomia

Situação: Planejando · Onde: main · Atualizado: 22/12/2026

## Objetivo
O assistente (Over) passa a fazer o que a equipe pede, inclusive publicar, sempre pedindo confirmação no que chega ao aluno. A auditoria mostra que foi o Over.

Origem: na primeira conversa real (22/12), "publique as coisas do Gustavo Cesar" recebeu "não consigo publicar nada".

## Como ele decide
| Tipo de pedido | O que o Over faz |
| --- | --- |
| Mexe só em rascunho (dá para desfazer) | Faz na hora, como hoje, com **Desfazer** |
| Chega ao aluno (publicar, enviar) | Prepara, mostra o resumo e um botão **Confirmar**. Só o clique executa |
| Dinheiro, apagar ou anonimizar, permissões, disparo em massa | Não faz; diz onde fazer na tela |

A confirmação é um botão, não um "sim" escrito na conversa: o modelo pode entender errado, e um texto dentro da ficha do aluno poderia tentar mandá-lo confirmar. Quem executa é o servidor, pela rota que já existe, com a permissão de quem clicou.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| A1 | Mais autonomia, com confirmação | Sim | Gustavo, 22/12 |
| A2 | Auditoria mostra que foi o Over | Sim | Gustavo, 22/12 |
| A3 | Publicar pelo chat só com botão | Proposto | aberta |
| A4 | Dinheiro, exclusão, permissões e massa ficam fora | Proposto | aberta |

## Passos
- [ ] 1. **Auditoria com o nome do Over.** Hoje grava "O assistente alterou o rascunho…" no nome da pessoa (`RascunhosDoAgente`). Passa a gravar com o nome do agente e a marcar a origem "Over, a pedido de <pessoa>", inclusive na publicação feita pelo botão do chat (`Auditoria`, `OrigemDoAcesso`, tela de auditoria). A pessoa continua registrada: é ela quem responde. Aceite: publicar pelo chat e pelo editor aparecem diferentes. — commit/run: —
- [ ] 2. **Publicar a pedido.** Ferramenta nova `preparar_publicacao` (nunca publica): devolve o cartão com **Publicar** mesmo sem alteração na conversa, reusando `CartaoAlteracaoRascunho` e `publicarRascunho` (avisos e erros continuam valendo). Vários planos: um cartão por plano. Ajustar `PromptDoAgente` para ele parar de dizer que não consegue. Só quem tem a permissão de publicar vê o botão. Aceite: a frase da origem gera os cartões; sem clique nada muda. — commit/run: —
- [ ] 2b. **Histórico de conversas.** O servidor já guarda por 90 dias, mas não há lista: ao começar outra conversa, a anterior some da tela. Rota para listar as conversas de quem está logado (cada pessoa só as suas) e um botão **Conversas** no painel para reabrir. Aceite: recarregar a página e reabrir a conversa anterior. — commit/run: —
- [ ] 3. **Mais ferramentas de rascunho** que o passo 2 do plano original deixou de fora: repetir a pasta no próximo ciclo, aplicar modelo ao aluno, observação e tags, água e orientações da dieta. — commit/run: —
- [ ] 4. **Outras ações com Confirmar** (pedir atualização ao aluno, marcar na agenda, cadastrar aluno): escolher quais depois de usar os passos 1 a 3. — commit/run: —

Ordem: 1 e 2 juntos (a publicação pelo chat já nasce auditada). Passo 1 e 2 mexem em auditoria e permissão: revisão independente antes de subir.

## Fora do escopo
- Publicar sozinho, sem clique.
- Cobrança de créditos pela Central (plano `assistente-operacional-ia.md`, passo 5).

## O que ficou para trás
- Ler peso, anamnese e check-in: manda mais dado de saúde à Anthropic e pede ajuste no aviso de privacidade.

## Onde mexer (base `origin/main` em 22/12)
| Passo | Arquivos principais |
| --- | --- |
| 1 | API: `agente/RascunhosDoAgente.java` (eventos `AGENTE_RASCUNHO_*`), `agente/identidade/MemoriaDoAgente.java` (nome do agente), `auditoria/Auditoria.java` e `OrigemDoAcesso.java`; app: tela de auditoria e `acoesAuditoria.ts`. A publicação pelo botão chega pela rota comum: falta a API saber que veio do chat (dado validado no servidor, só para o rótulo, nunca para permissão) |
| 2 | API: `agente/ferramentas/` (ferramenta nova), `PromptDoAgente.java`, resposta em `AgenteDtos.java`; app: `treinador/agente/CartaoAlteracaoRascunho.tsx`, `rascunhoNaTela.ts`, `dominio/agente.ts`. Publicação de pasta inteira: `PastaController.publicar` |
| 2b | API: `agente/AgenteController.java` (hoje só cria e lê uma conversa); app: `ProvedorDoAgente.tsx` (a conversa mora só em memória) e `PainelDoAgente.tsx` |

Verificação: `AgenteIntegrationTest`, `ArquiteturaTest`, `dominio/agente.test.ts` e a e2e do painel. Passo que mande dado novo à Anthropic atualiza a seção 5 do aviso de privacidade.
