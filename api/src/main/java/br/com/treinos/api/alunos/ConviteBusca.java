package br.com.treinos.api.alunos;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Única leitura de {@code aluno} fora de uma consultoria: o convite é público, então primeiro é preciso descobrir de
 * qual consultoria ele é (pelo hash do código). Vale para aluno sem conta e para o que tem conta ativa ainda sem senha (liberada pelo
 * e-mail; o convite define a senha). Devolve só o id da consultoria; o resto da leitura e o aceite rodam
 * dentro dela, com {@code @TenantId}. SQL nativo permitido no {@code ArquiteturaTest} por isso.
 */
@Component
public class ConviteBusca {

    private final JdbcTemplate jdbc;

    public ConviteBusca(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> consultoriaDoConvite(String conviteHash) {
        List<UUID> ids = jdbc.query("select consultoria_id from aluno where convite_hash = ? "
                        + "and convite_expira_em > now() and ativo and (usuario_id is null or exists (select 1 from usuario u "
                        + "where u.id = aluno.usuario_id and u.consultoria_id = aluno.consultoria_id and u.ativo and u.senha_hash is null))",
                (rs, n) -> rs.getObject(1, UUID.class), conviteHash);
        return ids.stream().findFirst();
    }
}
