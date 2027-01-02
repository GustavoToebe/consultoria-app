package br.com.treinos.api.posts;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * SQL nativo dos materiais da Central (V561), permitido no {@code ArquiteturaTest}. As duas tabelas são globais (o mesmo retrato
 * para todas as consultorias; o job grava sem {@code TenantContext}) e não têm dado de consultoria nem de aluno.
 */
@Component
class MaterialRepositorio {

    record Arquivo(UUID id, String formato, String tipoDeConteudo, int tamanho) { }

    /** {@code roteiro}: o JSON da base de vídeo (V629); nulo nos demais. */
    record Material(UUID id, String titulo, String tipo, String legenda, LocalDate ate, String roteiro) { }

    /** Copiado por inteiro, não encerrado e dentro do período ({@code ?} = hoje, duas vezes). */
    private static final String VISIVEL = "m.copiado_em is not null and m.encerrado_em is null "
            + "and (m.aparece_de is null or m.aparece_de <= ?) and (m.aparece_ate is null or m.aparece_ate >= ?)";

    private final JdbcTemplate jdbc;

    MaterialRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Registra o material ainda oculto, para todo objeto que for ao bucket já ter linha que o apague depois. */
    void reservar(MateriaisDaCentral.Item m) {
        jdbc.update("insert into material (id, titulo, tipo, legenda, aparece_de, aparece_ate, publicado_em, roteiro) "
                        + "values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing",
                m.id(), m.titulo(), m.tipo(), m.legenda(), data(m.apareceDe()), data(m.apareceAte()), Timestamp.from(m.publicadoEm()),
                m.roteiro());
        for (MateriaisDaCentral.ArquivoDoItem a : m.arquivos()) {
            jdbc.update("insert into material_arquivo (id, material_id, formato, tipo_de_conteudo, tamanho) values (?, ?, ?, ?, ?) "
                    + "on conflict do nothing", a.id(), m.id(), a.formato(), a.tipoDeConteudo(), a.tamanho());
        }
    }

    /** Falso = o material saiu (apagado ou encerrado) durante a cópia. */
    boolean marcarCopiado(UUID id) {
        return jdbc.update("update material set copiado_em = now() where id = ? and encerrado_em is null", id) > 0;
    }

    /** A linha existe e não foi encerrada. */
    boolean vivo(UUID id) {
        return !jdbc.queryForList("select 1 from material where id = ? and encerrado_em is null", id).isEmpty();
    }

    boolean copiado(UUID id) {
        return !jdbc.queryForList("select 1 from material where id = ? and copiado_em is not null and encerrado_em is null", id).isEmpty();
    }

    List<UUID> idsVivos() {
        return jdbc.queryForList("select id from material where encerrado_em is null", UUID.class);
    }

    void encerrar(UUID id) {
        jdbc.update("update material set encerrado_em = now() where id = ?", id);
    }

    List<UUID> idsEncerrados() {
        return jdbc.queryForList("select id from material where encerrado_em is not null", UUID.class);
    }

    /** Os arquivos saem junto (cascade). */
    void apagar(UUID id) {
        jdbc.update("delete from material where id = ?", id);
    }

    List<Material> visiveis(LocalDate hoje) {
        return jdbc.query("select m.id, m.titulo, m.tipo, m.legenda, m.aparece_ate, m.roteiro from material m where " + VISIVEL
                        + " order by m.publicado_em desc, m.id",
                (rs, n) -> new Material(rs.getObject("id", UUID.class), rs.getString("titulo"), rs.getString("tipo"),
                        rs.getString("legenda"), rs.getObject("aparece_ate", LocalDate.class), rs.getString("roteiro")),
                Date.valueOf(hoje), Date.valueOf(hoje));
    }

    /** O título do material visível; nulo = não existe para o treinador. */
    String tituloSeVisivel(UUID id, LocalDate hoje) {
        return jdbc.queryForList("select m.titulo from material m where m.id = ? and " + VISIVEL, String.class,
                id, Date.valueOf(hoje), Date.valueOf(hoje)).stream().findFirst().orElse(null);
    }

    List<Arquivo> arquivos(UUID materialId) {
        return jdbc.query("select id, formato, tipo_de_conteudo, tamanho from material_arquivo where material_id = ? order by formato",
                (rs, n) -> new Arquivo(rs.getObject("id", UUID.class), rs.getString("formato"), rs.getString("tipo_de_conteudo"),
                        rs.getInt("tamanho")),
                materialId);
    }

    private static Date data(LocalDate data) {
        return data == null ? null : Date.valueOf(data);
    }
}
