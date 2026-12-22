-- Permissões FOTO_HISTORICA_ALTERAR (V171, fotos antigas) e EXAME_LER/EXAME_ALTERAR (V169/V170, exames de sangue) no Treinador padrão
-- (decisão do Gustavo, 21/12). NÚMERO PROVISÓRIO: a coordenadora renumera no merge com a origin/main (a main está na V172; os PRs
-- #435 e #436 trazem a V173 a V181).
-- Só o perfil padrão: o Administrador tem acesso total (não guarda linha) e os demais perfis (Nutricionista, Assistente e os
-- personalizados) ficam de fora e ganham pelo editor de perfis. O Treinador padrão é o de id md5(consultoria || ':Treinador'), o mesmo
-- critério da V013/V075, mesmo que tenha sido renomeado.
-- Respeita as dependências do CatalogoPermissoes: só ganha a permissão quem JÁ tem aquela de que ela depende (FOTO_HISTORICA_ALTERAR
-- depende de ATUALIZACAO_LER, EXAME_LER de ALUNO_SENSIVEL_LER, EXAME_ALTERAR de EXAME_LER). Um Treinador padrão que perdeu a de que
-- depende fica sem a nova. As três ordens do INSERT importam: EXAME_ALTERAR enxerga a EXAME_LER recém-dada.
-- Idempotente (ON CONFLICT DO NOTHING). Função e gatilho próprios, como na V075: a mesma regra serve às consultorias que já existem
-- (SELECT no fim) e às novas (o gatilho roda depois do consultoria_perfis_padrao, na ordem alfabética dos nomes, quando os perfis
-- já existem). Não é `compativel` no classificador (INSERT em tabela que já existe, função e gatilho): vai em deploy com parada curta.
CREATE FUNCTION public.criar_permissoes_fotos_e_exames(cid uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
declare
 treinador uuid := md5(cid::text || ':Treinador')::uuid;
begin
 insert into public.perfil_permissao (perfil_id, codigo)
 select p.id, 'FOTO_HISTORICA_ALTERAR' from public.perfil p
 where p.id = treinador and p.consultoria_id = cid
   and exists (select 1 from public.perfil_permissao d where d.perfil_id = p.id and d.codigo = 'ATUALIZACAO_LER')
 on conflict do nothing;

 insert into public.perfil_permissao (perfil_id, codigo)
 select p.id, 'EXAME_LER' from public.perfil p
 where p.id = treinador and p.consultoria_id = cid
   and exists (select 1 from public.perfil_permissao d where d.perfil_id = p.id and d.codigo = 'ALUNO_SENSIVEL_LER')
 on conflict do nothing;

 insert into public.perfil_permissao (perfil_id, codigo)
 select p.id, 'EXAME_ALTERAR' from public.perfil p
 where p.id = treinador and p.consultoria_id = cid
   and exists (select 1 from public.perfil_permissao d where d.perfil_id = p.id and d.codigo = 'EXAME_LER')
 on conflict do nothing;
end; $$;

CREATE FUNCTION public.consultoria_perfis_padrao_fotos_e_exames() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
begin perform public.criar_permissoes_fotos_e_exames(new.id); return new; end; $$;

CREATE TRIGGER consultoria_perfis_padrao_fotos_e_exames AFTER INSERT ON public.consultoria
    FOR EACH ROW EXECUTE FUNCTION public.consultoria_perfis_padrao_fotos_e_exames();

SELECT public.criar_permissoes_fotos_e_exames(id) FROM public.consultoria;
