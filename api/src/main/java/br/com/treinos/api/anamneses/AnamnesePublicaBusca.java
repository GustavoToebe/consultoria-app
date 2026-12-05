package br.com.treinos.api.anamneses;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

/**
 * Única leitura de {@code anamnese} fora de uma consultoria: o link público de uso único não traz a consultoria, então primeiro é
 * preciso descobri-la pelo hash do código (como {@code ConviteBusca}). Só acha anamnese pendente (o código morre ao enviar, dispensar e
 * anonimizar) e devolve apenas o id da consultoria; consulta, fotos e envio rodam dentro dela, com {@code @TenantId}. SQL nativo
 * permitido no {@code ArquiteturaTest} por isso.
 */
@Component
public class AnamnesePublicaBusca {

    private final JdbcTemplate jdbc;

    public AnamnesePublicaBusca(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UUID> consultoriaDoCodigo(String codigoHash) {
        return jdbc.query("select consultoria_id from anamnese where codigo_publico_hash = ? and situacao = 'PENDENTE'",
                (rs, n) -> rs.getObject(1, UUID.class), codigoHash).stream().findFirst();
    }
}
