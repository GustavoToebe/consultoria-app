# Assistente de IA com mais autonomia

Situação: Em andamento (passos 1 a 3 feitos na API e no app; falta revisão independente, CI e subida) · Onde: assistente-over-22-12 · Atualizado: 22/12/2026

## Objetivo
O assistente (Over) passa a fazer o que a equipe pede, inclusive publicar, sempre pedindo confirmação no que chega ao aluno. A auditoria mostra que foi o Over.

Origem: na primeira conversa real (22/12), "publique as coisas do Gustavo Cesar" recebeu "não consigo publicar nada".

## Como ele decide
| Tipo de pedido | O que o Over faz |
| --- | --- |
| Mexe só em rascunho (dá para desfazer) | Faz na hora, como hoje, com **Desfazer** |
| Chega ao aluno (publicar, enviar) | Prepara, mostra o resumo e um botão **Confirmar**. Só o clique executa |
| Cobrança, excluir plano nunca publicado, acesso do aluno ao app | Só propõe, com duas confirmações no cartão ([assistente-acoes-sensiveis.md](assistente-acoes-sensiveis.md)) |
| Outras ações de dinheiro ou exclusão, anonimizar, permissões da equipe, disparo em massa | Não faz; diz onde fazer na tela |

A confirmação é um botão, não um "sim" escrito na conversa: o modelo pode entender errado, e um texto dentro da ficha do aluno poderia tentar mandá-lo confirmar. Quem executa é o servidor, pela rota que já existe, com a permissão de quem clicou.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| A1 | Mais autonomia, com confirmação | Sim | Gustavo, 22/12 |
| A2 | Auditoria mostra que foi o Over | Sim | Gustavo, 22/12 |
| A3 | Publicar pelo chat só com botão | Proposto | aberta |
| A4 | Dinheiro, exclusão e acesso do aluno: só com dupla confirmação e nos logs ([plano próprio](assistente-acoes-sensiveis.md)); massa e permissões da equipe ficam fora | Sim | Gustavo, 22/12 (dinheiro, exclusão e acesso); massa e permissões fora é proposta a confirmar |

## Passos
- [ ] 1. **Auditoria com o nome do Over.** Hoje grava "O assistente alterou o rascunho…" no nome da pessoa (`RascunhosDoAgente`). Passa a gravar com o nome do agente e a marcar a origem "Over, a pedido de <pessoa>", inclusive na publicação feita pelo botão do chat (`Auditoria`, `OrigemDoAcesso`, tela de auditoria). A pessoa continua registrada: é ela quem responde. Aceite: publicar pelo chat e pelo editor aparecem diferentes. — commit/run: — (API e app feitos na branch, sem CI; `AgenteAutonomiaIntegrationTest`, `e2e/assistente-autonomia.spec.ts`)
- [ ] 2. **Publicar a pedido.** Ferramenta nova `preparar_publicacao` (nunca publica): devolve o cartão com **Publicar** mesmo sem alteração na conversa, reusando `CartaoAlteracaoRascunho` e `publicarRascunho` (avisos e erros continuam valendo). Vários planos: um cartão por plano. Ajustar `PromptDoAgente` para ele parar de dizer que não consegue. Só quem tem a permissão de publicar vê o botão. Aceite: a frase da origem gera os cartões; sem clique nada muda. — commit/run: — (API e app feitos na branch, sem CI; `AgenteAutonomiaIntegrationTest`, `e2e/assistente-autonomia.spec.ts`)
- [ ] 2b. **Histórico de conversas.** O servidor já guarda por 90 dias, mas não há lista: ao começar outra conversa, a anterior some da tela. Rota para listar as conversas de quem está logado (cada pessoa só as suas) e um botão **Conversas** no painel para reabrir. Aceite: recarregar a página e reabrir a conversa anterior. — commit/run: — (API e app feitos na branch, sem CI; `AgenteAutonomiaIntegrationTest`, `e2e/assistente-autonomia.spec.ts`)
- [ ] 3. **Mais ferramentas de rascunho** que o passo 2 do plano original deixou de fora: repetir a pasta no próximo ciclo, aplicar modelo ao aluno, observação e tags, água e orientações da dieta. — commit/run: — (API e app feitos na branch, sem CI; `AgenteAutonomiaIntegrationTest`, `e2e/assistente-autonomia.spec.ts`)
- [ ] 4. **Outras ações com Confirmar** (pedir atualização ao aluno, marcar na agenda, cadastrar aluno): escolher quais depois de usar os passos 1 a 3. — commit/run: —

