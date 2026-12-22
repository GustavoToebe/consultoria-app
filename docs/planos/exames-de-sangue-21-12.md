# Overtraining — exames de sangue (aluno e treinador)

Situação: Em execução (passos 1 a 6 feitos, CI pendente; 7 pendente) · Onde: branches exames-21-12 e aviso-exame-21-12 · Atualizado: 21/12/2026

## Objetivo

Aba "Exames" na ficha do aluno (treinador) e "Meus exames" no app do aluno. Qualquer um dos dois envia o arquivo; o app lê os valores e monta uma lista comparável no tempo. **Só mostra o que o laudo traz: não interpreta, não diagnostica, não recomenda** (regra do `AGENTS.md`).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Quem envia | Aluno e treinador (com permissão) | Gustavo (21/12, aceitando a proposta) |
| 2 | Quem vê | O aluno vê os próprios exames e baixa o original; o treinador vê os dos seus alunos | Gustavo (21/12) |
| 3 | Leitura por IA | Liberada, no mesmo provedor da importação. O laudo vai ao provedor; aviso claro na tela | Gustavo (21/12) |
| 4 | LGPD | Não bloqueia o lançamento: revisão jurídica depois, com base no uso real. Fica o que é barato e já é regra fixa: isolamento por consultoria, aluno só vê o seu e nenhum valor em log | Gustavo (21/12) |
| 5 | Conferência | Quem lê a extração confere antes de gravar. Valor lido de arquivo do aluno entra como "enviado pelo aluno" até o treinador conferir. O aluno não altera valor já conferido | Proposta |
| 6 | "Fora da faixa" | Só aparece quando o próprio laudo marca; o app não calcula | Proposta |
| 7 | Aviso ao treinador | Aluno enviou exame gera item na Central de notificações | Proposta |
| 8 | Fases | 1: arquivo, cadastro manual e histórico. 2: leitura por IA | Proposta |
| 9 | Folha "Novo exame" (22/12) | Data vazia, vários arquivos, tabela rápida, grupos de marcadores, repetir do último exame, sem leitura automática | Gustavo (22/12) |
| 10 | Nome original do arquivo | Não é guardado (pode ter o nome da pessoa): o guardado aparece como "PDF" ou "Foto 1" | Proposta (22/12) |

## Passos

- [x] 1. Modelo de dados e armazenamento (`@TenantId`, mesmo armazenamento das fotos, sem metadados no arquivo) e permissão nova de exames — feito nos commits locais b2f13ad79 e 517e63d41 (V169 `exame`, V170 `exame_marcador`, provisórias; `EXAME_LER`/`EXAME_ALTERAR`); run da CI: pendente. JPEG sai sem EXIF; PDF mantém os metadados (limite aceito, nada para remover sem OCR).
- [x] 2. Aba Exames na ficha: enviar PDF ou foto, data, laboratório, lista, baixar original — feito no commit 191ca72ac; run da CI: pendente
- [x] 3. "Meus exames" no app do aluno: enviar, ver, baixar — feito no commit 191ca72ac (Conta › Meus exames, `/aluno/exames`); run da CI: pendente
- [x] 4. Cadastro manual de marcadores (nome, valor, unidade, faixa do laudo) e histórico por marcador, com o gráfico de evolução que já existe — feito nos commits b2f13ad79 e 191ca72ac; o gráfico é o `ui/GraficoLinha` (o `EvolucaoDaMedida` é acoplado à avaliação física); run da CI: pendente
- [x] 5. Leitura assistida por IA com tela de conferência — feito nos commits b2f13ad79 e 191ca72ac (`LeitorDeExameIa`, só com as chaves de envio ligadas; devolve proposta, nada é gravado antes da conferência); run da CI: pendente
- [x] 6. Aviso de "exame enviado" na Central de notificações — feito na branch `aviso-exame-21-12` (commit: pendente; run da CI: pendente): o exame cadastrado pelo aluno grava `EXAME_ENVIADO` no sino do responsável do aluno (ativo, com `EXAME_LER` e `ALUNO_SENSIVEL_LER`; a trava "só os próprios alunos" vale por ser o responsável; sem responsável ou sem permissão, ninguém), texto fixo sem nome nem dado do laudo, um por exame, destino a aba Exames da ficha, sem push
- [ ] 7. Revisão de LGPD (retenção, consentimento, exclusão e anonimização do aluno, política do provedor) — **depois do lançamento**, anotada aqui para não se perder. Já feito por regra fixa: isolamento por consultoria (teste A/B), valor nunca em log, auditoria com resumo fixo, exportação e anonimização/exclusão cobrem as tabelas — commit/run: —

