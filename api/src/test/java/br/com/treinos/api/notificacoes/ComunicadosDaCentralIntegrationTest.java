package br.com.treinos.api.notificacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.integracao.CentralClient;
import br.com.treinos.api.integracao.IntegracaoProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * A busca dos comunicados da Central (contrato v1, 6.10): upsert pelo id, o que some do retrato fica encerrado, falha de rede, 5xx ou
 * resposta fora do contrato mantém o que está guardado, e o item que foge do contrato (HTML, link fora de https) nunca entra. A Central é
 * de mentira (o {@link CentralClient} só existe com a integração ligada); o job é montado à mão com o repositório e o banco de verdade.
 */
class ComunicadosDaCentralIntegrationTest extends AbstractIntegrationTest {

    private static final String CAMINHO = "/integracao/v1/produtos/TREINOS/comunicados";

    @Autowired private JdbcTemplate jdbc;
    @Autowired private ComunicadoRepositorio repositorio;
    @Autowired private JsonMapper json;
    @Autowired private PlatformTransactionManager transacoes;

    private final List<UUID> criados = new ArrayList<>();

    @AfterEach
    void limpar() {
        criados.forEach(id -> jdbc.update("delete from comunicado where id = ?", id));
    }

    private UUID novoId() {
        UUID id = UUID.randomUUID();
        criados.add(id);
        return id;
    }

    private static String item(UUID id, String corpo, String destino) {
        return "{\"id\":\"" + id + "\",\"titulo\":\"Título\",\"resumo\":\"Resumo\",\"corpo\":\"" + corpo + "\",\"publico\":\"TODOS\","
                + "\"urgente\":false,\"publicarEm\":\"2026-12-22T12:00:00Z\",\"expiraEm\":null,\"destino\":"
                + (destino == null ? "null" : "\"" + destino + "\"") + "}";
    }

    private static CentralClient.Resposta ok(String... itens) {
        return new CentralClient.Resposta(200, ("{\"comunicados\":[" + String.join(",", itens) + "]}").getBytes(StandardCharsets.UTF_8));
    }

    private ComunicadosDaCentral job(CentralClient.Resposta resposta) throws Exception {
        CentralClient central = mock(CentralClient.class);
        when(central.get(anyString())).thenReturn(resposta);
        return job(central);
    }

    private ComunicadosDaCentral job(CentralClient central) {
        var props = new IntegracaoProperties(true, "", "", "", "http://central.invalida", null, null, false);
        return new ComunicadosDaCentral(central, props, repositorio, json, transacoes);
    }

    private int vivos(UUID id) {
        return jdbc.queryForObject("select count(*) from comunicado where id = ? and encerrado_em is null", Integer.class, id);
    }

    @Test
    void gravaOQueChegaEEncerraOQueSumiuDoRetrato() throws Exception {
        UUID a = novoId();
        UUID b = novoId();
        assertThat(job(ok(item(a, "Texto **A**", "/treinador/novidades"), item(b, "Texto B", null))).buscar()).isEqualTo(2);
        assertThat(vivos(a)).isEqualTo(1);
        assertThat(vivos(b)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select destino from comunicado where id = ?", String.class, a)).isEqualTo("/treinador/novidades");

        // O B some do retrato (arquivado ou expirado na Central): fica encerrado, não apagado; o A segue e é atualizado pelo mesmo id.
        job(ok(item(a, "Texto **A2**", "/treinador/novidades"))).buscar();
        assertThat(vivos(a)).isEqualTo(1);
        assertThat(vivos(b)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from comunicado where id = ?", Integer.class, b)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select corpo from comunicado where id = ?", String.class, a)).isEqualTo("Texto **A2**");

        // Reaparece: volta a ficar vivo (a leitura do usuário, por id, continua válida).
        job(ok(item(a, "Texto **A2**", null), item(b, "Texto B", null))).buscar();
        assertThat(vivos(b)).isEqualTo(1);
    }

    @Test
    void falhaDeRedeCincoXXEPlanoForaDoContratoMantemOQueEstaGuardado() throws Exception {
        UUID a = novoId();
        job(ok(item(a, "Texto", null))).buscar();

        CentralClient fora = mock(CentralClient.class);
        when(fora.get(anyString())).thenThrow(new IOException("rede"));
        assertThat(job(fora).buscar()).isEqualTo(-1);
        assertThat(job(new CentralClient.Resposta(503, new byte[0])).buscar()).isEqualTo(-1);
        assertThat(job(new CentralClient.Resposta(403, new byte[0])).buscar()).isEqualTo(-1);
        assertThat(job(new CentralClient.Resposta(200, "{\"outra\":[]}".getBytes(StandardCharsets.UTF_8))).buscar()).isEqualTo(-1);
        assertThat(job(new CentralClient.Resposta(200, "nao e json".getBytes(StandardCharsets.UTF_8))).buscar()).isEqualTo(-1);
        assertThat(vivos(a)).isEqualTo(1);
        Mockito.verify(fora).get(CAMINHO);
    }

    @Test
    void itemForaDoContratoNuncaEntraEORetratoVazioEncerraTudo() throws Exception {
        UUID bom = novoId();
        UUID html = novoId();
        UUID http = novoId();
        UUID destinoRuim = novoId();
        job(ok(item(bom, "Texto", null), item(html, "<script>x</script>", null), item(http, "[x](http://sem-tls.app)", null),
                item(destinoRuim, "Texto", "https://evil.app/x"))).buscar();
        assertThat(vivos(bom)).isEqualTo(1);
        assertThat(vivos(html) + vivos(http) + vivos(destinoRuim)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from comunicado where id in (?, ?, ?)", Integer.class, html, http, destinoRuim)).isZero();

        // Lista vazia é um retrato válido: o que estava vivo foi encerrado na Central.
        assertThat(job(ok()).buscar()).isZero();
        assertThat(vivos(bom)).isZero();
    }
}
