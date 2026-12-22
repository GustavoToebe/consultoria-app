# Overtraining — fotos antigas do aluno (migração de outra plataforma)

Situação: Planejando · Onde: main · Atualizado: 21/12/2026, reconferido na `origin/main` (20/12, `7d2f40c8b`): continua sem upload do treinador e a tabela `atualizacao_foto` segue como na V007; a última migration da main é a V165, então o número da F1 só se escolhe na hora

## Objetivo

Pedido de um treinador que está migrando de outra plataforma (mensagem de 21/12): poder adicionar as fotos antigas dos clientes, cada uma com a **data correspondente**, para não perder o histórico. As fotos entram na linha do tempo e na comparação como as que o aluno enviaria.

## O que existe hoje (conferido no código)

- A foto nasce só do aluno (`POST /aluno/fotos`, `FotoAlunoController`) e fica pendente até ele enviar a atualização. A data da foto é a **data da atualização enviada** (ou da anamnese): `ComparacaoDeFotosService.itemDe` (linhas 387–404). Ninguém informa data.
- O treinador só lista e compara (`FotoTreinadorController`: `GET /alunos/{id}/fotos`, `POST .../comparacao`, leitura do binário). Não há rota nem tela de upload para o treinador.
- `AtualizacaoFoto` (`atualizacao_foto`) não tem data própria, posição nem quem enviou. Frente, lado e costas são inferidos do rótulo da pergunta (`poseDoTexto`).
- Limite de 1 MB por foto, metadados removidos (`JpegSemMetadados`), bucket privado; ligado por `TREINOS_FOTOS_HABILITADO`, que só liga com endpoint, bucket e chaves. A comparação exige o uso de imagem autorizado pelo aluno (409 `USO_DE_IMAGEM_NAO_AUTORIZADO`).
- O app já tem a preparação da foto no cliente em `aluno/atualizacao/fotos/prepararFoto.ts`.

Conclusão: **dá para fazer**, é frente nova pequena a média, com migration.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Modelo | Foto "histórica" em **tabela nova `foto_historica`** (V171; `data_da_foto`, `posicao` FRENTE, LADO_ESQUERDO, LADO_DIREITO, LADO, COSTAS, LIVRE, `enviada_por_usuario_id`), não em colunas de `atualizacao_foto`: o CHECK `ck_foto_destino` da V013 exige pasta ou anamnese e refazê-lo é `quebra`, e a linha sem pergunta cairia na limpeza de pendentes de 24 h e no limite diário do aluno. Data entre 1900 e hoje (`FaixaDeData.REGISTRO`) | Executor, 21/12 (revisar) |
| 2 | Linha do tempo | A foto histórica entra em `ComparacaoDeFotosService.montar` com origem `HISTORICO`, na data informada, com o peso do dia pelo registro de peso que já existe | Proposta |
| 3 | Quem envia | Equipe, com permissão própria de foto histórica (dado sensível; depende de `ATUALIZACAO_LER`); espelho no app e teste de paridade do catálogo | Proposta |
| 4 | Aluno | Vê as próprias fotos históricas na linha do tempo dele; não as remove | Proposta |
| 5 | Remoção | Equipe com a mesma permissão remove (apaga a linha e enfileira o objeto em `foto_remocao`; auditoria `FOTO_HISTORICA_REMOVIDA`) | Executor, 21/12 |
| 6 | Uso de imagem | Não muda: comparar ou exportar continua exigindo a autorização do aluno | Regra existente |
| 7 | Tamanho | O app reduz e converte no aparelho antes de subir (limite de 1 MB do servidor continua) | Proposta |

## Passos

- [x] F1. Migration e entidade (colunas novas, restrições: histórica exige data e posição; data ≤ hoje; uma foto é de atualização, de anamnese ou histórica) — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente
- [x] F2. API: `POST /alunos/{id}/fotos/historicas` (multipart: arquivo, data, posição), `DELETE`, listagem e linha do tempo incluindo o novo tipo; permissão nova e auditoria com resumo fixo — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente
- [x] F3. Regra pura no app (nome da posição, data padrão, validação) com teste — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente
- [x] F4. Ficha do aluno › Evolução (ou Acompanhamento): "Adicionar fotos antigas": escolher várias da galeria, definir data e posição de cada uma (a data sugerida vem do arquivo quando o aparelho a informa), enviar com progresso e erro por foto, sem perder as que deram certo — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente
- [x] F5. Comparação e linha do tempo mostram a origem ("adicionada pelo treinador") e permitem escolher essas datas — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente
- [x] F6. Guia de ajuda e `docs/regras/api-aluno-ficha-e-dados.md` ("Fotos da atualização") atualizados — feito em 21/12; commit: pendente (coordenadora); run da CI: pendente

F1 a F3 ficam com o `executor`; F4 e F5 com o `executor-front`; F6 com o `executor-rapido`. Rodar `mvn verify` completo (migration e permissão) e a suíte e2e completa (contrato e permissão).

**Aceite.** Treinador sobe três fotos de datas diferentes de um aluno; elas aparecem em ordem na linha do tempo e na comparação, com o peso do dia quando houver. Data futura é recusada. Auxiliar sem a permissão não vê o botão e recebe 403 se forçar. Aluno de outra consultoria: 404. Foto removida some da comparação. Foto maior que o limite é reduzida no aparelho. Nenhum nome de aluno ou caminho em log.

## Fora do escopo

- Importar fotos direto de outra plataforma por arquivo ou API; reconhecer a data pelo conteúdo da imagem; fotos de exercício.

## O que ficou para trás

- Código pronto sem commit nem CI (21/12). Falta: `mvn verify` das classes da área, e2e `fotos-antigas-do-aluno.spec.ts`, polimento visual da `FolhaFotosAntigas` (executor-front). `TREINOS_FOTOS_HABILITADO` precisa das variáveis do bucket no `consultoria.env` para funcionar em produção (só o Gustavo grava). Não li `LimitesQuestionario` nem o limite por dia de `FotoService`: o executor confere antes de F2.
- Backfill nos perfis padrão em 21/12, V182 provisória (`FOTO_HISTORICA_ALTERAR` só no Treinador padrão que já tem `ATUALIZACAO_LER`; Administrador tem acesso total; Nutricionista, Assistente e perfis personalizados ficam de fora; gatilho para consultoria nova; `PermissoesDeFotosEExamesMigrationTest`).
