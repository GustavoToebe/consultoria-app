package br.com.treinos.api.notificacoes;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** A revalidação do comunicado da Central: corpo sem HTML e só https, destino só rota interna, horários e tamanhos do contrato 6.10. */
class ComunicadoDaCentralTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String ID = "0f8e2c1a-1111-4a2b-9c3d-000000000001";

    private static JsonNode item(String corpo, String destino, String expiraEm) throws Exception {
        String d = destino == null ? "null" : "\"" + destino + "\"";
        String e = expiraEm == null ? "null" : "\"" + expiraEm + "\"";
        return JSON.readTree("{\"id\":\"" + ID + "\",\"titulo\":\"Manutenção\",\"resumo\":\"Fora do ar das 2h às 3h.\",\"corpo\":"
                + JSON.writeValueAsString(corpo) + ",\"publico\":\"TREINADOR\",\"urgente\":true,\"publicarEm\":\"2026-12-22T12:00:00Z\","
                + "\"expiraEm\":" + e + ",\"destino\":" + d + "}");
    }

    @Test
    void itemDoContratoPassa() throws Exception {
        var c = ComunicadoDaCentral.de(item("Texto em **Markdown** com [link](https://overtraining.app/ajuda) e ![img](https://x.app/a.png).",
                "/treinador/novidades", "2026-12-27T12:00:00Z"));
        assertThat(c).isPresent();
        assertThat(c.get().id()).isEqualTo(UUID.fromString(ID));
        assertThat(c.get().urgente()).isTrue();
        assertThat(c.get().publicarEm()).isEqualTo(Instant.parse("2026-12-22T12:00:00Z"));
        assertThat(c.get().expiraEm()).isEqualTo(Instant.parse("2026-12-27T12:00:00Z"));
        assertThat(ComunicadoDaCentral.de(item("ok", null, null)).orElseThrow().destino()).isNull();
    }

    @Test
    void horarioAceitaInstanteComOffsetEDataPuraDeBrasilia() throws Exception {
        var com = JSON.readTree("{\"id\":\"" + ID + "\",\"titulo\":\"t\",\"resumo\":\"r\",\"corpo\":\"c\",\"publico\":\"TODOS\","
                + "\"urgente\":false,\"publicarEm\":\"2026-12-22T09:00:00-03:00\",\"expiraEm\":\"2026-12-27\",\"destino\":null}");
        var c = ComunicadoDaCentral.de(com).orElseThrow();
        assertThat(c.publicarEm()).isEqualTo(Instant.parse("2026-12-22T12:00:00Z"));
        // Data pura no fim: vale o dia 27 inteiro em Brasília (até 0h do 28, 03:00Z).
        assertThat(c.expiraEm()).isEqualTo(Instant.parse("2026-12-28T03:00:00Z"));
        assertThat(ComunicadoDaCentral.horario("2026-12-22", false)).isEqualTo(Instant.parse("2026-12-22T03:00:00Z"));
        assertThat(ComunicadoDaCentral.de(JSON.readTree(com.toString().replace("\"2026-12-27\"", "\"amanhã\""))) ).isEmpty();
    }

    @Test
    void htmlELinkForaDeHttpsDescartamOItemInteiro() throws Exception {
        assertThat(ComunicadoDaCentral.de(item("<script>x</script>", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("texto <b>negrito</b>", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("<!-- comentário -->", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x](http://sem-tls.app)", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x](javascript:alert(1))", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("![x](//cdn.app/a.png)", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][1]\n\n[1]: http://sem-tls.app", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][1]\n\n[1]: https://com-tls.app", null, null))).isPresent();
        // Instrução de processamento (XML/PHP) também é recusada.
        assertThat(ComunicadoDaCentral.de(item("<?xml version=\"1.0\"?>", null, null))).isEmpty();
        // Definição de referência dentro de citação, lista ou com recuo: o mesmo alvo https obrigatório.
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n> [r]: javascript:x", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n- [r]: http://x", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n* [r]: //x", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n> > - [r]: data:text/html,x", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n   [r]: ftp://x", null, null))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("[x][r]\n\n> [r]: https://com-tls.app", null, null))).isPresent();
        assertThat(ComunicadoDaCentral.de(item("- [r]: https://com-tls.app", null, null))).isPresent();
        // Menor que sem letra depois não é tag.
        assertThat(ComunicadoDaCentral.de(item("1 < 2 e 3 > 2", null, null))).isPresent();
    }

    @Test
    void destinoSoRotaInterna() throws Exception {
        for (String ruim : new String[] {"https://evil.app/x", "//evil.app", "treinador/novidades", "/a/../b", "/a b", "/x?y=<z>",
                "javascript:alert(1)", "/a//b"}) {
            assertThat(ComunicadoDaCentral.de(item("ok", ruim, null))).as(ruim).isEmpty();
        }
        for (String bom : new String[] {"/", "/treinador/novidades", "/treinador/financeiro?aba=cobrancas&situacao=VENCIDA", "/aluno/treino"}) {
            assertThat(ComunicadoDaCentral.de(item("ok", bom, null))).as(bom).isPresent();
        }
    }

    @Test
    void camposForaDoContratoDescartam() throws Exception {
        assertThat(ComunicadoDaCentral.de(JSON.readTree("{}"))).isEmpty();
        assertThat(ComunicadoDaCentral.de(item("ok", null, "2026-12-22T11:00:00Z"))).as("expira antes de publicar").isEmpty();
        assertThat(ComunicadoDaCentral.de(item("   ", null, null))).as("corpo em branco").isEmpty();
        assertThat(ComunicadoDaCentral.de(item("x".repeat(8001), null, null))).as("corpo grande demais").isEmpty();
        assertThat(ComunicadoDaCentral.de(JSON.readTree("{\"id\":\"nao-e-uuid\",\"titulo\":\"t\",\"resumo\":\"r\",\"corpo\":\"c\","
                + "\"publico\":\"TREINADOR\",\"urgente\":false,\"publicarEm\":\"2026-12-22T12:00:00Z\"}"))).isEmpty();
        assertThat(ComunicadoDaCentral.de(JSON.readTree(item("ok", null, null).toString().replace("TREINADOR", "TODO_MUNDO")))).isEmpty();
        assertThat(ComunicadoDaCentral.de(JSON.readTree(item("ok", null, null).toString().replace("2026-12-22T12:00:00Z", "ontem")))).isEmpty();
        assertThat(ComunicadoDaCentral.de(JSON.readTree(item("ok", null, null).toString().replace("\"urgente\":true", "\"urgente\":\"sim\"")))).isEmpty();
    }
}
