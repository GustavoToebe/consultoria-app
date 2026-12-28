package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** De quais alunos cada conversa fala (para o {@link AcessoDaConversa} e a exportação) e quem aceitou o aviso. Do tenant atual. */
public interface AgenteEnvolvidosRepository extends Repository<AgenteMensagem, UUID> {

    /**
     * Por mensagem: {@code [conversaId, alunoId em foco (pode ser nulo), alunosCitados em JSON (pode ser nulo), papel,
     * permissoesExigidas em JSON (nulo = sem proveniência), sensibilidades em JSON (pode ser nulo), tamanho do texto, tipo da
     * conversa (pode ser nulo), aluno da conversa (pode ser nulo)]}.
     */
    @Query("select m.conversaId, m.alunoId, m.alunosCitados, m.papel, m.permissoesExigidas, m.sensibilidades, length(m.texto),"
            + " c.tipo, c.alunoContextoId from AgenteMensagem m join AgenteConversa c on c.id = m.conversaId"
            + " where m.conversaId in :conversaIds")
    List<Object[]> dasConversas(Collection<UUID> conversaIds);

    /**
     * Para a exportação do aluno: as conversas em que ele foi o foco, que uma ferramenta o citou (também pela inscrição de quando era
     * interessado) ou que mudaram um plano dele. {@code [criadoEm, nome de quem conversou]}.
     */
    @Query("select c.criadoEm, u.nome from AgenteConversa c, Usuario u where u.id = c.usuarioId and (c.alunoContextoId = :alunoId"
            + " or exists (select m.id from AgenteMensagem m where m.conversaId = c.id and (m.alunoId = :alunoId"
            + " or function('jsonb_exists', m.alunosCitados, :citado) = true"
            + " or exists (select i.id from Inscricao i where i.alunoId = :alunoId"
            + " and function('jsonb_exists', m.alunosCitados, cast(i.id as String)) = true)"
            + " or exists (select a.id from AgenteAlteracao a where a.mensagemId = m.id and a.alunoId = :alunoId))))"
            + " order by c.criadoEm")
    List<Object[]> conversasDoAluno(UUID alunoId, String citado);

    /** Para a exportação do aluno: {@code [criadoEm, nome de quem conversou, tipo, situacao, expiraEm]} das propostas sobre ele. */
    @Query("select p.criadoEm, u.nome, p.tipo, p.situacao, p.expiraEm from PropostaDePlano p, Usuario u where u.id = p.usuarioId"
            + " and p.alunoId = :alunoId order by p.criadoEm")
    List<Object[]> propostasDoAluno(UUID alunoId);

    /** Destes usuários, os que aceitaram a versão do aviso. */
    @Query("select a.usuarioId from AceiteTermo a where a.usuarioId in :usuarioIds and a.versao = :versao")
    Set<UUID> quemAceitou(Collection<UUID> usuarioIds, String versao);
}
