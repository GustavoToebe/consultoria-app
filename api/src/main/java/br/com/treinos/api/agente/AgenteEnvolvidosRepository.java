package br.com.treinos.api.agente;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** De quais alunos cada conversa fala e quem deles aceitou o aviso, para o {@link AcessoDaConversa}. Do tenant atual. */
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

    /** Destes usuários, os que aceitaram a versão do aviso. */
    @Query("select a.usuarioId from AceiteTermo a where a.usuarioId in :usuarioIds and a.versao = :versao")
    Set<UUID> quemAceitou(Collection<UUID> usuarioIds, String versao);
}
