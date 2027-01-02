package br.com.treinos.api.profissionais;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Os nomes escolhidos ({@code /t/nome}, V625). SQL nativo porque a disputa entre consultorias só o índice único resolve, e o
 * {@code @TenantId} esconderia o nome de outra; toda leitura e escrita filtra {@code consultoria_id}.
 */
@Component
class EnderecoDoPerfilRepositorio {

    private static final String DO_DONO = " from endereco_do_perfil where consultoria_id = ? and usuario_id = ?";

    private final JdbcTemplate jdbc;

    EnderecoDoPerfilRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** O nome em uso: o escolhido por último; nulo se nunca escolheu. */
    String atual(UUID consultoriaId, UUID usuarioId) {
        return jdbc.queryForList("select nome" + DO_DONO + " order by escolhido_em desc limit 1", String.class, consultoriaId, usuarioId)
                .stream().findFirst().orElse(null);
    }

    /** O nome em uso de cada membro da consultoria. */
    Map<UUID, String> atuais(UUID consultoriaId) {
        Map<UUID, String> nomes = new HashMap<>();
        jdbc.query("select distinct on (usuario_id) usuario_id, nome from endereco_do_perfil where consultoria_id = ? "
                        + "order by usuario_id, escolhido_em desc",
                rs -> {
                    nomes.put(rs.getObject(1, UUID.class), rs.getString(2));
                }, consultoriaId);
        return nomes;
    }

    /** As chaves que já são desta pessoa (o atual e os antigos). */
    List<String> chaves(UUID consultoriaId, UUID usuarioId) {
        return jdbc.queryForList("select chave" + DO_DONO, String.class, consultoriaId, usuarioId);
    }

    /** Grava ou retoma o nome. Falso se ele é de outra pessoa; um comando só, sem corrida entre consultorias. */
    boolean escolher(String chave, String nome, UUID consultoriaId, UUID usuarioId) {
        return jdbc.update("insert into endereco_do_perfil as e (chave, nome, consultoria_id, usuario_id, escolhido_em) "
                + "values (?, ?, ?, ?, clock_timestamp()) on conflict (chave) do update set nome = excluded.nome, "
                + "escolhido_em = excluded.escolhido_em "
                + "where e.consultoria_id = excluded.consultoria_id and e.usuario_id = excluded.usuario_id",
                chave, nome, consultoriaId, usuarioId) == 1;
    }
}
