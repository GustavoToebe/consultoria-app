package br.com.treinos.api.inscricoes;

import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Trava "só os próprios alunos": a data e o texto do retorno de um colega não saem na lista, no detalhe nem no histórico.
 * A lista e as contagens continuam as mesmas. Dados fictícios.
 */
class RetornoDeColegaComATravaIntegrationTest extends CrmDoDiaTesteBase {

    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final LocalDate HOJE = LocalDate.now(Fuso.BRASILIA);

    private JsonNode marcar(String id, String descricao, int dias, JsonNode responsavel, JsonNode quem) throws Exception {
        return api.post("/inscricoes/" + id + "/retornos", quem, mapa("descricao", descricao,
                "data", HOJE.plusDays(dias).toString(),
                "responsavelId", responsavel == null ? null : usuarioId(responsavel)), 200);
    }

    private JsonNode lista(JsonNode quem, String consulta) throws Exception {
        return api.get("/inscricoes" + consulta, quem, 200);
    }

    private static JsonNode item(JsonNode lista, String id) {
        for (JsonNode i : lista.path("itens")) if (id.equals(i.path("id").asString())) return i;
        throw new AssertionError("inscrição fora da lista");
    }

    private static List<String> descricoes(JsonNode detalhe) {
        return textos(detalhe.path("retornos"), "descricao");
    }

    @Test
    void retornoDoColegaSomeParaQuemTemATravaSemMudarAListaNemAsContagens() throws Exception {
        JsonNode travado = membroComPerfil(true, "INSCRICAO_LER", "INSCRICAO_ALTERAR");
        JsonNode livre = membroComPerfil(false, "INSCRICAO_LER");
        String soDoColega = inscrever("Só do colega fictícia");
        String misto = inscrever("Misto fictícia");
        String semDono = inscrever("Sem dono fictícia");
        andamento(semDono, "NAO_CONTROLADO", travado);

        JsonNode concluido = marcar(soDoColega, "Segredo concluído", 41, admin, admin).path("retornos").get(0);
        api.post("/inscricoes/retornos/" + concluido.path("id").asString() + "/concluir", admin,
                mapa("versao", concluido.path("versao").asLong()), 200);
        marcar(soDoColega, "Segredo do colega", 40, admin, admin);
        marcar(misto, "Antes do colega", 10, admin, admin);
        marcar(misto, "Meu retorno", 50, travado, travado);
        marcar(semDono, "Retorno sem responsável", 20, travado, admin);
        semResponsavel(semDono); // antigo: vale o responsável da inscrição

        // Lista: o colega some; o próprio aparece mesmo com um do colega antes; sem responsável, vale o da inscrição.
        JsonNode doTravado = lista(travado, "");
        assertThat(item(doTravado, soDoColega).path("proximoRetorno").isNull()).isTrue();
        assertThat(item(doTravado, soDoColega).path("temRetornoEmDia").asBoolean()).isTrue();
        assertThat(item(doTravado, misto).path("proximoRetorno").path("descricao").asString()).isEqualTo("Meu retorno");
        assertThat(item(doTravado, semDono).path("proximoRetorno").path("descricao").asString())
                .isEqualTo("Retorno sem responsável");
        JsonNode doLivre = lista(livre, "");
        assertThat(item(doLivre, soDoColega).path("proximoRetorno").path("descricao").asString()).isEqualTo("Segredo do colega");
        assertThat(item(doLivre, misto).path("proximoRetorno").path("descricao").asString()).isEqualTo("Antes do colega");

        // Detalhe e histórico: nem pendente, nem concluído, nem no evento.
        JsonNode detalheTravado = api.get("/inscricoes/" + soDoColega, travado, 200);
        assertThat(detalheTravado.path("retornos")).isEmpty();
        assertThat(textos(detalheTravado.path("eventos"), "tipo")).contains("RETORNO_MARCADO", "RETORNO_CONCLUIDO");
        String tudo = doTravado.toString() + detalheTravado + api.get("/inscricoes/" + misto, travado, 200)
                + lista(travado, "?situacao=TODAS&ordem=RETORNO");
        assertThat(tudo).doesNotContain("Segredo", "Antes do colega");
        for (int dias : new int[] {40, 41, 10}) {
            assertThat(tudo).doesNotContain(HOJE.plusDays(dias).toString(), HOJE.plusDays(dias).format(DIA));
        }
        assertThat(descricoes(api.get("/inscricoes/" + misto, travado, 200))).containsExactly("Meu retorno");
        // O evento do próprio retorno segue com o texto.
        assertThat(api.get("/inscricoes/" + misto, travado, 200).path("eventos").toString()).contains("Meu retorno");
        JsonNode detalheLivre = api.get("/inscricoes/" + soDoColega, livre, 200);
        assertThat(descricoes(detalheLivre)).containsExactly("Segredo do colega", "Segredo concluído");
        assertThat(detalheLivre.path("eventos").toString()).contains("Segredo do colega", "Segredo concluído");

        // A lista e as contagens por situação são as mesmas.
        assertThat(textos(doTravado.path("itens"), "id")).isEqualTo(textos(doLivre.path("itens"), "id"));
        assertThat(doTravado.path("total").asLong()).isEqualTo(doLivre.path("total").asLong()).isEqualTo(3);
        assertThat(api.get("/inscricoes/contagens", travado, 200).path("porSituacao"))
                .isEqualTo(api.get("/inscricoes/contagens", livre, 200).path("porSituacao"));

        // Ordem por retorno: o do colega não posiciona a inscrição de quem tem a trava.
        assertThat(textos(lista(travado, "?ordem=RETORNO").path("itens"), "id")).containsExactly(semDono, misto, soDoColega);
        assertThat(textos(lista(livre, "?ordem=RETORNO").path("itens"), "id")).containsExactly(misto, semDono, soDoColega);
    }

