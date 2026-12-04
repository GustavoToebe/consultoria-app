# Integração: consumo da instância (`/consumo`)

Situação: Em andamento · Onde: branch `usabilidade-consumo` (PR com base na `main`) · Atualizado: 04/12/2026

## Objetivo
A Central chama `GET /integracao/v1/instancias/{tenantId}/consumo` e hoje recebe 404 (rota ausente), então a tela "Consumo da instância" e a varredura de Instâncias mostram "Consumo indisponível". A rota passa a existir, com a mesma autenticação HMAC das demais rotas de integração, reaproveitando as contagens do `InstanciaService`.

Parte do pacote 1 de `central/docs/planos/usabilidade-central.md` (execução autônoma de 04/12/2026; PR sem merge nem deploy).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| C1 ★ | Itens do consumo: alunos ativos, membros da equipe e armazenamento das fotos; funcionalidades ativas de `direitos_locais` na lista `funcionalidades` | Claude (leitura do pedido de 04/12; revisar) | Claude |
| C2 ★ | Toda foto grava o tamanho (`atualizacao_foto.tamanho NOT NULL`, V007): o item `armazenamento_mb` (código da Central, valor em bytes) soma as fotos de atualização e anamnese ligadas e não removidas, `pendentes=0`, sem limite (o app não barra armazenamento); `sessao_midia` e imagens no banco ficam de fora | Claude (conferido no esquema em 04/12; revisar) | Claude |
| C3 | Branch + PR em vez de trabalhar na `main` | Pedido explícito do Gustavo (04/12) | Gustavo |
| C4 ★ | `funcionalidades` em maiúsculas e só as do catálogo (`RecursosDoApp`), como o `PlanoDaConsultoria` lê | Claude | Claude |
| C5 ★ | Consultoria sem linha em `direitos_locais` (não veio da Central) = `404 INSTANCIA_NAO_ENCONTRADA`, como o `GET /instancias/{tenantId}` | Claude | Claude |

## Passos
- [x] 1. Rota + serviço + teste de integração (`IntegracaoController.consumo`, `InstanciaService.consumo`, `IntegracaoCentralIntegrationTest` `consumo*`, exemplo `api/src/test/resources/integracao/consumo-exemplo.json`) — commit: — (sem commit; feito em 04/12)
- [x] 2. Contrato em `docs/integracao-central.md` (seção 5.2; `/consumo` saiu do "fora de escopo") — commit: — (sem commit; feito em 04/12)

## Fora do escopo
- `/suporte` e `/erros` (continuam fora, ver `docs/integracao-central.md`).

## O que ficou para trás
- Armazenamento não conta `sessao_midia` (mídia do treino concluído no bucket) nem as imagens guardadas no banco (perfil, mural, vitrine, exercício).
- ★ Armazenamento parcial (revisão independente, 04/12): o item `armazenamento_mb` não conta `sessao_midia`, foto de perfil, uploads sem pergunta nem fotos na fila de remoção; o nome diz "(parcial)". Completar a soma é decisão do Gustavo.
- Nit da revisão: o painel /instancias passa a mostrar a linha permanente "sem limite configurado" do item de fotos (filtrar `SEM_LIMITE_CONFIGURADO` em `InstanciasVisaoService.alertas()` na Central).
