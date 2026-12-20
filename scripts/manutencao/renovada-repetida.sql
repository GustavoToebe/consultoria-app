-- Limpa "(renovada)" repetido nos títulos de pasta e de plano ("teste (renovada) (renovada)" -> "teste (renovada)").
-- Roda à mão no banco `consultoria` com o papel dono (consultoria_migracao), por `psql -f`, nunca como migration: é UPDATE em
-- tabela existente (a classificação de migration compatível o trata como "quebra"). Reversível: guarda o título de antes em
-- `titulo_antes_da_limpeza_renovada` e o final deste arquivo traz o desfazer.
--
-- 1) DIAGNÓSTICO (só leitura; sem nome de aluno nem de consultoria): rode este bloco sozinho, antes.
--    select 'pasta_plano' tabela, count(*) from pasta_plano where titulo ~* '\(renovada\)\s*\(renovada\)'
--    union all select 'plano_treino', count(*) from plano_treino where titulo ~* '\(renovada\)\s*\(renovada\)'
--    union all select 'plano_dieta', count(*) from plano_dieta where titulo ~* '\(renovada\)\s*\(renovada\)'
--    union all select 'plano_mobilidade', count(*) from plano_mobilidade where titulo ~* '\(renovada\)\s*\(renovada\)';
--    -- exemplos (só o título; pode ter nome de pessoa: confira antes de colar em qualquer lugar)
--    select titulo, regexp_replace(titulo, '(\s*\(renovada\))+\s*$', ' (renovada)', 'i') depois
--      from pasta_plano where titulo ~* '\(renovada\)\s*\(renovada\)' limit 5;
--
-- 2) LIMPEZA:
begin;
create table if not exists titulo_antes_da_limpeza_renovada (
    tabela text not null, id uuid not null, titulo text not null, primary key (tabela, id)
);

insert into titulo_antes_da_limpeza_renovada select 'pasta_plano', id, titulo from pasta_plano where titulo ~* '\(renovada\)\s*\(renovada\)' on conflict do nothing;
insert into titulo_antes_da_limpeza_renovada select 'plano_treino', id, titulo from plano_treino where titulo ~* '\(renovada\)\s*\(renovada\)' on conflict do nothing;
insert into titulo_antes_da_limpeza_renovada select 'plano_dieta', id, titulo from plano_dieta where titulo ~* '\(renovada\)\s*\(renovada\)' on conflict do nothing;
insert into titulo_antes_da_limpeza_renovada select 'plano_mobilidade', id, titulo from plano_mobilidade where titulo ~* '\(renovada\)\s*\(renovada\)' on conflict do nothing;

update pasta_plano set titulo = regexp_replace(titulo, '(\s*\(renovada\))+\s*$', ' (renovada)', 'i') where titulo ~* '\(renovada\)\s*\(renovada\)';
update plano_treino set titulo = regexp_replace(titulo, '(\s*\(renovada\))+\s*$', ' (renovada)', 'i') where titulo ~* '\(renovada\)\s*\(renovada\)';
update plano_dieta set titulo = regexp_replace(titulo, '(\s*\(renovada\))+\s*$', ' (renovada)', 'i') where titulo ~* '\(renovada\)\s*\(renovada\)';
update plano_mobilidade set titulo = regexp_replace(titulo, '(\s*\(renovada\))+\s*$', ' (renovada)', 'i') where titulo ~* '\(renovada\)\s*\(renovada\)';

select tabela, count(*) as limpos from titulo_antes_da_limpeza_renovada group by tabela;
commit;

-- 3) DESFAZER (se precisar): devolve o título de antes e apaga o backup.
-- begin;
-- update pasta_plano p set titulo = b.titulo from titulo_antes_da_limpeza_renovada b where b.tabela = 'pasta_plano' and b.id = p.id;
-- update plano_treino p set titulo = b.titulo from titulo_antes_da_limpeza_renovada b where b.tabela = 'plano_treino' and b.id = p.id;
-- update plano_dieta p set titulo = b.titulo from titulo_antes_da_limpeza_renovada b where b.tabela = 'plano_dieta' and b.id = p.id;
-- update plano_mobilidade p set titulo = b.titulo from titulo_antes_da_limpeza_renovada b where b.tabela = 'plano_mobilidade' and b.id = p.id;
-- drop table titulo_antes_da_limpeza_renovada;
-- commit;
