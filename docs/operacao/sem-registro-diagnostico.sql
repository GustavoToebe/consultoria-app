-- Diagnóstico de quem está em "Sem registro" (28/12, `docs/planos/digitou-salvou.md`). SÓ LEITURA e só contagens: nada de nome,
-- e-mail, telefone ou id de aluno sai daqui. Espelha `SemRegistroService.parados` com a janela padrão de 7 dias: aluno ativo, com
-- acesso, com treino publicado, e referência (última série, ou o primeiro treino publicado) anterior a hoje − 7 em Brasília; o
-- cardio por conta própria só adianta a referência. Mudou a regra lá? Mude aqui.
-- `nunca_entraram`: sem nenhum login. `entraram_sem_nenhuma_serie`: o grupo que pode ter digitado sem tocar no ✓.
-- `com_outra_atividade`: dos parados, quem mexeu no app nos últimos 7 dias em água, mobilidade, dieta, cardio, treino concluído
-- ou atualização enviada (o app abre e envia; só a série não chega). Usuário com leitura em todas as consultorias.
BEGIN TRANSACTION READ ONLY;
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS dia),
base AS (
    SELECT a.id, a.consultoria_id, u.ultimo_login_em,
           (SELECT max(e.data) FROM execucao_serie e WHERE e.aluno_id = a.id) AS ultima_serie,
           (SELECT (min(v.publicado_em) AT TIME ZONE 'America/Sao_Paulo')::date
              FROM plano_treino p JOIN plano_treino_versao v ON v.plano_id = p.id WHERE p.aluno_id = a.id) AS plano_desde,
           (SELECT max(c.data) FROM registro_cardio c WHERE c.aluno_id = a.id AND c.serie_uid IS NULL AND NOT c.removido) AS cardio
      FROM aluno a JOIN usuario u ON u.id = a.usuario_id
     WHERE a.ativo
),
parados AS (
    SELECT b.* FROM base b, hoje h
     WHERE COALESCE(b.ultima_serie, b.plano_desde) IS NOT NULL
       AND GREATEST(COALESCE(b.ultima_serie, b.plano_desde), b.cardio) < h.dia - 7
),
marcados AS (
    SELECT p.*, (
           EXISTS (SELECT 1 FROM agua_do_dia x WHERE x.aluno_id = p.id AND x.data >= h.dia - 7)
        OR EXISTS (SELECT 1 FROM mobilidade_registro x WHERE x.aluno_id = p.id AND x.data >= h.dia - 7)
        OR EXISTS (SELECT 1 FROM marcacao_da_dieta x WHERE x.aluno_id = p.id AND x.data >= h.dia - 7)
        OR EXISTS (SELECT 1 FROM registro_cardio x WHERE x.aluno_id = p.id AND x.data >= h.dia - 7 AND NOT x.removido)
        OR EXISTS (SELECT 1 FROM sessao_concluida x WHERE x.aluno_id = p.id AND x.data >= h.dia - 7)
        OR EXISTS (SELECT 1 FROM atualizacao x WHERE x.aluno_id = p.id AND x.enviada_em >= now() - interval '7 days')) AS outra_atividade
      FROM parados p, hoje h
)
SELECT dense_rank() OVER (ORDER BY consultoria_id) AS consultoria,
       count(*) AS sem_registro,
       count(*) FILTER (WHERE ultimo_login_em IS NULL) AS nunca_entraram,
       count(*) FILTER (WHERE ultimo_login_em IS NOT NULL AND ultima_serie IS NULL) AS entraram_sem_nenhuma_serie,
       count(*) FILTER (WHERE ultima_serie IS NOT NULL) AS ja_registraram_e_pararam,
       count(*) FILTER (WHERE outra_atividade) AS com_outra_atividade,
       count(*) FILTER (WHERE outra_atividade AND ultimo_login_em IS NOT NULL AND ultima_serie IS NULL) AS sem_serie_mas_com_outra_atividade
  FROM marcados GROUP BY consultoria_id ORDER BY 1;
COMMIT;

-- Segunda consulta (28/12): quem abriu o app. LIMITE DA PRIMEIRA: "com_outra_atividade" é só o mínimo dos suspeitos,
-- porque quem abre o treino, digita e sai não grava nada; e o último login não diz uso recente (o app fica conectado).
-- "Abriu" aqui é a sessão renovada nos últimos 7 dias (`plataforma.refresh_token.criado_em`, uma linha por renovação; as
-- antigas não são apagadas). Só conta quem abriu com internet, e não prova que o aluno digitou e perdeu.
-- As três colunas somam `sem_registro`.
BEGIN TRANSACTION READ ONLY;
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS dia),
base AS (
    SELECT a.id, a.consultoria_id, a.usuario_id,
           (SELECT max(e.data) FROM execucao_serie e WHERE e.aluno_id = a.id) AS ultima_serie,
           (SELECT (min(v.publicado_em) AT TIME ZONE 'America/Sao_Paulo')::date
              FROM plano_treino p JOIN plano_treino_versao v ON v.plano_id = p.id WHERE p.aluno_id = a.id) AS plano_desde,
           (SELECT max(c.data) FROM registro_cardio c WHERE c.aluno_id = a.id AND c.serie_uid IS NULL AND NOT c.removido) AS cardio
      FROM aluno a
     WHERE a.ativo AND a.usuario_id IS NOT NULL
),
parados AS (
    SELECT b.* FROM base b, hoje h
     WHERE COALESCE(b.ultima_serie, b.plano_desde) IS NOT NULL
       AND GREATEST(COALESCE(b.ultima_serie, b.plano_desde), b.cardio) < h.dia - 7
),
marcados AS (
    SELECT p.*, EXISTS (SELECT 1 FROM plataforma.refresh_token t
                         WHERE t.sujeito = p.usuario_id::text AND t.criado_em >= now() - interval '7 days') AS abriu
      FROM parados p
)
SELECT dense_rank() OVER (ORDER BY consultoria_id) AS consultoria,
       count(*) AS sem_registro,
       count(*) FILTER (WHERE abriu AND ultima_serie IS NULL) AS abriu_e_nunca_registrou,
       count(*) FILTER (WHERE abriu AND ultima_serie IS NOT NULL) AS abriu_registrou_e_parou,
       count(*) FILTER (WHERE NOT abriu) AS nao_abriu
  FROM marcados GROUP BY consultoria_id ORDER BY 1;
COMMIT;
