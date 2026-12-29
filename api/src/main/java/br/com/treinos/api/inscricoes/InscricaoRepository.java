package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.Aluno;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Toda leitura sai filtrada pela consultoria da sessão ({@code @TenantId} em {@link Inscricao} e {@code Aluno}). Os
 * {@code delete} em lote levam a consultoria ou o aluno explícitos, sem depender do filtro do tenant.
 */
public interface InscricaoRepository extends JpaRepository<Inscricao, UUID>, JpaSpecificationExecutor<Inscricao> {

    /** Contato de uma inscrição, só para o aviso de duplicidade (e-mail já em minúsculas). */
    record Contato(UUID id, String email, String whatsapp, SituacaoInscricao situacao) {
    }

    /** Entrada e aceite de uma inscrição (tempo até o aceite, nos indicadores). */
    record EntradaEAceite(Instant criadaEm, Instant aceitaEm) {
    }

    /** Linha da contagem por origem (indicadores). */
    record PorOrigem(Crm.Origem origem, long entradas, long aceites) {
    }

    record PorSituacao(SituacaoInscricao situacao, long quantidade) {
    }

    record PorResponsavel(UUID responsavelId, long entradas, long aceites) {
    }

    /** Propostas com valor; {@code centavos} nulo sem nenhuma. */
    record SomaDePropostas(long quantidade, Long centavos) {
    }

    /** E-mail (em minúsculas) de um aluno, só para o aviso de duplicidade. */
    record AlunoComEmail(UUID id, String email) {
    }

    /** Entradas do link por uma oferta (o limite dela). */
    long countByQuestionarioIdAndOfertaIdNotNull(UUID questionarioId);

    /** O mesmo envio de oferta repetido há pouco (clique duplo ou voltar do navegador): não vira outra inscrição. */
    List<Inscricao> findByQuestionarioIdAndWhatsappAndNomeAndOfertaIdAndCriadaEmAfter(UUID questionarioId, String whatsapp,
                                                                                     String nome, UUID ofertaId, Instant desde);

    /** O mesmo formulário enviado há pouco pela mesma pessoa (WhatsApp e nome): o aviso de interessado não repete. */
    boolean existsByQuestionarioIdAndWhatsappAndNomeAndCriadaEmAfter(UUID questionarioId, String whatsapp, String nome, Instant desde);

