# Hotfix: o aluno não vê a data da próxima atualização

Situação: Em andamento · Onde: branch `hotfix-proxima-atualizacao` · Atualizado: 28/12/2026

## Objetivo
O aluno volta a ver a próxima data depois de responder: o período novo de uma pasta respondida cria a ocorrência, e o Início
não a esconde atrás da enviada ou do feedback não lido.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Vaga da respondida | A enviada ou revisada ocupa a **data** dela; o ciclo novo ganha o próximo número livre do item (sem migration) | Gustavo (pedido); número, Claude |
| D2 | Passado | O ciclo sobre um já respondido só nasce de hoje em diante, e a ABERTA que não venceu não é movida para trás. Pasta nunca respondida segue a regra documentada ("move a data" da ABERTA): encurtar o fim a leva para trás | Claude, a confirmar |
| D3 | Início | Principal enviada ou revisada: a próxima de `outras`, abrindo essa ocorrência; troca a D8 de 02/12 | Gustavo (pedido); o link, Claude |
| D4 | Ficha | "Sem próxima atualização" no cartão Planejamento, só com a pasta em uso até hoje ou depois; "Adicionar" abre a pasta | Claude |

## Passos
- [x] 1. Teste que reproduz e correção do `sincronizar` — commit: —
- [x] 2. Início, lembretes, aviso em "Editar pasta", ficha e os dois textos — commit: —
- [ ] 3. Fila de lotes e merge com a CI verde — run: —
- [ ] 4. Depois do deploy: contar as afetadas (`docs/operacao/pastas-sem-proxima-atualizacao.sql`) e criar as que faltam (Gustavo roda)

## Criar as que faltam (proposta; não rodar antes do deploy)
Só **depois** do deploy: o `sincronizar` antigo apagaria a linha com sequência nova na próxima edição da pasta. Um comando só,
sem o treinador tocar na pasta: cria a do fim do período e as datas semanais e mensais de hoje em diante cuja vaga ficou com uma
resposta antiga (repete as datas de `OcorrenciasDaPasta.gerar`). `shortcut:` pasta com três ou mais itens recorrentes fica fora
das semanais e mensais (a colisão em cadeia só está no Java; salvar a pasta cria). Rodar a transação, conferir o `INSERT 0 N`
(N é pelo menos o `sem_a_do_fim`; o resto são semanais e mensais) e só então `COMMIT` (senão `ROLLBACK`). Rodar de novo não duplica.