    @Test
    void aAceitaEOAlunoDeColegaNaoAparecemPorNenhumCaminhoParaQuemTemATrava() throws Exception {
        JsonNode travado = membroComPerfil(true, "INSCRICAO_LER", "INSCRICAO_ALTERAR", "ALUNO_LER");
        String aberta = inscrever("Aberta fictícia");
        String doColega = inscrever("Aceita do colega fictícia");
        String alunoDoColega = api.post("/alunos", admin, mapa("nome", "Aluno do colega fictício",
                "email", br.com.treinos.api.ApiDeTeste.emailUnico("aluno"),
                "responsavelId", usuarioId(admin)), 200).path("id").asString();
        banco.update("update inscricao set situacao = 'ACEITA', aluno_id = ?::uuid where id = ?::uuid", alunoDoColega, doColega);
        banco.update("update inscricao set indicado_por_aluno_id = ?::uuid where id = ?::uuid", alunoDoColega, aberta);

        // Indicação: só "um aluno", sem o nome.
        assertThat(api.get("/inscricoes/" + aberta, travado, 200).toString()).doesNotContain("Aluno do colega");

        // Relacionar por id: a aceita do colega não existe para quem tem a trava.
        long versao = api.get("/inscricoes/" + aberta, travado, 200).path("versao").asLong();
        api.put("/inscricoes/" + aberta + "/relacao", travado, mapa("outraId", doColega, "versao", versao), 404);

        // Vínculo já feito por quem pode: o detalhe de quem tem a trava não mostra a outra.
        api.put("/inscricoes/" + aberta + "/relacao", admin, mapa("outraId", doColega, "versao", versao), 200);
        assertThat(api.get("/inscricoes/" + aberta, admin, 200).toString()).contains("Aceita do colega");
        assertThat(api.get("/inscricoes/" + aberta, travado, 200).toString()).doesNotContain("Aceita do colega");
    }

    private void semResponsavel(String inscricaoId) {
        banco.update("update inscricao_retorno set responsavel_id = null where inscricao_id = ?::uuid", inscricaoId);
    }

    /** O primeiro retorno pendente do detalhe de quem pede. */
    private JsonNode primeiro(String inscricaoId, JsonNode quem) throws Exception {
        return api.get("/inscricoes/" + inscricaoId, quem, 200).path("retornos").get(0);
    }

    private void escritaRecusada(JsonNode retorno, JsonNode quem) throws Exception {
        String rota = "/inscricoes/retornos/" + retorno.path("id").asString();
        long versao = retorno.path("versao").asLong();
        api.put(rota, quem, mapa("descricao", "Outro texto", "data", HOJE.toString(), "versao", versao), 404);
        // Versão velha também é 404: o 409 entregaria que o retorno existe.
        api.put(rota, quem, mapa("descricao", "Outro texto", "data", HOJE.toString(), "versao", versao + 7), 404);
        api.post(rota + "/concluir", quem, mapa("versao", versao), 404);
    }