    /** Trava a inscrição: dois aceites (ou aceite e recusa) simultâneos ficam em série. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Inscricao i where i.id = :id")
    Optional<Inscricao> buscarParaAlterar(UUID id);

    /** Trava várias (ações em lote) sempre na ordem do id, para dois lotes não se travarem em cruz. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from Inscricao i where i.id in :ids order by i.id")
    List<Inscricao> travarVarias(Collection<UUID> ids);

    /** Inscrições (de qualquer situação) com o mesmo e-mail ou WhatsApp (o chamador tira a própria da conta). */
    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$Contato(i.id, lower(i.email), i.whatsapp, i.situacao) "
            + "from Inscricao i where lower(i.email) in :emails or i.whatsapp in :whatsapps")
    List<Contato> comContato(Collection<String> emails, Collection<String> whatsapps);

    /** Até 20 inscrições com o mesmo e-mail ou WhatsApp, mais novas primeiro (a própria fica de fora). */
    @Query("select i from Inscricao i where i.id <> :id and ((:email is not null and lower(i.email) = :email) "
            + "or i.whatsapp = :whatsapp) order by i.criadaEm desc, i.id")
    List<Inscricao> semelhantes(UUID id, String email, String whatsapp, Pageable limite);

    /** Alunos da consultoria com um destes e-mails (o cadastro do aluno não tem telefone). */
    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$AlunoComEmail(a.id, lower(a.email)) "
            + "from Aluno a where lower(a.email) in :emails order by a.criadoEm")
    List<AlunoComEmail> alunosComEmail(Collection<String> emails);

    /**
     * Indicação por link: o aluno com este código, só se estiver ativo e não anonimizado. O {@code @TenantId} restringe à
     * consultoria da sessão (a do link público, dentro do {@code TenantContext.executarComo}); de outra consultoria, vazio.
     * Chamar só depois do INSERT da inscrição (consultoria antes de aluno, como a anonimização). Trava a linha em modo
     * compartilhado até o fim da transação: a anonimização trava o aluno para escrita, então ela espera a
     * inscrição gravar (e depois zera a coluna) ou termina antes e este código já não vale.
     */
    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select a from Aluno a where a.codigoIndicacao = :codigo and a.ativo = true and a.anonimizadoEm is null")
    Optional<Aluno> indicadorValido(UUID codigo);

    /**
     * Grava o indicador na inscrição recém-criada (a coluna é {@code updatable=false} na entidade). Roda depois do INSERT e do
     * {@link #indicadorValido}, com a linha do aluno já travada; não sobe a versão.
     */
    @Modifying(flushAutomatically = true)
    @Query("update Inscricao i set i.indicadoPorAlunoId = :aluno where i.id = :id")
    int gravarIndicador(UUID id, UUID aluno);

    /** Nome do aluno da consultoria (só o detalhe da inscrição, para quem tem {@code ALUNO_LER}). */
    @Query("select a.nome from Aluno a where a.id = :id")
    Optional<String> nomeDoAluno(UUID id);

    Optional<Inscricao> findByAlunoId(UUID alunoId);

    Optional<Inscricao> findByPedidoId(UUID pedidoId);

    /** A inscrição em atendimento mais nova com este WhatsApp (já no formato gravado). */
    Optional<Inscricao> findFirstByWhatsappAndSituacaoInOrderByCriadaEmDesc(String whatsapp, Collection<SituacaoInscricao> situacoes);

    /** Inscrições da consultoria recebidas desde {@code inicio} (teto diário do link público; a reserva tem o dela). */
    @Query("select count(i) from Inscricao i where i.origemCadastro = :origemCadastro and i.criadaEm > :inicio "
            + "and (i.origemLink is null or i.origemLink <> 'reserva-online')")
    long entradasDoLink(Crm.OrigemCadastro origemCadastro, Instant inicio);

    // ---- Indicadores (períodos [inicio, fim)) ----

    @Query("select count(i) from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim")
    long entradas(Instant inicio, Instant fim);

    @Query("select count(distinct i.whatsappDigitos) from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim")
    long pessoas(Instant inicio, Instant fim);

    @Query("select count(i) from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim and i.aceitaEm is not null")
    long aceitesDasEntradas(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$EntradaEAceite(i.criadaEm, i.aceitaEm) "
            + "from Inscricao i where i.aceitaEm >= :inicio and i.aceitaEm < :fim")
    List<EntradaEAceite> aceites(Instant inicio, Instant fim, Pageable limite);

    @Query("select count(i) from Inscricao i where i.aceitaEm >= :inicio and i.aceitaEm < :fim")
    long contarAceites(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$PorOrigem(i.origem, count(i), "
            + "sum(case when i.aceitaEm is not null then 1L else 0L end)) "
            + "from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim group by i.origem")
    List<PorOrigem> porOrigem(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$PorSituacao(i.situacao, count(i)) "
            + "from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim group by i.situacao")
    List<PorSituacao> porSituacao(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoDtos$PorOrigemCadastro(i.origemCadastro, count(i), "
            + "sum(case when i.aceitaEm is not null then 1L else 0L end)) "
            + "from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim group by i.origemCadastro order by i.origemCadastro")
    List<InscricaoDtos.PorOrigemCadastro> porOrigemCadastro(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$PorResponsavel(i.responsavelId, count(i), "
            + "sum(case when i.aceitaEm is not null then 1L else 0L end)) "
            + "from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim group by i.responsavelId")
    List<PorResponsavel> porResponsavel(Instant inicio, Instant fim);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$SomaDePropostas(count(i), sum(i.propostaValorCentavos)) "
            + "from Inscricao i where i.propostaValorCentavos is not null and i.situacao in :situacoes")
    SomaDePropostas propostasNasSituacoes(Collection<SituacaoInscricao> situacoes);

    @Query("select new br.com.treinos.api.inscricoes.InscricaoRepository$SomaDePropostas(count(i), sum(i.propostaValorCentavos)) "
            + "from Inscricao i where i.propostaValorCentavos is not null and i.aceitaEm >= :inicio and i.aceitaEm < :fim")
    SomaDePropostas propostasAceitas(Instant inicio, Instant fim);

    @Query("select count(i) from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim "
            + "and i.situacao in (br.com.treinos.api.inscricoes.SituacaoInscricao.NOVA, "
            + "br.com.treinos.api.inscricoes.SituacaoInscricao.EM_CONTATO, "
            + "br.com.treinos.api.inscricoes.SituacaoInscricao.EM_NEGOCIACAO) "
            + "and i.pagamento = br.com.treinos.api.inscricoes.PagamentoInscricao.AGUARDANDO")
    long aguardandoPagamento(Instant inicio, Instant fim);

    @Query("select count(i) from Inscricao i where i.criadaEm >= :inicio and i.criadaEm < :fim "
            + "and i.pagamento in (br.com.treinos.api.inscricoes.PagamentoInscricao.CONFIRMADO_MANUAL, "
            + "br.com.treinos.api.inscricoes.PagamentoInscricao.PAGO_ONLINE)")
    long pagaram(Instant inicio, Instant fim);

    @Query("select count(i) from Inscricao i where i.aceitaEm >= :inicio and i.aceitaEm < :fim "
            + "and i.aceitaSemCobranca = true")
    long cortesias(Instant inicio, Instant fim);

    /**
     * Retenção: recusadas e desistentes sem atividade desde antes do limite. As notas saem pela FK em cascata. Quem
     * registra atividade grava {@code ultimaAtividadeEm} na mesma linha antes (ver {@link #registrarAtividade}): o
     * {@code delete} espera a trava da linha e confere de novo o valor gravado, então uma nota de agora segura a limpeza.
     * Quem pagou pelo link nunca é apagado (é o registro de um dinheiro recebido), nem quem tem pagamento em conferência
     * ({@code emConferencia}): os dois passam pelo {@link #reduzirEncerradas}.
     */
    @Modifying
    @Query("delete from Inscricao i where i.consultoriaId = :consultoriaId and i.situacao in :situacoes "
            + "and i.ultimaAtividadeEm < :limite and not exists (select 1 from CobrancaPreAceite c where c.inscricaoId = i.id "
            + "and c.situacao = br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao.PAGA) and i.id not in :emConferencia")
    int apagarEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite, Collection<UUID> emConferencia);

    /**
     * Retenção das que não são apagadas (pagaram): sai o que a pessoa respondeu e o que a equipe escreveu, ficam a identificação e o
     * pagamento. Rodar depois de {@link #apagarEncerradas}, com {@link #apagarNotasDasEncerradas} e as outras do mesmo filtro.
     */
    @Modifying
    @Query("update Inscricao i set i.questionarioVersaoId = null, i.respostas = null, i.objetivo = null, i.observacao = null, "
            + "i.sexo = null, i.interesse = null, i.modalidadeDesejada = null, i.previsaoInicio = null, i.indicadoPor = null, "
            + "i.indicadoPorAlunoId = null, i.planoOutroTexto = null, i.motivoDetalhe = null, i.propostaCondicoes = null, "
            + "i.chamarDeNovoEm = null "
            + "where i.consultoriaId = :consultoriaId and i.situacao in :situacoes and i.ultimaAtividadeEm < :limite")
    int reduzirEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite);

    @Modifying
    @Query("delete from InscricaoNota n where n.consultoriaId = :consultoriaId and n.inscricaoId in (select i.id from Inscricao i "
            + "where i.consultoriaId = :consultoriaId and i.situacao in :situacoes and i.ultimaAtividadeEm < :limite)")
    int apagarNotasDasEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite);

    @Modifying
    @Query("delete from InscricaoRetorno r where r.consultoriaId = :consultoriaId and r.inscricaoId in (select i.id from Inscricao i "
            + "where i.consultoriaId = :consultoriaId and i.situacao in :situacoes and i.ultimaAtividadeEm < :limite)")
    int apagarRetornosDasEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite);

    @Modifying
    @Query("delete from InscricaoContato c where c.consultoriaId = :consultoriaId and c.inscricaoId in (select i.id from Inscricao i "
            + "where i.consultoriaId = :consultoriaId and i.situacao in :situacoes and i.ultimaAtividadeEm < :limite)")
    int apagarContatosDasEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite);

    /** Versões que alguma inscrição respondeu (os destaques leem as opções antigas por elas). */
    @Query("select distinct i.questionarioVersaoId from Inscricao i where i.questionarioVersaoId is not null")
    List<UUID> versoesRespondidas();

    /** Do histórico só ficam os eventos do pagamento ({@code manter}); os outros levam texto da equipe. */
    @Modifying
    @Query("delete from InscricaoEvento e where e.consultoriaId = :consultoriaId and e.tipo not in :manter and e.inscricaoId in "
            + "(select i.id from Inscricao i where i.consultoriaId = :consultoriaId and i.situacao in :situacoes "
            + "and i.ultimaAtividadeEm < :limite)")
    int apagarEventosDasEncerradas(UUID consultoriaId, Collection<SituacaoInscricao> situacoes, Instant limite,
                                   Collection<Crm.TipoEvento> manter);

    /**
     * Atividade que não altera a inscrição (nota, retorno, mensagem preparada): só a coluna da atividade, sem subir a
     * versão (quem está editando o andamento não leva 409 por uma nota). Trava a linha até o fim da transação;
     * devolve 0 se a inscrição não existe mais (outra consultoria ou apagada pela retenção).
     */
    @Modifying(flushAutomatically = true, clearAutomatically = false)
    @Query("update Inscricao i set i.ultimaAtividadeEm = :agora where i.consultoriaId = :consultoriaId and i.id = :id")
    int registrarAtividade(UUID consultoriaId, UUID id, Instant agora);
}
