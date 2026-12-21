# Overtraining — exames de sangue (aluno e treinador)

Situação: Planejando · Onde: main · Atualizado: 21/12/2026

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

## Passos

- [ ] 1. Modelo de dados e armazenamento (`@TenantId`, mesmo armazenamento das fotos, sem metadados no arquivo) e permissão nova de exames — commit/run: —
- [ ] 2. Aba Exames na ficha: enviar PDF ou foto, data, laboratório, lista, baixar original — commit/run: —
- [ ] 3. "Meus exames" no app do aluno: enviar, ver, baixar — commit/run: —
- [ ] 4. Cadastro manual de marcadores (nome, valor, unidade, faixa do laudo) e histórico por marcador, com o gráfico de evolução que já existe — commit/run: —
- [ ] 5. Leitura assistida por IA com tela de conferência — commit/run: —
- [ ] 6. Aviso de "exame enviado" na Central de notificações — depende de `central-de-notificacoes-21-12.md` — commit/run: —
- [ ] 7. Revisão de LGPD (retenção, consentimento, exclusão e anonimização do aluno, política do provedor) — **depois do lançamento**, anotada aqui para não se perder — commit/run: —

Passos 1, 4 e 5 ficam com o `executor`; 2 e 3 com o `executor-front`. A leitura do passo 5 respeita `IA_ENVIAR_ARQUIVO_AO_PROVEDOR` e o bloqueio do teste grátis.

## O que já existe (conferido)

Não há entidade, aba ou anexo de exame. Existem só upload da importação assistida, fotos (S3) e PDF de contratos. A ficha tem abas e `EvolucaoDaMedida.tsx`.

**Aceite.** Aluno envia um PDF e o treinador o vê na ficha; auxiliar sem a permissão não vê a aba. Dois treinadores em consultorias diferentes: 404 cruzado. Leitura errada corrigida na conferência não volta. O app nunca escreve "alto", "baixo" ou "normal" por conta própria.

## Fora do escopo

- Qualquer interpretação, alerta ou sugestão clínica; protocolo hormonal; remover identificadores do laudo antes do envio (desejável, depende de OCR).

## O que ficou para trás

- Nenhuma entrega iniciada. Decisão 4 é do Gustavo: o risco de adiar a LGPD é dele; a exclusão do aluno e a retenção dos arquivos precisam existir antes de o primeiro cliente real enviar exame.