    private List<String> pendentes(JsonNode quem) throws Exception {
        return textos(api.get("/inscricoes/retornos", quem, 200), "descricao");
    }

    @Test
    void cadaTravadoSoLeEAlteraOSeuEQuemNaoTemATravaAlteraTodos() throws Exception {
        JsonNode a = membroComPerfil(true, "INSCRICAO_LER", "INSCRICAO_ALTERAR");
        JsonNode b = membroComPerfil(true, "INSCRICAO_LER", "INSCRICAO_ALTERAR");
        JsonNode livre = membroComPerfil(false, "INSCRICAO_LER", "INSCRICAO_ALTERAR");
        String doB = inscrever("Do B fictícia");
        String legadoDoA = inscrever("Legado do A fictícia");
        String legadoDoB = inscrever("Legado marcado fictícia");
        String novo = inscrever("Novo fictícia");
        andamento(legadoDoA, "NAO_CONTROLADO", a);

        marcar(doB, "Retorno do B", 0, b, admin);
        marcar(legadoDoA, "Legado do A", -1, admin, admin);
        semResponsavel(legadoDoA);
        marcar(legadoDoB, "Legado do B", -2, null, b);
        semResponsavel(legadoDoB);
        // Sem escolher, o retorno novo nasce com quem marcou.
        JsonNode doA = marcar(novo, "Novo do A", 5, null, a).path("retornos").get(0);
        assertThat(doA.path("responsavelId").asString()).isEqualTo(usuarioId(a));

        assertThat(pendentes(a)).containsExactly("Legado do A", "Novo do A");
        assertThat(pendentes(b)).containsExactly("Legado do B", "Retorno do B");
        assertThat(pendentes(livre)).containsExactly("Legado do B", "Legado do A", "Retorno do B", "Novo do A");
        JsonNode doContarA = api.get("/inscricoes/contagens", a, 200);
        assertThat(doContarA.path("retornosAtrasados").asLong()).isEqualTo(1);
        assertThat(doContarA.path("retornosHoje").asLong()).isZero();
        JsonNode doContarB = api.get("/inscricoes/contagens", b, 200);
        assertThat(doContarB.path("retornosAtrasados").asLong()).isEqualTo(1);
        assertThat(doContarB.path("retornosHoje").asLong()).isEqualTo(1);

        assertThat(textos(api.get("/inscricoes/para-fazer", a, 200).path("itens"), "retornoDescricao"))
                .containsExactly("Legado do A");
        assertThat(textos(api.get("/inscricoes/para-fazer", b, 200).path("itens"), "retornoDescricao"))
                .containsExactly("Legado do B", "Retorno do B");

        escritaRecusada(primeiro(doB, b), a);
        escritaRecusada(primeiro(legadoDoB, b), a);
        escritaRecusada(primeiro(legadoDoA, a), b);
        assertThat(pendentes(livre)).containsExactly("Legado do B", "Legado do A", "Retorno do B", "Novo do A");

        // Concluído pelo dono: o outro travado segue com 404, inclusive no concluir repetido.
        JsonNode retornoDoB = primeiro(doB, b);
        String concluir = "/inscricoes/retornos/" + retornoDoB.path("id").asString() + "/concluir";
        api.post(concluir, b, mapa("versao", retornoDoB.path("versao").asLong()), 200);
        api.post(concluir, a, mapa("versao", retornoDoB.path("versao").asLong()), 404);
        api.post(concluir, b, mapa("versao", retornoDoB.path("versao").asLong()), 200);

        // Sem a trava, altera o de qualquer um; tirar o responsável passa a quem salvou.
        JsonNode alterado = api.put("/inscricoes/retornos/" + doA.path("id").asString(), livre, mapa("descricao", "Novo do A",
                "data", HOJE.plusDays(5).toString(), "versao", doA.path("versao").asLong()), 200).path("retornos").get(0);
        assertThat(alterado.path("responsavelId").asString()).isEqualTo(usuarioId(livre));
        assertThat(pendentes(a)).containsExactly("Legado do A");
    }
}
