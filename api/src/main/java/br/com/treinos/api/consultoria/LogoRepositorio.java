package br.com.treinos.api.consultoria;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Bytes da logo, fora da entidade {@link Consultoria} para não irem junto em todo login (até 512 KiB). SQL nativo
 * permitido no {@code ArquiteturaTest}: a tabela {@code consultoria} é global e toda instrução filtra pelo id.
 */
@Component
public class LogoRepositorio {

    /** Classe, não record: array em record compara por referência (Error Prone, ArrayRecordComponent). */
    public static final class Logo {
        private final byte[] bytes;
        private final String tipo;

        Logo(byte[] bytes, String tipo) {
            this.bytes = bytes;
            this.tipo = tipo;
        }

        public byte[] bytes() {
            return bytes.clone();
        }

        public String tipo() {
            return tipo;
        }
    }

    private final JdbcTemplate jdbc;

    public LogoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** {@code escura}: a segunda logo, para fundo escuro (V370). As duas dividem {@code logo_versao}, que só serve ao cache. */
    public void gravar(UUID consultoriaId, byte[] bytes, String tipo, boolean escura) {
        String coluna = coluna(escura);
        jdbc.update("update consultoria set " + coluna + " = ?, " + coluna + "_tipo = ?, logo_versao = logo_versao + 1 where id = ?",
                bytes, tipo, consultoriaId);
    }

    public void remover(UUID consultoriaId, boolean escura) {
        String coluna = coluna(escura);
        jdbc.update("update consultoria set " + coluna + " = null, " + coluna + "_tipo = null, logo_versao = logo_versao + 1 "
                + "where id = ? and " + coluna + " is not null", consultoriaId);
    }

    public Optional<Logo> ler(UUID consultoriaId) {
        return ler(consultoriaId, false);
    }

    public Optional<Logo> lerEscura(UUID consultoriaId) {
        return ler(consultoriaId, true);
    }

    private Optional<Logo> ler(UUID consultoriaId, boolean escura) {
        String coluna = coluna(escura);
        List<Logo> logos = jdbc.query("select " + coluna + ", " + coluna + "_tipo from consultoria where id = ? and " + coluna
                        + " is not null", (rs, n) -> new Logo(rs.getBytes(1), rs.getString(2)), consultoriaId);
        return logos.stream().findFirst();
    }

    private static String coluna(boolean escura) {
        return escura ? "logo_escura" : "logo";
    }
}