- [x] 8. Folha "Novo exame" refeita (22/12): V185 `exame_arquivo`, rotas `/arquivos` e `/sugestoes`, tabela de marcadores, só leitura no mesmo modal — branch `novo-exame-22-12`; commit/run: pendente (a coordenadora sobe). Evidência local: 127 testes da área na API, `dominio/exames.test.ts` e `e2e/novo-exame.spec.ts`.

Passos 1, 4 e 5 ficam com o `executor`; 2 e 3 com o `executor-front`. A leitura do passo 5 respeita `IA_ENVIAR_ARQUIVO_AO_PROVEDOR` e o bloqueio do teste grátis.

## O que já existe (conferido)

Não há entidade, aba ou anexo de exame. Existem só upload da importação assistida, fotos (S3) e PDF de contratos. A ficha tem abas e `EvolucaoDaMedida.tsx`.

**Aceite.** Aluno envia um PDF e o treinador o vê na ficha; auxiliar sem a permissão não vê a aba. Dois treinadores em consultorias diferentes: 404 cruzado. Leitura errada corrigida na conferência não volta. O app nunca escreve "alto", "baixo" ou "normal" por conta própria.

## Fora do escopo

- Qualquer interpretação, alerta ou sugestão clínica; protocolo hormonal; remover identificadores do laudo antes do envio (desejável, depende de OCR).

## Pendências

As três abaixo passaram para o L6 de [leitura-com-ia-e-dicionario-22-12.md](leitura-com-ia-e-dicionario-22-12.md) (22/12).

- Limite de chamadas na leitura por IA (`POST .../ler`, aluno e equipe): o aluno pode repetir sem teto; cada chamada manda até 10 MiB ao provedor (o limite por imagem do provedor não foi conferido; o app reduz a foto antes de enviar) e prende a thread até 3 min. Falta um limite por aluno e por hora (como o das outras rotas de IA). Não implementado.
- `exame_marcador.aluno_id` não está amarrado ao exame por FK (só `exame_id`): o `aluno_id` do marcador é copiado do exame pela API e nada no banco impede divergir. Amarrar com FK composta `(exame_id, aluno_id)` em migration futura. Não implementado.
- `exame.arquivo_tipo` e `exame.arquivo_tamanho` ficaram sem uso desde a V185 (a cópia antiga da API ainda os lê durante a troca de versão): remover numa migration futura.

## O que ficou para trás

- Pendências abertas (decisão do Gustavo): arquivo pela API até 10 MiB (decisão do Gustavo, 21/12: antes 1 MiB; o app reduz a foto, PDF não é recomprimido); perfis não administradores só ganham `EXAME_*` pelo editor de perfis (um backfill seria migration não aditiva); passo 7 acima. Decisão 4 é do Gustavo: o risco de adiar a LGPD é dele; a exclusão do aluno e a retenção dos arquivos precisam existir antes de o primeiro cliente real enviar exame.
- Backfill nos perfis padrão em 21/12, V184 (`EXAME_LER` e `EXAME_ALTERAR` só no Treinador padrão que já tem `ALUNO_SENSIVEL_LER`; substitui a pendência de backfill acima; demais perfis pelo editor de perfis; `PermissoesDeFotosEExamesMigrationTest`).
