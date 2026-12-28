package br.com.treinos.api.agenda;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.inscricoes.CodigoDeInscricao;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * As duas leituras da reserva online fora de uma consultoria: a rota é pública, então primeiro se descobre de quem é o link
 * (só não revogado) ou a credencial (pelo hash). Devolve só o id da consultoria; o resto roda dentro dela, com
 * {@code @TenantId}. Consultoria suspensa responde como inexistente. SQL nativo permitido no {@code ArquiteturaTest} por isso.
 */
@Component
class ReservaBusca {

    private final JdbcTemplate jdbc;

    ReservaBusca(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<UUID> consultoriaDoLink(String codigo) {
        if (!CodigoDeInscricao.valido(codigo)) {
            return Optional.empty();
        }
        return primeira("select l.consultoria_id from reserva_link l where l.codigo = ? and l.revogado_em is null and not "
                + ContaLocalRepositorio.suspensaSql("l.consultoria_id"), codigo);
    }

    Optional<UUID> consultoriaDaCredencial(String credencial) {
        return primeira("select r.consultoria_id from reserva r where r.token_hash = ? and not "
                + ContaLocalRepositorio.suspensaSql("r.consultoria_id"), OpaqueTokenGenerator.hash(credencial));
    }

    private Optional<UUID> primeira(String sql, String valor) {
        return jdbc.query(sql, (rs, n) -> rs.getObject(1, UUID.class), valor).stream().findFirst();
    }
}
