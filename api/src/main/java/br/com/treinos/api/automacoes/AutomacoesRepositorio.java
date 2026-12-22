package br.com.treinos.api.automacoes;

import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * SQL nativo das Automações (V230), permitido no {@code ArquiteturaTest}: as inserções idempotentes ({@code on conflict do nothing})
 * e a limpeza da anonimização. Toda escrita leva {@code consultoria_id} explícito.
 */
@Component
public class AutomacoesRepositorio {

    private final JdbcTemplate jdbc;

    AutomacoesRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** O id da entrega criada, ou nulo se esta ocorrência já existia (outra rodada ou outra instância chegou antes). */
    UUID inserir(UUID consultoriaId, UUID regraId, UUID alunoId, String ocorrencia, Situacao situacao, String texto) {
        UUID id = UUID.randomUUID();
        return jdbc.update("insert into automacao_entrega (id, consultoria_id, regra_id, aluno_id, ocorrencia, situacao, texto, enviada_em) "
                + "values (?, ?, ?, ?, ?, ?, ?, case when ? then now() end) on conflict (consultoria_id, regra_id, aluno_id, ocorrencia) do nothing",
                id, consultoriaId, regraId, alunoId, ocorrencia, situacao.name(), texto, situacao == Situacao.ENVIADA) == 1 ? id : null;
    }

    /** Boas-vindas não vale para quem já tinha entrado no app quando a regra foi ativada. */
    void marcarQuemJaEntrou(UUID consultoriaId, UUID regraId) {
        jdbc.update("insert into automacao_entrega (id, consultoria_id, regra_id, aluno_id, ocorrencia, situacao, texto) "
                + "select gen_random_uuid(), a.consultoria_id, ?, a.id, 'unica', 'IGNORADA', '' from aluno a "
                + "join usuario u on u.id = a.usuario_id and u.consultoria_id = a.consultoria_id "
                + "where a.consultoria_id = ? and u.ultimo_login_em is not null "
                + "on conflict (consultoria_id, regra_id, aluno_id, ocorrencia) do nothing", regraId, consultoriaId);
    }

    /** Grava a resposta; o reenvio do mesmo id (app repetindo o pedido) não duplica. Verdadeiro se entrou. */
    boolean responder(UUID consultoriaId, UUID id, UUID entregaId, boolean doAluno, UUID autorId, String texto) {
        return jdbc.update("insert into automacao_resposta (id, consultoria_id, entrega_id, do_aluno, autor_id, texto) "
                + "values (?, ?, ?, ?, ?, ?) on conflict (id) do nothing", id, consultoriaId, entregaId, doAluno, autorId, texto) == 1;
    }

    /** Anonimização: as mensagens (e as respostas, em cascata) saem e o aluno deixa o público das regras. */
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from automacao_entrega where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("update automacao_regra set alunos = array_remove(alunos, ?) where consultoria_id = ?", alunoId, consultoriaId);
    }
}
