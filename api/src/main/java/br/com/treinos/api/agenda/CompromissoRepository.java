package br.com.treinos.api.agenda;

import br.com.treinos.api.web.Buscas;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Toda leitura sai filtrada pela consultoria da sessão ({@code @TenantId} em {@link Compromisso} e em
 * {@link CompromissoAluno}). As consultas que juntam as duas tabelas levam a consultoria explícita, sem depender só do
 * filtro do tenant. A remoção por aluno (anonimização, "Excluir minha conta") está em {@link AgendaService#apagarDoAluno}.
 */
public interface CompromissoRepository extends JpaRepository<Compromisso, UUID> {

    String DO_PERIODO = "select c from Compromisso c where c.inicio < :ate and c.fim > :de "
            + "and (:responsavelId is null or c.responsavelId = :responsavelId) "
            + "and exists (select 1 from CompromissoAluno ca where ca.consultoriaId = c.consultoriaId "
            + "and ca.compromissoId = c.id and ca.situacao in :situacoes) ";

    /**
     * Compromissos que tocam o período [{@code de}, {@code ate}) (sobreposição, não só o início: o das 23:30 de 60 minutos
     * aparece também no dia seguinte), com o responsável pedido e algum participante numa das situações pedidas.
     */
    @Query(DO_PERIODO + "order by c.inicio, c.id")
    List<Compromisso> doPeriodo(Instant de, Instant ate, UUID responsavelId, Collection<SituacaoCompromisso> situacoes);

    /** {@link #doPeriodo} com o texto no nome de algum aluno ou no local; {@code padrao} de {@link Buscas#padraoSemAcento}. */
    @Query(DO_PERIODO
            + "and (" + Buscas.SQL_SEM_ACENTO_ANTES + "coalesce(c.local, '')" + Buscas.SQL_SEM_ACENTO_DEPOIS + " like :padrao escape '\\' "
            + "or exists (select 1 from CompromissoAluno cb join Aluno a on a.id = cb.alunoId and a.consultoriaId = cb.consultoriaId "
            + "where cb.consultoriaId = c.consultoriaId and cb.compromissoId = c.id "
            + "and " + Buscas.SQL_SEM_ACENTO_ANTES + "a.nome" + Buscas.SQL_SEM_ACENTO_DEPOIS + " like :padrao escape '\\')) "
            + "order by c.inicio, c.id")
    List<Compromisso> doPeriodoComTexto(Instant de, Instant ate, UUID responsavelId, Collection<SituacaoCompromisso> situacoes,
                                        String padrao);

    /**
     * Só o horário ({@code [inicio, fim]}) dos compromissos que tocam [{@code de}, {@code ate}), com o mesmo filtro de
     * responsável e situação de {@link #doPeriodo}: o resumo do Ano conta sem carregar compromisso, participante nem nome.
     */
    @Query("select c.inicio, c.fim from Compromisso c where c.inicio < :ate and c.fim > :de "
            + "and (:responsavelId is null or c.responsavelId = :responsavelId) "
            + "and exists (select 1 from CompromissoAluno ca where ca.consultoriaId = c.consultoriaId "
            + "and ca.compromissoId = c.id and ca.situacao in :situacoes)")
    List<Object[]> horariosDoPeriodo(Instant de, Instant ate, UUID responsavelId, Collection<SituacaoCompromisso> situacoes);

    /**
     * Quantos compromissos não cancelados do responsável se sobrepõem a [{@code inicio}, {@code fim}), menos os
     * {@code ignorar} (o próprio ao remarcar; todas as ocorrências do escopo ao mudar uma série, para uma não conflitar com
     * a posição antiga da outra). Nunca vazio: sem ninguém para ignorar, passe um id que não existe. Encostar (um termina às
     * 10:00, o outro começa às 10:00) não é conflito.
     */
    @Query("select count(c) from Compromisso c where c.responsavelId = :responsavelId and c.cancelado = false "
            + "and c.inicio < :fim and c.fim > :inicio and c.id not in :ignorar")
    long sobrepostos(UUID responsavelId, Instant inicio, Instant fim, Collection<UUID> ignorar);

    /**
     * Só o horário ({@code [inicio, fim]}) dos compromissos NÃO cancelados do responsável que se sobrepõem a [{@code de},
     * {@code ate}): o MESMO critério de {@link #sobrepostos} (responsável, {@code cancelado = false}, {@code inicio < ate e
     * fim > de}), em lista, para o aviso de cruzamento de um evento pessoal. Nenhum texto, aluno ou id sai daqui. Quem chama
     * limita o tamanho pelo {@code limite}.
     */
    @Query("select c.inicio, c.fim from Compromisso c where c.responsavelId = :responsavelId and c.cancelado = false "
            + "and c.inicio < :ate and c.fim > :de order by c.inicio, c.id")
    List<Object[]> horariosNaoCanceladosDoResponsavel(UUID responsavelId, Instant de, Instant ate, Pageable limite);

    /** As ocorrências de uma série, em ordem de início. */
    List<Compromisso> findBySerieIdOrderByInicioAscIdAsc(UUID serieId);

    /**
     * Para cada compromisso de série entre os {@code ids}: {@code [id, posição (1 a N, por início), N]}, contando as
     * canceladas. Os avulsos não aparecem.
     */
    @Query("select c.id, "
            + "(select count(x) from Compromisso x where x.consultoriaId = c.consultoriaId and x.serieId = c.serieId "
            + "and x.inicio <= c.inicio), "
            + "(select count(y) from Compromisso y where y.consultoriaId = c.consultoriaId and y.serieId = c.serieId) "
            + "from Compromisso c where c.id in :ids and c.serieId is not null")
    List<Object[]> posicoesNaSerie(Collection<UUID> ids);

    /**
     * Os próximos do aluno (ainda não terminados) em que a situação DELE é uma das pedidas: cada linha é
     * {@code [Compromisso, SituacaoCompromisso do aluno, ConfirmacaoDePresenca ou nulo]}.
     */
    @Query("select c, ca.situacao, ca.confirmacao from Compromisso c join CompromissoAluno ca on ca.compromissoId = c.id "
            + "where c.consultoriaId = :consultoriaId and ca.consultoriaId = :consultoriaId and ca.alunoId = :alunoId "
            + "and c.fim > :agora and ca.situacao in :situacoes order by c.inicio, c.id")
    List<Object[]> proximosDoAluno(UUID consultoriaId, UUID alunoId, Instant agora, Collection<SituacaoCompromisso> situacoes);

    /** Todos os compromissos do aluno (exportação): cada linha é {@code [Compromisso, SituacaoCompromisso do aluno, ConfirmacaoDePresenca ou nulo]}. */
    @Query("select c, ca.situacao, ca.confirmacao from Compromisso c join CompromissoAluno ca on ca.compromissoId = c.id "
            + "where c.consultoriaId = :consultoriaId and ca.consultoriaId = :consultoriaId and ca.alunoId = :alunoId "
            + "order by c.inicio, c.id")
    List<Object[]> doAluno(UUID consultoriaId, UUID alunoId);

    /**
     * Dos {@code alunoIds}, os que têm outro compromisso não cancelado que se sobrepõe a [{@code inicio}, {@code fim}) e em
     * que eles mesmos não estão cancelados, menos o {@code ignorar}. Só o id do aluno: nada do outro compromisso.
     */
    @Query("select distinct ca.alunoId from CompromissoAluno ca join Compromisso c on c.id = ca.compromissoId "
            + "where c.consultoriaId = :consultoriaId and ca.consultoriaId = :consultoriaId and ca.alunoId in :alunoIds "
            + "and c.cancelado = false and ca.situacao <> br.com.treinos.api.agenda.SituacaoCompromisso.CANCELADO "
            + "and c.inicio < :fim and c.fim > :inicio and (:ignorar is null or c.id <> :ignorar)")
    List<UUID> alunosOcupados(UUID consultoriaId, Collection<UUID> alunoIds, Instant inicio, Instant fim, UUID ignorar);
}
