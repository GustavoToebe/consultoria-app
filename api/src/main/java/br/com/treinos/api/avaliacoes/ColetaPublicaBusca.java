package br.com.treinos.api.avaliacoes;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * Única leitura de {@code avaliacao_coleta} fora de uma consultoria: o convite externo só traz o código, então primeiro se
 * descobre a consultoria pelo hash. Só convite vivo (coleta pedida e não vencido); devolve apenas o id da consultoria e o resto
 * roda dentro dela, com {@code @TenantId}. SQL nativo permitido no {@code ArquiteturaTest} por isso.
 */
@Component
public class ColetaPublicaBusca {

    private final JdbcTemplate jdbc;

    public ColetaPublicaBusca(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> consultoriaDoCodigo(String codigoHash) {
        return jdbc.query("select consultoria_id from avaliacao_coleta where codigo_hash = ? and situacao = 'PEDIDA' "
                        + "and codigo_expira_em > now()",
                (rs, n) -> rs.getObject(1, UUID.class), codigoHash).stream().findFirst();
    }
}
