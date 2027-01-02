package br.com.treinos.api.conversas;

import br.com.treinos.api.inscricoes.SituacaoInscricao;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Consultas das conversas, todas filtradas pela consultoria da sessão ({@code @TenantId}). {@link #VISIVEL} é a única regra de quem
 * vê: sem cadastro (inclusive a que só tem sugestão de interessado), só o dono do número; de aluno, a equipe (com a trava "só os
 * próprios alunos", só o responsável); de
 * interessado, quem também vê inscrições. A escondida pelo dono não aparece a ninguém.
 */
interface ConversaRepository extends JpaRepository<Conversa, UUID> {

    String VISIVEL = """
            (not exists (select 1 from ConversaEscondida h where h.conversaId = c.id)
             and ((c.alunoId is null and c.inscricaoId is null and c.donoId = :eu)
             or (c.alunoId is not null and (:travado = false
                 or c.alunoId in (select a.id from Aluno a where a.responsavelId = :eu)))
             or (:interessados = true and c.inscricaoId is not null and (:travado = false
                 or c.inscricaoId in (select i.id from Inscricao i where i.alunoId is null
                     or i.alunoId in (select a2.id from Aluno a2 where a2.responsavelId = :eu))))))
            """;

    @Query("select c from Conversa c where c.id = :id and " + VISIVEL)
    Optional<Conversa> visivel(@Param("id") UUID id, @Param("eu") UUID eu, @Param("travado") boolean travado,
                               @Param("interessados") boolean interessados);

    @Query("select c from Conversa c where " + VISIVEL + """
             and c.arquivadaEm is null
             and (:filtro = 'TODAS'
                  or (:filtro = 'NAO_LIDAS' and c.naoLidas > 0)
                  or (:filtro = 'ALUNOS' and c.alunoId is not null)
                  or (:filtro = 'INTERESSADOS' and c.inscricaoId is not null)
                  or (:filtro = 'SEM_CADASTRO' and c.alunoId is null and c.inscricaoId is null))
             and (c.ultimaMensagemEm < :antesDe or (c.ultimaMensagemEm = :antesDe and c.id < :antesDoId))
            order by c.ultimaMensagemEm desc, c.id desc
            """)
    List<Conversa> listar(@Param("eu") UUID eu, @Param("travado") boolean travado, @Param("interessados") boolean interessados,
                          @Param("filtro") String filtro, @Param("antesDe") Instant antesDe, @Param("antesDoId") UUID antesDoId,
                          Limit limite);

    @Query("select c from Conversa c where " + VISIVEL + """
             and (lower(c.contatoNome) like :nome escape '!' or c.contatoTelefone like :numero
                  or c.alunoId in (select a3.id from Aluno a3 where lower(a3.nome) like :nome escape '!')
                  or c.inscricaoId in (select i3.id from Inscricao i3 where lower(i3.nome) like :nome escape '!'))
            order by c.ultimaMensagemEm desc, c.id desc
            """)
    List<Conversa> buscar(@Param("eu") UUID eu, @Param("travado") boolean travado, @Param("interessados") boolean interessados,
                          @Param("nome") String nome, @Param("numero") String numero, Limit limite);

    @Query("select count(c) from Conversa c where c.arquivadaEm is null and c.naoLidas > 0 and " + VISIVEL)
    long naoLidas(@Param("eu") UUID eu, @Param("travado") boolean travado, @Param("interessados") boolean interessados);

    /** O contato pessoal escondido é sempre sem cadastro: só o dono do número o vê e o traz de volta. */
    String ESCONDIDA_MINHA = "c.donoId = :eu and c.alunoId is null and c.inscricaoId is null "
            + "and exists (select 1 from ConversaEscondida h where h.conversaId = c.id)";

    @Query("select c from Conversa c where " + ESCONDIDA_MINHA
            + " and (c.ultimaMensagemEm < :antesDe or (c.ultimaMensagemEm = :antesDe and c.id < :antesDoId)) "
            + "order by c.ultimaMensagemEm desc, c.id desc")
    List<Conversa> escondidas(@Param("eu") UUID eu, @Param("antesDe") Instant antesDe, @Param("antesDoId") UUID antesDoId,
                              Limit limite);

    @Query("select c from Conversa c where c.id = :id and " + ESCONDIDA_MINHA)
    Optional<Conversa> escondida(@Param("id") UUID id, @Param("eu") UUID eu);

    /** Retenção: candidatas sem aluno ligado; quem chama ainda tira as de aluno pelo telefone. Reação só mexe na recebida. */
    @Query("select c from Conversa c where c.alunoId is null and c.ultimaMensagemEm < :limite "
            + "and (c.ultimaRecebidaEm is null or c.ultimaRecebidaEm < :limite)")
    List<Conversa> paradasSemAluno(@Param("limite") Instant limite);

    /** A conversa de um cadastro: a ligada a ele primeiro; senão, a sem cadastro com o telefone dele. */
    @Query("select c from Conversa c where " + VISIVEL + """
             and (c.alunoId = :aluno or c.inscricaoId = :inscricao
                  or (c.alunoId is null and c.inscricaoId is null and c.contatoTelefone in :telefones))
            order by case when c.alunoId is null and c.inscricaoId is null then 1 else 0 end, c.ultimaMensagemEm desc, c.id desc
            """)
    List<Conversa> doCadastro(@Param("eu") UUID eu, @Param("travado") boolean travado, @Param("interessados") boolean interessados,
                              @Param("aluno") UUID aluno, @Param("inscricao") UUID inscricao,
                              @Param("telefones") Collection<String> telefones, Limit limite);

    /**
     * D13: as conversas daquele número cujo dono está desativado passam a quem o reconectou, também as já ligadas, que voltam a ser
     * "sem cadastro" se o aluno ou a inscrição for apagado.
     */
    @Modifying
    @Query("update Conversa c set c.donoId = :novo, c.atualizadoEm = current_timestamp "
            + "where c.consultoriaId = :consultoria and c.phoneNumberId = :numero "
            + "and c.donoId in (select u.id from Usuario u where u.ativo = false)")
    int passarDeDonoDesativado(@Param("consultoria") UUID consultoria, @Param("numero") String phoneNumberId,
                               @Param("novo") UUID novoDono);

    Optional<Conversa> findByPhoneNumberIdAndContatoTelefone(String phoneNumberId, String contatoTelefone);

    Optional<Conversa> findByPhoneNumberIdAndContatoUsuarioMeta(String phoneNumberId, String contatoUsuarioMeta);

    List<Conversa> findByInscricaoId(UUID inscricaoId);

    /** Tudo o que é de um aluno: ligado a ele, à inscrição que o trouxe ou, sem aluno, pelo telefone dele. */
    @Query("select c from Conversa c where c.alunoId = :aluno or c.inscricaoId in :inscricoes "
            + "or (c.alunoId is null and c.contatoTelefone in :telefones) order by c.criadoEm, c.id")
    List<Conversa> doAluno(@Param("aluno") UUID aluno, @Param("inscricoes") Collection<UUID> inscricoes,
                           @Param("telefones") Collection<String> telefones);

    // ---- casar telefone com aluno e interessado (o final do número só reduz o que se compara em Java) ----

    @Query("select a.id, a.telefoneSemAcesso, u.telefone from Aluno a left join Usuario u on u.id = a.usuarioId "
            + "where a.anonimizadoEm is null and (a.telefoneSemAcesso like :fim or u.telefone like :fim)")
    List<Object[]> alunosComFinal(@Param("fim") String fim);

    @Query("select i.id, i.whatsapp, i.alunoId from Inscricao i where i.whatsappDigitos like :fim and i.situacao in :situacoes")
    List<Object[]> inscricoesComFinal(@Param("fim") String fim, @Param("situacoes") Collection<SituacaoInscricao> situacoes);

    @Query("select a.telefoneSemAcesso, u.telefone from Aluno a left join Usuario u on u.id = a.usuarioId where a.id = :aluno")
    List<Object[]> telefonesDoCadastro(@Param("aluno") UUID aluno);

    @Query("select i.id, i.whatsapp from Inscricao i where i.alunoId = :aluno")
    List<Object[]> inscricaoDoAluno(@Param("aluno") UUID aluno);

    /** {@code [whatsapp, alunoId]} da inscrição. */
    @Query("select i.whatsapp, i.alunoId from Inscricao i where i.id = :id")
    List<Object[]> contatoDaInscricao(@Param("id") UUID id);

    @Query("select a.id, a.nome from Aluno a where a.id in :ids")
    List<Object[]> nomesDosAlunos(@Param("ids") Collection<UUID> ids);

    @Query("select i.id, i.nome from Inscricao i where i.id in :ids")
    List<Object[]> nomesDosInteressados(@Param("ids") Collection<UUID> ids);

    @Query("select a.responsavelId from Aluno a where a.id = :id")
    List<UUID> responsavelDoAluno(@Param("id") UUID alunoId);
}
