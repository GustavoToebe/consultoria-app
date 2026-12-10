package br.com.treinos.api.equipe;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import java.util.Optional;
import java.util.UUID;
/**
 * Exceção mínima pública: encontra somente a consultoria pelo hash (e se o convite é do sistema, o do administrador de
 * uma consultoria criada pela Central); o aceite abre transação dentro dela.
 */
@Component
public class ConviteEquipeBusca {
    private final JdbcTemplate jdbc;
    public ConviteEquipeBusca(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    /**
     * {@code doSistema}: {@code criado_por} nulo, o convite que a Central emite no provisionamento. {@code email}: o convidado, só para o
     * balde do teto diário de erros do código do aceite (convidar de novo troca o convite, não o e-mail). {@code toString} sem dados.
     */
    public record Convite(UUID consultoriaId,boolean doSistema,String email) {
        @Override public String toString() { return "Convite[***]"; }
    }
    public Optional<Convite> convite(String hash) {
        return jdbc.query("select consultoria_id, criado_por is null, email from usuario_convite where codigo_hash=? and usado_em is null and expira_em>now()",
                (rs,n) -> new Convite(rs.getObject(1,UUID.class),rs.getBoolean(2),rs.getString(3)),hash).stream().findFirst();
    }
}
