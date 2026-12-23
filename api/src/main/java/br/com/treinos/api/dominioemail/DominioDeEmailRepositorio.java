package br.com.treinos.api.dominioemail;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/** SQL nativo: a consultoria vai sempre explícita (o {@code @TenantId} não vale aqui). */
@Repository
class DominioDeEmailRepositorio {

    private final JdbcTemplate jdbc;

    DominioDeEmailRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code endereco@dominio} só quando o domínio DESTA consultoria está verificado. */
    Optional<String> enderecoVerificado(UUID consultoriaId) {
        return jdbc.queryForList("select endereco || '@' || dominio from consultoria_dominio_email "
                + "where consultoria_id = ? and situacao = 'VERIFICADO'", String.class, consultoriaId).stream().findFirst();
    }

    /**
     * Outra consultoria tem este domínio, ou já provou ser dona (verificado) de um acima ou abaixo dele. É a única leitura que
     * olha além da consultoria de quem pede, e só devolve sim ou não. Os domínios são validados ({@link NomeDeDominio}): não
     * têm os curingas do {@code like}.
     */
    boolean deOutraConsultoria(UUID consultoriaId, String dominio) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from consultoria_dominio_email "
                + "where consultoria_id <> ? and (dominio = ? or (situacao = 'VERIFICADO' "
                + "and (? like '%.' || dominio or dominio like '%.' || ?))))", Boolean.class,
                consultoriaId, dominio, dominio, dominio));
    }
}
