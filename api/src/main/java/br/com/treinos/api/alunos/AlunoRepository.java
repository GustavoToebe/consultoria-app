package br.com.treinos.api.alunos;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Toda consulta já sai filtrada pela consultoria da sessão ({@code @TenantId} em {@link Aluno}), também as da lista com
 * filtros ({@link FiltrosDaListaDeAlunos#especificacao}, Criteria).
 */
public interface AlunoRepository extends JpaRepository<Aluno, UUID>, JpaSpecificationExecutor<Aluno> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Aluno a where a.id = :id")
    Optional<Aluno> buscarParaAlterar(UUID id);

    /** Trava vários alunos da consultoria atual de uma vez (ações em lote), em ordem de id para não travar em círculo. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Aluno a where a.id in :ids order by a.id")
    List<Aluno> buscarParaAlterarVarios(java.util.Collection<UUID> ids);

    /**
     * Dos e-mails já normalizados ({@code Emails.normalizar}), os que são de dois ou mais alunos, ativos ou não, não anonimizados e sem
     * conta da consultoria atual, na seleção ou fora dela: o "liberar acesso" em lote não dá conta a nenhum deles (M3).
     */
    @Query("select lower(trim(a.email)) from Aluno a where a.anonimizadoEm is null and a.usuarioId is null "
            + "and lower(trim(a.email)) in :emails group by lower(trim(a.email)) having count(a) > 1")
    List<String> emailsRepetidosSemConta(java.util.Collection<String> emails);

    /** Quais destes alunos (da consultoria atual) têm este responsável: a trava "só os próprios alunos" ({@link AlunosDoEscopo}). */
    @Query("select a.id from Aluno a where a.id in :ids and a.responsavelId = :responsavelId")
    List<UUID> idsDoResponsavel(java.util.Collection<UUID> ids, UUID responsavelId);

    /** Trava o aluno do convite: dois aceites simultâneos ficam em série e só o primeiro consome o código. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Aluno a where a.conviteHash = :hash")
    Optional<Aluno> buscarPorConviteParaAlterar(String hash);

    @Query("select a from Aluno a where a.conviteHash = :hash")
    Optional<Aluno> buscarPorConvite(String hash);

    /** O aluno do usuário (único por consultoria da sessão); de outra consultoria ou sem aluno, vazio. */
    Optional<Aluno> findByUsuarioId(UUID usuarioId);

    /** Como {@link #findByUsuarioId}, travando a linha (moderação do apelido). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Aluno a where a.usuarioId = :usuarioId")
    Optional<Aluno> buscarPorUsuarioParaAlterar(UUID usuarioId);

    /**
     * Alunos ativos, não anonimizados e com acesso não desativado nem pausado, da consultoria da sessão (o {@code @TenantId}) e sem o do próprio {@code usuarioId}:
     * a base da lista de colegas. Uma consulta só; o filtro de reserva e idade é feito pela regra pura, em memória.
     */
    @Query("select new br.com.treinos.api.alunos.ColegaDaComunidade(a.id, a.usuarioId, a.nome, a.apelido, a.perfilReservado, a.dataNascimento, a.exibicaoDoNome) "
            + "from Aluno a where a.ativo = true and a.anonimizadoEm is null and a.usuarioId is not null and a.usuarioId <> :usuarioId "
            + "and a.acessoDesativadoMotivo is null")
    List<ColegaDaComunidade> colegasDaComunidade(UUID usuarioId);

    /**
     * Quem votou ou escreveu (por id de usuário) que é aluno, em qualquer situação, numa consulta só (mural e comentários também
     * a usam). Quem não vem é da equipe. Voto de anonimizado não existe (a anonimização os apaga); post e comentário dele ficam.
     */
    @Query("select new br.com.treinos.api.alunos.VotanteDaComunidade(a.id, a.usuarioId, a.nome, a.apelido, a.ativo, a.anonimizadoEm, "
            + "a.perfilReservado, a.dataNascimento, a.exibicaoDoNome, a.acessoDesativadoMotivo) from Aluno a where a.usuarioId in :usuarioIds")
    List<VotanteDaComunidade> votantesDaComunidade(java.util.Collection<UUID> usuarioIds);

    /** Alunos da consultoria da sessão com este e-mail, sem diferenciar maiúsculas (importação assistida). */
    List<Aluno> findByEmailIgnoreCase(String email);

    /** CPF já formatado; a consulta fica só na consultoria da sessão. */
    boolean existsByCpf(String cpf);

    boolean existsByCpfAndIdNot(String cpf, UUID id);

    /** O {@code AcessoPausadoInterceptor} pergunta só isto a cada requisição do aluno (sem carregar a entidade). */
    boolean existsByIdAndAcessoDesativadoMotivo(UUID id, MotivoDoAcessoDesativado motivo);

    long countByAtivoTrue();

    /** Os "alunos" da página da consultoria. */
    long countByAtivoTrueAndAnonimizadoEmIsNull();

    /** A profissão de cada aluno (nula = não informada), para as opções do filtro; {@code ativo} e responsável nulos = todos. */
    @Query("select a.profissao from Aluno a where (:ativo is null or a.ativo = :ativo) "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    List<String> profissoesDoEscopo(Boolean ativo, UUID responsavelId);

    /** Quem o preenchimento da profissão olha (não anonimizados sem ela), em ordem de id para travar sem círculo. */
    @Query("select a.id from Aluno a where a.profissao is null and a.anonimizadoEm is null "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId) order by a.id")
    List<UUID> idsSemProfissao(UUID responsavelId);

    List<Aluno> findByAtivoTrueOrderByNomeAsc();

    /** Alunos ativos; com {@code responsavelId} só os dele ("Meus alunos"). Painel e listas usam esta mesma consulta. */
    @Query("select a from Aluno a where a.ativo = true and (:responsavelId is null or a.responsavelId = :responsavelId) "
            + "order by a.nome asc")
    List<Aluno> ativosDoEscopo(UUID responsavelId);

    /**
     * Alunos inativos e não anonimizados; com {@code responsavelId} só os dele. Mesmo filtro de responsável do
     * {@link #ativosDoEscopo}; só a contagem do painel (a rosca de alunos por situação).
     */
    @Query("select count(a) from Aluno a where a.ativo = false and a.anonimizadoEm is null "
            + "and (:responsavelId is null or a.responsavelId = :responsavelId)")
    long contarInativosNaoAnonimizadosDoEscopo(UUID responsavelId);

    /**
     * Alunos ativos e não anonimizados do responsável: a contagem do limite de alunos do treinador (D6) e a mesma dos Números.
     * {@code exceto} tira da conta um aluno que já pode estar gravado com o responsável (o que a operação está mexendo); nulo = ninguém.
     */
    @Query("select count(a) from Aluno a where a.responsavelId = :responsavelId and a.ativo = true and a.anonimizadoEm is null "
            + "and (:exceto is null or a.id <> :exceto)")
    long contarAtivosDoResponsavel(UUID responsavelId, UUID exceto);

    /**
     * Dia e mês de nascimento dos alunos ativos e não anonimizados com data informada, só do responsável quando vier
     * ({@code @TenantId} limita à consultoria da sessão). O ano nunca sai da consulta (D1 do plano de aniversários).
     */
    @Query("select new br.com.treinos.api.alunos.NascimentoSemAno(a.id, a.nome, extract(month from a.dataNascimento), "
            + "extract(day from a.dataNascimento), coalesce(u.telefone, a.telefoneSemAcesso)) from Aluno a "
            + "left join Usuario u on u.id = a.usuarioId where a.ativo = true and a.anonimizadoEm is null "
            + "and a.dataNascimento is not null and (:responsavelId is null or a.responsavelId = :responsavelId)")
    List<NascimentoSemAno> nascimentosSemAnoDoEscopo(UUID responsavelId);

    /** Telefone dos alunos (o do usuário ou, sem acesso, o do cadastro), a mesma regra da ficha; para o WhatsApp do "Sem registro", das automações e da lista de alunos. */
    @Query("select new br.com.treinos.api.alunos.TelefoneDoAluno(a.id, coalesce(u.telefone, a.telefoneSemAcesso)) from Aluno a "
            + "left join Usuario u on u.id = a.usuarioId where a.id in :alunoIds")
    List<TelefoneDoAluno> telefones(java.util.Collection<UUID> alunoIds);

    // ---- Pods da comunidade (V082) ----

    /** O pod do aluno lido do banco agora; vazio = sem pod (ou aluno de outra consultoria). É o que decide quem vê o mural do grupo. */
    @Query("select a.podId from Aluno a where a.id = :alunoId and a.podId is not null")
    Optional<UUID> podDoAluno(UUID alunoId);

    /** Quantos alunos estão no pod agora (inativar e anonimizar zeram o pod, então só ativos contam). Chamar com a linha do pod travada. */
    @Query("select count(a) from Aluno a where a.podId = :podId")
    long contarDoPod(UUID podId);

    /**
     * Coloca o aluno no pod só se ele ainda é aluno ativo, não anonimizado e com acesso (a ficha pode ter mudado desde que foi lida).
     * Devolve quantas linhas mudou (0 = não pode mais). Sempre com a consultoria explícita.
     * Limpa o contexto depois: quem chama relê o aluno para saber por que não pôde entrar.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Aluno a set a.podId = :podId where a.id = :alunoId and a.consultoriaId = :consultoriaId and a.ativo = true "
            + "and a.anonimizadoEm is null and a.usuarioId is not null")
    int colocarNoPod(UUID consultoriaId, UUID alunoId, UUID podId);

    /*
     * Acesso desativado (V100/V104): só estes updates gravam as duas colunas (só leitura na JPA), sem regravar a ficha nem
     * subir a versão. Quem chama já travou o aluno; a condição no WHERE repete a regra, para valer mesmo com a entidade em
     * memória desatualizada. Devolvem quantas linhas mudaram (0 = a regra não deixou).
     */

    /** O motivo gravado no banco (escalar: não devolve a instância do contexto); nulo = acesso normal ou aluno de outra consultoria. */
    @Query("select a.acessoDesativadoMotivo from Aluno a where a.id = :alunoId")
    MotivoDoAcessoDesativado motivoDoAcessoDesativado(UUID alunoId);

    /** Pausa por atraso só quem está com o acesso normal (nunca sobrescreve MANUAL nem a data de uma pausa anterior). */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.acessoDesativadoEm = :quando, "
            + "a.acessoDesativadoMotivo = br.com.treinos.api.alunos.MotivoDoAcessoDesativado.ATRASO "
            + "where a.id = :alunoId and a.consultoriaId = :consultoriaId and a.acessoDesativadoMotivo is null")
    int pausarAcessoPorAtraso(UUID consultoriaId, UUID alunoId, Instant quando);

    /** Desativação manual: vale com o acesso normal e troca a pausa por atraso por MANUAL; já MANUAL não muda. */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.acessoDesativadoEm = :quando, "
            + "a.acessoDesativadoMotivo = br.com.treinos.api.alunos.MotivoDoAcessoDesativado.MANUAL "
            + "where a.id = :alunoId and a.consultoriaId = :consultoriaId and (a.acessoDesativadoMotivo is null "
            + "or a.acessoDesativadoMotivo = br.com.treinos.api.alunos.MotivoDoAcessoDesativado.ATRASO)")
    int desativarAcessoManualmente(UUID consultoriaId, UUID alunoId, Instant quando);

    /** Limpa só a pausa por atraso (quitação e "Reativar acesso" do Financeiro); MANUAL nunca sai por aqui. */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.acessoDesativadoEm = null, a.acessoDesativadoMotivo = null "
            + "where a.id = :alunoId and a.consultoriaId = :consultoriaId "
            + "and a.acessoDesativadoMotivo = br.com.treinos.api.alunos.MotivoDoAcessoDesativado.ATRASO")
    int reativarAcessoPausadoPorAtraso(UUID consultoriaId, UUID alunoId);

    /** Limpa o acesso desativado por qualquer motivo: "Reativar acesso" do cartão Acesso ao app e a anonimização. */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.acessoDesativadoEm = null, a.acessoDesativadoMotivo = null "
            + "where a.id = :alunoId and a.consultoriaId = :consultoriaId")
    int limparAcessoDesativado(UUID consultoriaId, UUID alunoId);

    /**
     * "Nunca pausar automaticamente" por atraso (V124; a coluna é só leitura na JPA). Sem subir a versão do cadastro. Limpa o
     * contexto depois: quem chama relê o aluno para devolver a ficha com o valor novo.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Aluno a set a.pausaAutomaticaNunca = :nunca where a.id = :alunoId and a.consultoriaId = :consultoriaId")
    int definirPausaAutomaticaNunca(UUID consultoriaId, UUID alunoId, boolean nunca);

    /** Escolha do próprio aluno no "Treinando agora" (V301; a coluna é só leitura na JPA); nulo = ligado. Sem subir a versão. */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.treinoAoVivoDesligadoEm = :quando where a.id = :alunoId and a.consultoriaId = :consultoriaId")
    int definirTreinoAoVivoDesligadoEm(UUID consultoriaId, UUID alunoId, Instant quando);

    /** Tira o aluno do pod (nulo é válido): inativar, anonimizar, "Excluir minha conta" e a remoção pela equipe. */
    @Modifying(flushAutomatically = true)
    @Query("update Aluno a set a.podId = null where a.id = :alunoId and a.consultoriaId = :consultoriaId")
    int tirarDoPod(UUID consultoriaId, UUID alunoId);

    /** Membros por pod e quantos têm data de nascimento depois de {@code corte} (menores de 18); só as contagens saem daqui. */
    interface ContagemDoPod {
        UUID getPodId();
        long getMembros();
        Long getMenores();
    }

    @Query("select a.podId as podId, count(a) as membros, sum(case when a.dataNascimento > :corte then 1 else 0 end) as menores "
            + "from Aluno a where a.podId is not null group by a.podId")
    List<ContagemDoPod> contagensDosPods(java.time.LocalDate corte);
}