```sql
BEGIN;
-- A mesma trava da pasta que o salvar usa: o treinador espera o COMMIT em vez de gravar no meio. Confirme sem demora.
SELECT count(*) FROM (SELECT id FROM pasta_plano
    WHERE NOT arquivado AND fim >= (now() AT TIME ZONE 'America/Sao_Paulo')::date FOR UPDATE) travadas;
INSERT INTO atualizacao (id, consultoria_id, aluno_id, pasta_id, item_id, sequencia, data_atualizacao, estado, respostas)
WITH em_uso AS (
    SELECT p.id, p.consultoria_id, p.aluno_id, p.inicio, p.fim
    FROM aluno a
    JOIN pasta_plano p ON p.consultoria_id = a.consultoria_id AND p.aluno_id = a.id AND p.id = COALESCE(
        (SELECT t.pasta_id FROM plano_treino t WHERE t.consultoria_id = a.consultoria_id AND t.aluno_id = a.id AND t.ativo),
        (SELECT d.pasta_id FROM plano_dieta d WHERE d.consultoria_id = a.consultoria_id AND d.aluno_id = a.id AND d.ativo))
    WHERE a.ativo AND NOT p.arquivado AND p.fim >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
), item AS (
    SELECT i.id, i.consultoria_id, i.pasta_id, i.tipo, i.semanas, i.data,
           (i.criado_em AT TIME ZONE 'America/Sao_Paulo')::date AS desde,
           -- Posição do recorrente na pasta, do mais forte ao mais fraco, e quantos ela tem.
           row_number() OVER (PARTITION BY i.pasta_id, i.tipo IN ('SEMANAS', 'MENSAL')
               ORDER BY CASE WHEN i.tipo = 'MENSAL' THEN 0 ELSE 100 - i.semanas END, i.criado_em, i.id) AS ordem,
           count(*) OVER (PARTITION BY i.pasta_id, i.tipo IN ('SEMANAS', 'MENSAL')) AS quantos
    FROM atualizacao_item i
    JOIN em_uso p ON p.id = i.pasta_id AND p.consultoria_id = i.consultoria_id
    WHERE i.removido_em IS NULL
), candidata AS (
    SELECT r.consultoria_id, r.pasta_id, r.id AS item_id, r.ordem, r.desde, n.k,
           CASE WHEN r.tipo = 'MENSAL' THEN (p.inicio + make_interval(months => n.k))::date
                ELSE p.inicio + 7 * r.semanas * n.k END AS data
    FROM item r
    JOIN em_uso p ON p.id = r.pasta_id
    CROSS JOIN LATERAL generate_series(1, (p.fim - p.inicio) / 7) AS n(k)
    WHERE r.tipo IN ('SEMANAS', 'MENSAL') AND r.quantos <= 2
), valida AS (
    SELECT c.*
    FROM candidata c
    JOIN em_uso p ON p.id = c.pasta_id
    WHERE c.data <= p.fim AND c.data >= c.desde
      -- Nada a até 3 dias antes do fim quando há a do fim do período, nem a até 3 dias de uma data avulsa.
      AND NOT (c.data >= p.fim - 3 AND EXISTS (SELECT 1 FROM item f WHERE f.pasta_id = c.pasta_id AND f.tipo = 'FIM'))
      AND NOT EXISTS (SELECT 1 FROM item d WHERE d.pasta_id = c.pasta_id AND d.tipo = 'DATA'
                         AND d.data BETWEEN p.inicio AND p.fim AND abs(d.data - c.data) <= 3)
), desejada AS (
    SELECT v.* FROM valida v
    WHERE v.ordem = 1
       OR NOT EXISTS (SELECT 1 FROM valida u WHERE u.pasta_id = v.pasta_id AND u.ordem = 1 AND abs(u.data - v.data) <= 3)
), faltam AS (
    -- Fim do período: nenhuma linha do item na data do fim e nenhuma aberta.
    SELECT p.consultoria_id, p.aluno_id, p.id AS pasta_id, i.id AS item_id, p.fim AS data
    FROM em_uso p
    JOIN item i ON i.pasta_id = p.id AND i.tipo = 'FIM'
    WHERE NOT EXISTS (SELECT 1 FROM atualizacao x WHERE x.consultoria_id = i.consultoria_id AND x.item_id = i.id
                         AND (x.data_atualizacao = p.fim OR x.estado = 'ABERTA'))
    UNION ALL
    -- Semanais e mensais: a vaga (item, k) está com uma resposta de outra data e nada cobre a data nova.
    SELECT p.consultoria_id, p.aluno_id, p.id, d.item_id, d.data
    FROM desejada d
    JOIN em_uso p ON p.id = d.pasta_id
    WHERE d.data >= (now() AT TIME ZONE 'America/Sao_Paulo')::date
      AND EXISTS (SELECT 1 FROM atualizacao x WHERE x.consultoria_id = d.consultoria_id AND x.item_id = d.item_id
                     AND x.sequencia = d.k AND x.estado <> 'ABERTA' AND x.data_atualizacao <> d.data)
      AND NOT EXISTS (SELECT 1 FROM atualizacao x WHERE x.consultoria_id = d.consultoria_id AND x.item_id = d.item_id
                         AND x.data_atualizacao = d.data)
)
SELECT gen_random_uuid(), f.consultoria_id, f.aluno_id, f.pasta_id, f.item_id,
       COALESCE((SELECT max(x.sequencia) FROM atualizacao x WHERE x.consultoria_id = f.consultoria_id AND x.item_id = f.item_id), -1)
           + row_number() OVER (PARTITION BY f.item_id ORDER BY f.data),
       f.data, 'ABERTA', '{}'::jsonb
FROM faltam f;
-- COMMIT;  ou  ROLLBACK;
```

## Evidência (28/12)
Revisão independente: corrigido o semanal ou mensal respondido que ainda ganhava ocorrência no passado; o comando manual passou a travar as pastas e a pular aluno inativo. `AtualizacoesRecorrentesIntegrationTest` 11/11 e os dois SQL conferidos por `EXPLAIN` no banco de teste.
- Java: `AtualizacoesRecorrentesIntegrationTest` (9), `AtualizacoesIntegrationTest` (25), `PastasIntegrationTest` (12) e
  `PastaPublicarCopiarPesoIntegrationTest` (27) verdes.
- App: jest de `dominio`, `aluno`, `treinador`, `novidades` e `ajuda` verde; e2e das quatro specs mexidas verde.
- SQL: diagnóstico e comando de criar (fim e semanal) rodados num banco de teste, sem duplicar na segunda vez.

## Fora do escopo
- Backfill automático por migration ou rotina de subida.

## O que ficou para trás
- Estender o fim por um ou dois dias depois de um envio adiantado cria outra atualização (regra literal do pedido).
