package br.com.treinos.api.versao;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * {@code versao_do_app} (V369): a última versão por usuário e tipo. SQL nativo permitido no {@code ArquiteturaTest}: o registro é um
 * "on conflict do update" fora de transação e o job do aviso lê todas as consultorias; consultoria e usuário vão explícitos.
 */
@Component
public class VersaoDoAppRepositorio {

    public record VersaoExportada(String tipo, String versao, Instant vistoEm) { }

    public record Destino(UUID consultoriaId, UUID usuarioId) { }

    private record Chave(UUID usuarioId, ClienteDoApp cliente) { }

    static final Duration INTERVALO = Duration.ofHours(12);
    // shortcut: ao encher, esquece tudo e regrava uma vez por usuário; trocar por LRU se passar disso por dia numa instância.
    private static final int MAXIMO = 20_000;

    private final Map<Chave, Instant> gravadas = new ConcurrentHashMap<>();
    private final JdbcTemplate jdbc;

    VersaoDoAppRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Uma gravação por usuário, app e versão a cada {@link #INTERVALO} por instância. Falha não derruba a chamada do usuário. */
    void registrar(UUID consultoriaId, UUID usuarioId, ClienteDoApp cliente) {
        Chave chave = new Chave(usuarioId, cliente);
        Instant agora = Instant.now();
        Instant ultima = gravadas.get(chave);
        if (ultima != null && ultima.isAfter(agora.minus(INTERVALO))) {
            return;
        }
        if (gravadas.size() >= MAXIMO) {
            gravadas.clear();
        }
        gravadas.put(chave, agora); // antes de gravar: banco com problema não recebe uma tentativa por chamada
        try {
            jdbc.update("insert into versao_do_app (consultoria_id, usuario_id, tipo, versao, runtime) values (?, ?, ?, ?, ?) "
                    + "on conflict (consultoria_id, usuario_id, tipo) do update set versao = excluded.versao, "
                    + "runtime = excluded.runtime, visto_em = now()",
                    consultoriaId, usuarioId, cliente.tipo().name(), cliente.versao(), cliente.runtime());
        } catch (DataAccessException e) {
            org.slf4j.LoggerFactory.getLogger(VersaoDoAppRepositorio.class)
                    .warn("Versão do app não registrada ({}).", e.getClass().getSimpleName());
        }
    }

    /** O app usado por último. O registro é a cada {@link #INTERVALO}, então entre dois apps a ordem tem essa folga. */
    public Optional<ClienteDoApp> ultimoDoUsuario(UUID consultoriaId, UUID usuarioId) {
        return jdbc.query("select tipo, versao, runtime from versao_do_app where consultoria_id = ? and usuario_id = ? "
                + "order by visto_em desc limit 1",
                (rs, i) -> new ClienteDoApp(ClienteDoApp.Tipo.valueOf(rs.getString(1)), rs.getString(2), rs.getString(3)),
                consultoriaId, usuarioId).stream().findFirst();
    }

    String email(UUID consultoriaId, UUID usuarioId) {
        return jdbc.queryForList("select email from usuario where consultoria_id = ? and id = ?", String.class, consultoriaId, usuarioId)
                .stream().findFirst().orElse(null);
    }

    public void apagarDoUsuario(UUID consultoriaId, UUID usuarioId) {
        jdbc.update("delete from versao_do_app where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
    }

    /** Exportação do aluno (LGPD). */
    public List<VersaoExportada> exportarDoAluno(UUID consultoriaId, UUID alunoId) {
        return jdbc.query("select v.tipo, v.versao, v.visto_em from versao_do_app v join aluno a on a.consultoria_id = v.consultoria_id "
                + "and a.usuario_id = v.usuario_id where a.consultoria_id = ? and a.id = ? order by v.tipo",
                (rs, i) -> new VersaoExportada(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant()), consultoriaId, alunoId);
    }

    /** Quem falta avisar: conta ativa, Android antigo dentro do alcance, com push de Android registrado. */
    public List<Destino> aAvisar(BloqueioDoAndroid bloqueio, int maximo) {
        var regra = bloqueio.regra();
        return jdbc.query("select v.consultoria_id, v.usuario_id from versao_do_app v "
                + "join usuario u on u.consultoria_id = v.consultoria_id and u.id = v.usuario_id "
                + "where v.tipo = 'ANDROID' and v.avisado_em is null and (v.versao is null or v.versao < ?) and u.ativo "
                + "and (? = '" + BloqueioDoAndroid.TODOS + "' or lower(u.email) = ?) "
                + "and exists (select 1 from push_token t where t.consultoria_id = v.consultoria_id and t.usuario_id = v.usuario_id "
                + "and t.plataforma = 'ANDROID') order by v.visto_em limit ?",
                (rs, i) -> new Destino(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)),
                regra.minima(), regra.para(), regra.para(), maximo);
    }

    /** Marca antes de enviar; falso = outra instância já marcou. */
    public boolean reservarAviso(Destino d) {
        return jdbc.update("update versao_do_app set avisado_em = now() where consultoria_id = ? and usuario_id = ? and tipo = 'ANDROID' "
                + "and avisado_em is null", d.consultoriaId(), d.usuarioId()) == 1;
    }

    public void liberarAviso(Destino d) {
        jdbc.update("update versao_do_app set avisado_em = null where consultoria_id = ? and usuario_id = ? and tipo = 'ANDROID'",
                d.consultoriaId(), d.usuarioId());
    }
}
