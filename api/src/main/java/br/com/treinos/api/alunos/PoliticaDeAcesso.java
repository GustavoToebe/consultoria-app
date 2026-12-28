package br.com.treinos.api.alunos;

import br.com.treinos.api.web.Fuso;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O prazo de acesso do aluno ({@code aluno.acesso_ate}: teste ou liberação por fora), a única regra dele. O último dia é
 * inclusivo, no dia de Brasília, e vale a última decisão: um plano contratado DEPOIS de o prazo ser definido o substitui
 * (a conversão), mesmo que o contrato seja encerrado mais tarde. Prazo nunca gera cobrança.
 *
 * <p>Ordem de quem manda no acesso: desativado pela equipe ({@code MANUAL}, o login nem abre), pausado por atraso
 * ({@code ATRASO}) e, por último, este prazo. Os dois últimos deixam entrar só na lista fechada do
 * {@code AcessoPausadoInterceptor}.
 *
 * <p>SQL nativo, sempre com a consultoria explícita ({@code @TenantId} não protege). Lê {@code contratacao_aluno} só para
 * saber se existe contrato posterior: nunca valor nem situação de pagamento.
 */
@Component
public class PoliticaDeAcesso {

    public enum Origem { TESTE, LIBERACAO }

    /** O prazo que vale: passado ({@code ate < hoje}) = acesso encerrado. */
    public record Prazo(LocalDate ate, Origem origem) {
        public boolean encerrado(LocalDate hoje) {
            return ate.isBefore(hoje);
        }
    }

    /** O prazo de {@code a} (apelido de {@code aluno}) ainda vale: não há contrato criado depois dele. */
    public static final String PRAZO_VALE = "a.acesso_ate is not null and not exists (select 1 from contratacao_aluno c "
            + "where c.consultoria_id = a.consultoria_id and c.aluno_id = a.id and c.criado_em > a.acesso_definido_em)";

    private final JdbcTemplate banco;

    public PoliticaDeAcesso(JdbcTemplate banco) {
        this.banco = banco;
    }

    public static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    public Optional<Prazo> prazo(UUID consultoriaId, UUID alunoId) {
        return banco.query("select a.acesso_ate, a.acesso_origem from aluno a where a.consultoria_id = ? and a.id = ? and "
                        + PRAZO_VALE,
                (rs, n) -> new Prazo(rs.getDate(1).toLocalDate(), Origem.valueOf(rs.getString(2))), consultoriaId, alunoId)
                .stream().findFirst();
    }

    public boolean encerrado(UUID consultoriaId, UUID alunoId) {
        return prazo(consultoriaId, alunoId).map(p -> p.encerrado(hoje())).orElse(false);
    }

    /** Os dias em que o prazo guardado deixou o aluno sem entrar; {@code ate} nulo = segue encerrado. */
    public record Encerramento(LocalDate de, LocalDate ate) {
    }

    /**
     * O encerramento do prazo guardado, mesmo que um contrato posterior já o tenha substituído (aí termina na véspera do contrato).
     * Prazo definido já no passado encerra no dia em que foi definido. Só há o último prazo: um anterior já trocado não aparece.
     */
    public Optional<Encerramento> encerramento(UUID consultoriaId, UUID alunoId) {
        return banco.query("select a.acesso_ate, a.acesso_definido_em, (select min(c.criado_em) from contratacao_aluno c "
                        + "where c.consultoria_id = a.consultoria_id and c.aluno_id = a.id and c.criado_em > a.acesso_definido_em) "
                        + "from aluno a where a.consultoria_id = ? and a.id = ? and a.acesso_ate is not null",
                (rs, n) -> encerramento(rs.getDate(1).toLocalDate(), dia(rs.getTimestamp(2)), dia(rs.getTimestamp(3)), hoje()),
                consultoriaId, alunoId).stream().filter(java.util.Objects::nonNull).findFirst();
    }

    static Encerramento encerramento(LocalDate ultimoDia, LocalDate definidoEm, LocalDate contratoEm, LocalDate hoje) {
        LocalDate de = definidoEm != null && definidoEm.isAfter(ultimoDia) ? definidoEm : ultimoDia.plusDays(1);
        LocalDate ate = contratoEm == null ? null : contratoEm.minusDays(1);
        return de.isAfter(hoje) || (ate != null && ate.isBefore(de)) ? null : new Encerramento(de, ate);
    }

    private static LocalDate dia(java.sql.Timestamp quando) {
        return quando == null ? null : LocalDate.ofInstant(quando.toInstant(), Fuso.BRASILIA);
    }

    /** Os alunos da consultoria com o prazo vencido: quem manda push, e-mail ou pedido ao aluno os deixa de fora. */
    public Set<UUID> encerrados(UUID consultoriaId) {
        return new HashSet<>(banco.queryForList("select a.id from aluno a where a.consultoria_id = ? and a.acesso_ate < ? and "
                + PRAZO_VALE, UUID.class, consultoriaId, Date.valueOf(hoje())));
    }

    /** Tira da lista (alunos de uma consultoria só) quem está com o prazo encerrado: sem aviso automático para quem não entra. */
    public List<Aluno> comAcesso(List<Aluno> alunos) {
        if (alunos.isEmpty()) {
            return alunos;
        }
        Set<UUID> fora = encerrados(alunos.getFirst().getConsultoriaId());
        return alunos.stream().filter(a -> !fora.contains(a.getId())).toList();
    }

    /** Grava o prazo (nulo tira). Quem chama já travou o aluno e conferiu que ele é da consultoria. */
    public void definir(UUID consultoriaId, UUID alunoId, LocalDate ate, Origem origem) {
        banco.update("update aluno set acesso_ate = ?, acesso_origem = ?, acesso_definido_em = case when ?::date is null "
                        + "then null else now() end where consultoria_id = ? and id = ?",
                ate == null ? null : Date.valueOf(ate), ate == null ? null : origem.name(),
                ate == null ? null : Date.valueOf(ate), consultoriaId, alunoId);
    }
}