Ordem: 1 e 2 juntos (a publicação pelo chat já nasce auditada). Passo 1 e 2 mexem em auditoria e permissão: revisão independente antes de subir.

## Contrato de API para o app (passos 1, 2, 2b e 3)

### Publicar pelo chat (passos 1 e 2)
- `POST /agente/conversas/{id}/mensagens` e `GET /agente/conversas/{id}` passam a trazer, por resposta ou mensagem, `publicacoes: Publicacao[]` (vazia se não houver).
  - `Publicacao { tipo: 'TREINO'|'DIETA', planoId, alunoId, titulo, versao: number, aPublicar: boolean }`. O app publica com essa `versao`: se o rascunho mudou depois do cartão, a rota responde 409 `CONFLITO_EDICAO`. Um cartão por item, com **Publicar** só se `aPublicar` e o perfil tem a permissão de publicar. Nada foi publicado.
- `AlteracaoDoAgente` (também na volta do Desfazer) ganha `aPublicar: boolean` (o plano ainda tem rascunho não publicado), para a conversa reaberta não oferecer publicar de novo.
- Quem publica são as rotas comuns (`POST /planos-treino/{id}/publicar`, `/planos-dieta/{id}/publicar`, `/pastas/{id}/publicar`). O botão do cartão manda o cabeçalho **`X-Treinos-Agente-Mensagem: <mensagemId>`** (liberado no CORS). Só muda o rótulo da auditoria: vale se a mensagem é de uma conversa de quem está logado e propôs ou alterou aquele plano; senão é ignorado em silêncio.

### Auditoria (passo 1)
- `GET /auditoria`: cada evento ganha `aPedidoDe: string | null`. Quando preenchido (ação do assistente), `nomeUsuario` é o nome do assistente, `usuarioPerfil` é `null` e `origem` é `"<assistente>, a pedido de <pessoa>"`. O filtro por pessoa continua achando o evento pela pessoa.
- Ação nova: `AGENTE_MODELO_APLICADO` (entidade `PASTA`), a espelhar em `acoesAuditoria.ts` e `categoriasDeAuditoria.ts` (Planos).

### Conversas (passo 2b)
- `GET /agente/conversas` (`AGENTE_USAR`): `[{ id, titulo, alunoContextoId, criadoEm, atualizadoEm }]`, só as de quem está logado, com mensagem, mais recentes primeiro, até 50. `titulo` é o começo do primeiro pedido (80 caracteres). Sessão de suporte da Central recebe lista vazia.
- Reabrir: o `GET /agente/conversas/{id}` de sempre; enviar continua na mesma conversa.

### Ferramentas novas (passo 3; sem mudança de contrato além de `etapas`)
| Ferramenta | O que grava | Permissão | Desfazer |
| --- | --- | --- | --- |
| `definir_agua_dieta`, `definir_orientacao_dieta` | rascunho da dieta | `DIETA_LER`, `DIETA_ALTERAR` | sim (cartão de alteração) |
| `repetir_pasta_no_proximo_ciclo` | pasta nova em rascunho (não finaliza a origem) | `PASTA_ALTERAR` e alterar o tipo de cada plano | não; apaga na tela |
| `aplicar_modelo_ao_aluno` (pelo nome do modelo) | planos em rascunho | `MODELO_APLICAR` e o que a rota comum exige | não; apaga na tela |
| `acrescentar_observacao_aluno` | acrescenta à observação da ficha, nunca substitui | `ALUNO_ALTERAR`, `ALUNO_SENSIVEL_ALTERAR` | não; edita na ficha |
| `alterar_tags_aluno` (só tags que já existem) | tags da ficha | `ALUNO_ALTERAR` | pedir o inverso |

Travas (revisão de 22/12): escrita em até **3 alunos distintos por mensagem** (ficha, pasta, modelo, treino e dieta); a observação só é gravada se o pedido da própria mensagem falar em anotar, registrar ou observação; repetir o pedido não duplica pasta (mesmo aluno, título e início); problema de medicação ou ergogênico vai ao modelo só como aviso genérico.

À Anthropic passa a ir, na leitura do aluno, `aPublicar` e `pastaId` de cada plano. Não há tipo novo de dado pessoal: a observação da ficha já ia na leitura do aluno (com `ALUNO_SENSIVEL_LER`) e agora inclui o que o assistente acrescentar; o texto ditado vai na própria conversa; tags e nomes de modelos não são lidos.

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
