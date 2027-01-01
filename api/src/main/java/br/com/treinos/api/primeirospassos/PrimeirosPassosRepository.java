package br.com.treinos.api.primeirospassos;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * As marcas e os fatos dos Primeiros passos. Só "existe ou não" de cada recurso, nunca nome nem valor. A consultoria é sempre a
 * da sessão: vai explícita em cada subconsulta, além do {@code @TenantId}.
 */
public interface PrimeirosPassosRepository extends JpaRepository<PrimeirosPassosMarca, PrimeirosPassosMarca.Chave> {

    /**
     * Arquivado, inativo ou encerrado também conta: quem já fez uma vez não vê o passo voltar. {@code acesso} é o convite gerado ou
     * o aluno que já entrou: o acesso liberado pelo e-mail no cadastro ainda não foi mandado a ninguém.
     */
    interface Fatos {
        boolean isMarca();
        boolean isAluno();
        boolean isPlano();
        boolean isTreino();
        boolean isDieta();
        boolean isAnamnese();
        boolean isFrequencia();
        boolean isAcesso();
        boolean isReceber();
        boolean isPlanoComercial();
        boolean isContrato();
        boolean isLembretes();
        boolean isReengajamento();
        boolean isAgenda();
        boolean isEquipe();
        boolean isAlimentos();
        boolean isComunidade();
        boolean isLink();
    }

    @Query("""
            select
              case when c.logoTipo is not null or c.corPrimaria <> :corDeFabrica then true else false end as marca,
              case when exists (select a.id from Aluno a where a.consultoriaId = c.id) then true else false end as aluno,
              case when exists (select t.id from PlanoTreino t where t.consultoriaId = c.id and t.versaoPublicada > 0)
                     or exists (select d.id from PlanoDieta d where d.consultoriaId = c.id and d.versaoPublicada > 0)
                     or exists (select m.id from PlanoMobilidade m where m.consultoriaId = c.id and m.versaoPublicada > 0)
                   then true else false end as plano,
              case when exists (select t2.id from PlanoTreino t2 where t2.consultoriaId = c.id) then true else false end as treino,
              case when exists (select d2.id from PlanoDieta d2 where d2.consultoriaId = c.id) then true else false end as dieta,
              case when exists (select q.id from Questionario q where q.consultoriaId = c.id and q.versaoPublicada > 0
                                and q.finalidade = br.com.treinos.api.questionarios.Finalidade.ANAMNESE)
                   then true else false end as anamnese,
              case when c.diasAtualizacaoPadrao is not null
                     or exists (select i.id from AtualizacaoItem i where i.consultoriaId = c.id and i.pastaId is null
                                and i.tipo <> br.com.treinos.api.atualizacoes.AtualizacaoItem.Tipo.FIM)
                   then true else false end as frequencia,
              case when exists (select a.id from Aluno a where a.consultoriaId = c.id and a.conviteHash is not null)
                     or exists (select u.id from Usuario u where u.consultoriaId = c.id and u.ultimoLoginEm is not null
                                and u.papel = br.com.treinos.api.auth.Papel.ALUNO) then true else false end as acesso,
              case when exists (select f.id from FormasDeRecebimento f where f.consultoriaId = c.id
                                and (f.pix = true or f.linkProprio = true or f.overtrainingPay = true))
                     or exists (select k.id from CredencialPagamento k where k.consultoriaId = c.id)
                     or exists (select w.id from CredencialKiwify w where w.consultoriaId = c.id)
                   then true else false end as receber,
              case when exists (select p.id from PlanoComercial p where p.consultoriaId = c.id) then true else false end as planoComercial,
              case when exists (select o.id from ContratoModelo o where o.consultoriaId = c.id) then true else false end as contrato,
              case when exists (select l.id from ConfiguracaoDeLembretes l where l.consultoriaId = c.id and l.ligado = true)
                   then true else false end as lembretes,
              case when exists (select r.id from ReengajamentoConfiguracao r where r.consultoriaId = c.id and r.ligado = true)
                   then true else false end as reengajamento,
              case when exists (select x.id from Compromisso x where x.consultoriaId = c.id)
                     or exists (select e.id from EventoAgenda e where e.consultoriaId = c.id) then true else false end as agenda,
              case when (select count(u.id) from Usuario u where u.consultoriaId = c.id and u.tecnico = false
                         and u.papel = br.com.treinos.api.auth.Papel.TREINADOR) > 1
                     or exists (select v.id from UsuarioConvite v where v.consultoriaId = c.id) then true else false end as equipe,
              case when exists (select n.id from Alimento n where n.consultoriaId = c.id and n.criadoNaMontagem = false
                                and n.tipo = br.com.treinos.api.biblioteca.Alimento.Tipo.ALIMENTO
                                and n.origem = br.com.treinos.api.biblioteca.Exercicio.Origem.MANUAL) then true else false end as alimentos,
              case when exists (select g.id from ComunidadeAula g where g.consultoriaId = c.id)
                     or exists (select h.id from ComunidadeMuralPost h, Usuario z where h.consultoriaId = c.id and z.id = h.autorId
                                and z.papel = br.com.treinos.api.auth.Papel.TREINADOR) then true else false end as comunidade,
              case when exists (select s.id from Questionario s where s.consultoriaId = c.id and s.publicoAberto = true)
                   then true else false end as link
            from Consultoria c where c.id = :consultoriaId""")
    Fatos fatos(UUID consultoriaId, String corDeFabrica);

    /** O aluno ativo mais antigo ao alcance de quem pede ({@code responsavelId} nulo = todos): onde montar o plano e abrir o acesso. */
    @Query("select a.id from Aluno a where a.ativo = true and a.anonimizadoEm is null "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) order by a.criadoEm, a.id limit 1")
    Optional<UUID> alunoAtivo(UUID responsavelId);

    @Query("select p.id from PlanoTreino p join Aluno a on a.id = p.alunoId where p.versaoPublicada > 0 and p.arquivado = false "
            + "and a.ativo = true and (:responsavelId is null or a.responsavelId = :responsavelId) order by p.publicadoEm desc, p.id limit 1")
    Optional<UUID> treinoPublicado(UUID responsavelId);

    @Query("select p.id from PlanoDieta p join Aluno a on a.id = p.alunoId where p.versaoPublicada > 0 and p.arquivado = false "
            + "and a.ativo = true and (:responsavelId is null or a.responsavelId = :responsavelId) order by p.publicadoEm desc, p.id limit 1")
    Optional<UUID> dietaPublicada(UUID responsavelId);

    @Query("select p.id from PlanoMobilidade p join Aluno a on a.id = p.alunoId where p.versaoPublicada > 0 and p.arquivado = false "
            + "and a.ativo = true and (:responsavelId is null or a.responsavelId = :responsavelId) order by p.publicadoEm desc, p.id limit 1")
    Optional<UUID> mobilidadePublicada(UUID responsavelId);

    /** O dispensado só de quem pede e o conferido de qualquer pessoa da consultoria. */
    @Query("select distinct m.marca from PrimeirosPassosMarca m where m.usuarioId = :usuarioId "
            + "or m.marca <> br.com.treinos.api.primeirospassos.PrimeirosPassosMarca.Marca.DISPENSADO")
    List<PrimeirosPassosMarca.Marca> marcas(UUID usuarioId);
}
