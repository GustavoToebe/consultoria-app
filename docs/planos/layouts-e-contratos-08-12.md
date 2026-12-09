# Layouts de Comunicação, #TAGS# e Contratos 2.0

Situação: Concluído · Onde: lote-layouts-e-contratos-08-12 · Atualizado: 08/12/2026

## Objetivo
Unificar os modelos de comunicação da consultoria (WhatsApp, WhatsApp Oficial, E-mail e Impressão) em uma biblioteca única com motor de `#TAGS#` seguro (LGPD) e evoluir Contratos 2.0 com editor de HTML rico sanitizado, importação de `.docx` em Java puro e visualização de PDF embutido.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Biblioteca unificada de layouts | Nova tabela `layout_envio` por consultoria com 11 `TipoLayout` (`ANIVERSARIO`, `INTERESSADO`, `BOAS_VINDAS_ACESSO`, `ANAMNESE`, `CONTRATO`, `COBRANCA`, `INADIMPLENCIA`, `AGENDA`, `REENGAJAMENTO`, `SATISFACAO`, `ALUNO_GERAL`) e 4 `TipoEnvio` (`WHATSAPP`, `WHATSAPP_OFICIAL`, `EMAIL`, `IMPRESSAO`), com no máximo um layout ativo padrão por `(consultoria_id, tipo_layout, tipo_envio)`. | Gustavo / Coordenador |
| D2 | Motor único de `#TAGS#` | `CatalogoDeTags` e `RenderizadorDeTags` no pacote `br.com.treinos.api.comunicacao.tags`, com escape HTML automático para `EMAIL` e `IMPRESSAO`, validação de tags desconhecidas por tipo e `ContextoDeEnvio.exemplo(...)` com dados fictícios. | Gustavo / Coordenador |
| D3 | LGPD estrita nas tags | Proibido expor dados sensíveis clínicos ou pessoais nas tags de comunicação (sem peso, dieta, CPF, endereço, objetivo clínico, idade ou ano de nascimento; aniversário usa apenas `ANIVERSARIO.DIA_MES`). | Gustavo / Coordenador |
| D4 | Seeds de WhatsApp sem emojis 4-byte | Os layouts padrão de fábrica para `WHATSAPP` não contêm emojis 4-byte, evitando caracteres corrompidos em links `wa.me`. | Gustavo / Coordenador |
| D5 | Sanitização HTML rica em Java puro | `SanitizadorHtmlRico` sem dependências externas, com whitelist fechada (`p, br, strong, b, em, i, u, s, h1, h2, h3, ul, ol, li, blockquote, hr`; `a` opcional somente `https://` com `rel="noopener noreferrer"`; `data-align` opcional em `p,h1,h2,h3`) e remoção total de `script`, `style`, `iframe`, `object`, `embed`, `svg`, `img`, `on*`, `javascript:` e `data:`. | Gustavo / Coordenador |
| D6 | Importação `.docx` em Java puro | `ImportadorDocx` com `ZipInputStream` + StAX (`SUPPORT_DTD=false`, `IS_SUPPORTING_EXTERNAL_ENTITIES=false`), limites anti-Zip-Bomb (<= 2 MiB comprimido, <= 5 MiB descomprimido, <= 80 entradas) e erro 422 `DOCX_INVALIDO` sem ecoar nome nem conteúdo do arquivo. | Gustavo / Coordenador |
| D7 | Permissões dedicadas de layouts | `LAYOUT_LER` e `LAYOUT_ALTERAR` (dependente de `LAYOUT_LER`) em `CatalogoPermissoes`; perfis `Administrador` recebem ambas e `Treinador`, `Recepção` e `Financeiro` recebem `LAYOUT_LER` (backfill + trigger em novas consultorias). | Gustavo / Coordenador |
| D8 | Evolução de Contratos 2.0 no banco | `contrato_modelo.texto` ampliado para `1..100000`, `contrato_aluno.texto` para `1..200000` (mantendo a regra de `apagado_em` da V109 e sem alterar textos já emitidos para preservar `sha256`), e `modalidade_sugerida` (`RECORRENTE`, `PARCELADO_FIXO`, `SALDO_ABERTO`, `AVISTA`) em `contrato_modelo`. | Gustavo / Coordenador |
| D9 | PDF embutido e modelos ricos de contrato | Suporte a texto rico sanitizado, importação `.docx` nos modelos e visualização de PDF embutido no fluxo de contratos. | Gustavo / Coordenador |
| D10 | Substituição limpa de `inscricao_modelo_mensagem` | Migração dos modelos existentes de `inscricao_modelo_mensagem` para `layout_envio` (`INTERESSADO`/`WHATSAPP`) convertendo `{primeiro_nome}`, `{consultoria}` e `{plano}` para `#PESSOA.PRIMEIRO_NOME#`, `#CONSULTORIA.NOME#` e `#PROPOSTA.PLANO#`, seguida da remoção do trigger/função da V045 e `DROP TABLE`. | Gustavo / Coordenador |
| D11 | Sem PWA | PWA permanece fora do escopo desta frente. | Gustavo / Coordenador |

## Passos
- [x] 1. Fundação backend: plano, migration `V143`, permissões `LAYOUT_LER`/`LAYOUT_ALTERAR` e motor de tags/HTML/`.docx` (`api/comunicacao/tags`) — commit/run: `a744515a`
- [x] 2. CRUD e preview de layouts de comunicação + integração com interessados/envios — commit/run: `bae48cc7`, `466d064e`, `9b13e84c`
- [x] 3. Contratos 2.0 backend (editor rico, importação `.docx`, `modalidade_sugerida`, PDF embutido) — commit/run: `f0155cb2`, `5a1d0ebc`, `466d064e`
- [x] 4. Frontend de Layouts de Comunicação e Contratos 2.0 (editor rico, importação `.docx`, visualização PDF embutido) — commit/run: `b17e0662`, `2998523e`, `7c88ce39`, `7dc3f286`, `6a545ba9`
- [x] 5. Verificação integrada (`mvn verify`, `typecheck`, `lint`, `jest`, e2e das áreas tocadas) — commit/run: `mvn verify` (4.568 testes, 0 falhas), `npm run typecheck` (0 erros), `npm run lint` (0 erros), `npm test` (730 suítes Jest), Playwright 7 specs (`layouts`, `aniversarios`, `menu-do-treinador`, `contratos`, `contrato-publico`, `interessados-crm`, `configuracoes`: 209 passed, 10 skipped, 0 failed) e revisão de segurança aprovada (`sec-reviewer`).

## Fora do escopo
- PWA / instalabilidade offline adicional (decisão D11).
- Envio automático por WhatsApp Oficial sem configuração prévia de credenciais Meta.

## O que ficou para trás
- (nenhuma pendência registrada ainda)
