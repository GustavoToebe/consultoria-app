package br.com.treinos.api.cuidados;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.MinioDeTeste;
import br.com.treinos.api.exames.RegrasDoExame;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Cuidados de saúde e liberação médica (A1). Só dados fictícios. */
@AutoConfigureMockMvc
class CuidadosIntegrationTest extends AbstractIntegrationTest {

    private static final String NOME = "Aluno Fictício Cuidados";
    private static final String NOTA = "anotacao-interna-ficticia";
    private static final byte[] PDF = "%PDF-1.7 liberacao ficticia".getBytes(StandardCharsets.UTF_8);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;

    private ApiDeTeste api;
    private JsonNode treinador;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        alunoId = api.criarAluno(treinador, NOME);
    }

    private String cuidados() {
        return "/alunos/" + alunoId + "/cuidados";
    }

    private String liberacoes() {
        return "/alunos/" + alunoId + "/liberacoes-medicas";
    }

    /** Pares chave/valor; mapa que aceita mudar e reenviar. */
    private static Map<String, Object> corpo(Object... pares) {
        Map<String, Object> m = new HashMap<>();
        for (int i = 0; i < pares.length; i += 2) {
            m.put((String) pares[i], pares[i + 1]);
        }
        return m;
    }

    private static Map<String, Object> lesao() {
        return corpo("tipo", "LESAO", "regiao", "OMBRO", "lado", "DIREITO", "oQue", "lesao ficticia", "orientacao", "orientacao ficticia",
                "anotacaoInterna", NOTA);
    }

    private UUID registrar(Map<String, Object> corpo) throws Exception {
        return UUID.fromString(api.post(cuidados(), treinador, corpo, 200).path("id").asString());
    }

    private int contar(String sql, Object... args) {
        return banco.queryForObject(sql, Integer.class, args);
    }

    private JsonNode membro(boolean soProprios, Set<String> permissoes) throws Exception {
        JsonNode perfil = api.post("/perfis", treinador, Map.of("nome", "Perfil cuidados " + UUID.randomUUID(),
                "soAlunosProprios", soProprios, "permissoes", permissoes), 200);
        JsonNode convite = api.post("/usuarios/convites", treinador, Map.of("nome", "Membro fictício", "email",
                ApiDeTeste.emailUnico("membro"), "perfilId", perfil.path("id").asString()), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private MvcResult enviar(JsonNode login, byte[] arquivo, Map<String, String> campos, int esperado) throws Exception {
        var pedido = multipart(HttpMethod.POST, liberacoes());
        if (arquivo != null) {
            pedido.file(new MockMultipartFile("arquivo", "nome-original-ficticio.pdf", "application/pdf", arquivo));
        }
        campos.forEach(pedido::param);
        return mvc.perform(pedido.header("X-Treinos-Cliente", "nativo").header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login)))
                .andExpect(status().is(esperado)).andReturn();
    }

    private String chaveDoAnexo(String liberacaoId) {
        UUID consultoria = banco.queryForObject("select consultoria_id from aluno where id = ?", UUID.class, alunoId);
        return "consultorias/" + consultoria + "/exames/" + liberacaoId + ".pdf";
    }

    @Test
    void anotacaoTrazidaDaLesaoSoDeixaDePedirRevisaoQuandoOTreinadorSalva() throws Exception {
        Map<String, Object> corpo = lesao();
        JsonNode criado = api.post(cuidados(), treinador, corpo, 200);
        assertThat(criado.path("anotacaoARevisar").asBoolean()).isFalse();
        banco.update("update cuidado_saude set anotacao_a_revisar = true where id = ?::uuid", criado.path("id").asString());
        assertThat(api.get(cuidados(), treinador, 200).get(0).path("anotacaoARevisar").asBoolean()).isTrue();

        corpo.put("versao", criado.path("versao").asLong());
        JsonNode salvo = api.put(cuidados() + "/" + criado.path("id").asString(), treinador, corpo, 200);
        assertThat(salvo.path("anotacaoARevisar").asBoolean()).isFalse();
    }

    @Test
    void registraEditaResolveERemoveGuardandoOsEventos() throws Exception {
        Map<String, Object> corpo = lesao();
        corpo.put("codigo", "OVOS"); // não é de lesão: sai
        corpo.put("intensidade", 5); // só da dor: sai

        JsonNode criado = api.post(cuidados(), treinador, corpo, 200);
        String um = cuidados() + "/" + criado.path("id").asString();

        assertThat(criado.path("situacao").asString()).isEqualTo("CONFIRMADO");
        assertThat(criado.path("origem").asString()).isEqualTo("FICHA");
        assertThat(criado.path("codigo").isNull()).isTrue();
        assertThat(criado.path("intensidade").isNull()).isTrue();
        assertThat(criado.path("informadoPor").asString()).isNotBlank();
        assertThat(criado.path("revisao").asInt()).isEqualTo(1);

        corpo.put("versao", criado.path("versao").asLong());
        corpo.put("anotacaoInterna", NOTA + " 2"); // não muda o alerta
        JsonNode anotado = api.put(um, treinador, corpo, 200);
        assertThat(anotado.path("revisao").asInt()).isEqualTo(1);

        assertThat(api.put(um, treinador, corpo, 409).path("codigo").asString()).isEqualTo("CONFLITO_EDICAO");

        corpo.put("versao", anotado.path("versao").asLong());
        corpo.put("nivel", "NAO_USAR");
        JsonNode comNivel = api.put(um, treinador, corpo, 200);
        assertThat(comNivel.path("revisao").asInt()).isEqualTo(2);

        String hoje = LocalDate.now(Fuso.BRASILIA).toString();
        JsonNode resolvido = api.post(um + "/resolver", treinador,
                Map.of("fim", hoje, "versao", comNivel.path("versao").asLong()), 200);
        assertThat(resolvido.path("situacao").asString()).isEqualTo("RESOLVIDO");
        assertThat(resolvido.path("fim").asString()).isEqualTo(hoje);
        assertThat(banco.queryForList("select tipo from cuidado_evento where cuidado_id = ?::uuid order by criado_em", String.class,
                criado.path("id").asString())).containsExactly("INFORMADO", "EDITADO", "EDITADO", "RESOLVIDO");

        api.delete(um, treinador, 204);
        assertThat(api.get(cuidados(), treinador, 200)).isEmpty();
        assertThat(contar("select count(*) from cuidado_evento where cuidado_id = ?::uuid", criado.path("id").asString())).isZero();
    }

    @Test
    void recusaOQueFaltaSemRepetirOQueFoiDigitado() throws Exception {
        recusa(corpo("tipo", "LESAO", "oQue", "texto-digitado"), "regiao");
        recusa(corpo("tipo", "DOR", "regiao", "OUTRA", "oQue", "texto-digitado"), "regiaoTexto");
        recusa(corpo("tipo", "MEDICAMENTO"), "oQue");
        recusa(corpo("tipo", "ALERGIA_ALIMENTAR", "codigo", "OVOS", "grupoDoAlimento", "Frutas"), "codigo");
        recusa(corpo("tipo", "MEDICAMENTO", "oQue", "texto-digitado", "situacao", "INFORMADO"), "situacao");
        String hoje = LocalDate.now(Fuso.BRASILIA).toString();
        recusa(corpo("tipo", "CIRURGIA", "oQue", "texto-digitado", "inicio", hoje, "fim",
                LocalDate.now(Fuso.BRASILIA).minusDays(1).toString()), "fim");
        api.post(cuidados(), treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "alimentoId", UUID.randomUUID()), 404);

        assertThat(contar("select count(*) from cuidado_saude where aluno_id = ?", alunoId)).isZero();
    }

    private void recusa(Map<String, Object> corpo, String campo) throws Exception {
        JsonNode erro = api.post(cuidados(), treinador, corpo, 422);
        assertThat(erro.path("codigo").asString()).isEqualTo("CUIDADO_INVALIDO");
        assertThat(erro.toString()).contains(campo).doesNotContain("texto-digitado");
    }

    @Test
    void alergiaGuardaOAlvoEColunaNaoTemLado() throws Exception {
        JsonNode ovos = api.post(cuidados(), treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "codigo", "OVOS", "regiao", "OMBRO"), 200);
        assertThat(ovos.path("codigo").asString()).isEqualTo("OVOS");
        assertThat(ovos.path("regiao").isNull()).isTrue();

        JsonNode dor = api.post(cuidados(), treinador, corpo("tipo", "DOR", "regiao", "LOMBAR", "lado", "DIREITO", "intensidade", 6), 200);
        assertThat(dor.path("lado").isNull()).isTrue();
        assertThat(dor.path("intensidade").asInt()).isEqualTo(6);
    }

    @Test
    void outraConsultoriaAlunoSemPermissaoEForaDaCarteiraNaoEntram() throws Exception {
        UUID id = registrar(lesao());
        String um = cuidados() + "/" + id;
        Map<String, Object> edicao = lesao();
        edicao.put("versao", 0);

        JsonNode outro = api.novoTreinador();
        api.get(cuidados(), outro, 404);
        api.post(cuidados(), outro, lesao(), 404);
        api.put(um, outro, edicao, 404);
        api.post(um + "/resolver", outro, Map.of("versao", 0), 404);
        api.delete(um, outro, 404);
        api.get(liberacoes(), outro, 404);
        enviar(outro, null, Map.of("data", "2026-09-10"), 404);

        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        api.get(cuidados(), aluno, 403);
        api.post(cuidados(), aluno, lesao(), 403);

        JsonNode soLeitura = membro(false, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER"));
        api.get(cuidados(), soLeitura, 200);
        api.post(cuidados(), soLeitura, lesao(), 403);
        api.delete(um, soLeitura, 403);
        api.get(cuidados(), membro(false, Set.of("ALUNO_LER")), 403);

        JsonNode travado = membro(true, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_SENSIVEL_ALTERAR"));
        api.get(cuidados(), travado, 404);
        api.post(cuidados(), travado, lesao(), 404);
        api.get(liberacoes(), travado, 404);

        assertThat(contar("select count(*) from cuidado_saude where aluno_id = ?", alunoId)).isEqualTo(1);
    }

    @Test
    void anexoEIdsDeOutroAlunoNaoVazam() throws Exception {
        UUID cuidado = registrar(lesao());
        String id = api.ler(enviar(treinador, PDF, Map.of(), 200)).path("id").asString();
        String anexo = liberacoes() + "/" + id;

        JsonNode outro = api.novoTreinador();
        api.get(anexo + "/arquivo", outro, 404);
        api.delete(anexo, outro, 404);
        JsonNode travado = membro(true, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_SENSIVEL_ALTERAR"));
        api.get(anexo + "/arquivo", travado, 404);
        api.delete(anexo, travado, 404);
        JsonNode aluno = api.convidarEEntrar(treinador, alunoId);
        api.get(anexo + "/arquivo", aluno, 403);
        api.delete(anexo, aluno, 403);

        // Ids de um aluno no caminho de outro, na mesma consultoria.
        String doColega = "/alunos/" + api.criarAluno(treinador, "Colega Fictício");
        Map<String, Object> edicao = lesao();
        edicao.put("versao", 0);
        api.put(doColega + "/cuidados/" + cuidado, treinador, edicao, 404);
        api.post(doColega + "/cuidados/" + cuidado + "/resolver", treinador, Map.of("versao", 0), 404);
        api.delete(doColega + "/cuidados/" + cuidado, treinador, 404);
        api.get(doColega + "/liberacoes-medicas/" + id + "/arquivo", treinador, 404);
        api.delete(doColega + "/liberacoes-medicas/" + id, treinador, 404);

        assertThat(MinioDeTeste.existe(chaveDoAnexo(id))).isTrue();
        assertThat(api.get(cuidados(), treinador, 200)).hasSize(1);
    }

    @Test
    void liberacaoPorDataOuAnexoBaixaSemCacheEApagaDoBucket() throws Exception {
        assertThat(api.ler(enviar(treinador, null, Map.of(), 422)).path("codigo").asString()).isEqualTo("LIBERACAO_INVALIDA");
        enviar(treinador, null, Map.of("data", "2026-09-10", "validade", "2026-09-09"), 422);
        enviar(treinador, "texto qualquer".getBytes(StandardCharsets.UTF_8), Map.of(), 422);
        JsonNode soData = api.ler(enviar(treinador, null, Map.of("data", "2026-09-10", "validade", "2027-09-10"), 200));
        api.get(liberacoes() + "/" + soData.path("id").asString() + "/arquivo", treinador, 404);

        String id = api.ler(enviar(treinador, PDF, Map.of(), 200)).path("id").asString();
        assertThat(MinioDeTeste.existe(chaveDoAnexo(id))).isTrue();
        JsonNode lista = api.get(liberacoes(), treinador, 200);
        assertThat(lista.path("arquivoHabilitado").asBoolean()).isTrue();
        assertThat(lista.path("liberacoes")).hasSize(2);
        assertThat(lista.toString()).doesNotContain("nome-original-ficticio");

        var resposta = mvc.perform(get(liberacoes() + "/" + id + "/arquivo").header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(resposta.getContentAsByteArray()).isEqualTo(PDF);
        assertThat(resposta.getHeader("Cache-Control")).contains("no-store");
        assertThat(resposta.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"liberacao.pdf\"");

        api.delete(liberacoes() + "/" + id, treinador, 204);
        assertThat(MinioDeTeste.existe(chaveDoAnexo(id))).isFalse();
        assertThat(api.get(liberacoes(), treinador, 200).path("liberacoes")).hasSize(1);
    }

    private UUID alimento(String nome) throws Exception {
        return UUID.fromString(api.post("/alimentos", treinador, corpo("nome", nome, "baseQuantidade", 100, "baseUnidade", "g",
                "proteina", 1, "carboidrato", 1, "gordura", 1), 200).path("id").asString());
    }

    private JsonNode doAluno(String id) throws Exception {
        for (JsonNode c : api.get(cuidados(), treinador, 200)) {
            if (c.path("id").asString().equals(id)) {
                return c;
            }
        }
        throw new AssertionError("Cuidado não listado.");
    }

    @Test
    void oNomeDoAlimentoDaAlergiaNuncaSome() throws Exception {
        UUID comDetalheId = alimento("Kiwi fictício");
        UUID semDetalheId = alimento("Banana fictícia");
        JsonNode comDetalhe = api.post(cuidados(), treinador,
                corpo("tipo", "ALERGIA_ALIMENTAR", "alimentoId", comDetalheId, "oQue", "detalhe ficticio"), 200);
        JsonNode semDetalhe = api.post(cuidados(), treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "alimentoId", semDetalheId), 200);
        JsonNode daLista = api.post(cuidados(), treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "codigo", "OVOS", "oQue", "urticaria ficticia"), 200);
        JsonNode escrito = api.post(cuidados(), treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "nomeDoAlimento", "Fruta inventada"), 200);
        assertThat(comDetalhe.path("nomeDoAlimento").asString()).isEqualTo("Kiwi fictício");
        assertThat(comDetalhe.path("oQue").asString()).isEqualTo("detalhe ficticio");
        assertThat(semDetalhe.path("nomeDoAlimento").asString()).isEqualTo("Banana fictícia");
        assertThat(semDetalhe.path("oQue").isNull()).isTrue();
        assertThat(daLista.path("nomeDoAlimento").asString()).isEqualTo("Ovos");
        assertThat(escrito.path("nomeDoAlimento").asString()).isEqualTo("Fruta inventada");

        // Renomeado na biblioteca: o cuidado fica com o nome que foi registrado, também depois de editar o detalhe.
        api.put("/alimentos/" + comDetalheId, treinador, corpo("nome", "Outro nome fictício", "baseQuantidade", 100, "baseUnidade", "g",
                "proteina", 1, "carboidrato", 1, "gordura", 1), 200);
        String um = comDetalhe.path("id").asString();
        JsonNode editado = api.put(cuidados() + "/" + um, treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "alimentoId", comDetalheId,
                "oQue", "detalhe novo", "versao", comDetalhe.path("versao").asLong()), 200);
        assertThat(editado.path("nomeDoAlimento").asString()).isEqualTo("Kiwi fictício");

        // Fora da biblioteca: inativado e, depois, apagado de vez (a chave zera o vínculo).
        api.delete("/alimentos/" + semDetalheId, treinador, 204);
        banco.update("delete from alimento where id = ?", comDetalheId);
        assertThat(doAluno(um).path("alimentoId").isNull()).isTrue();
        assertThat(doAluno(um).path("nomeDoAlimento").asString()).isEqualTo("Kiwi fictício");
        assertThat(doAluno(semDetalhe.path("id").asString()).path("nomeDoAlimento").asString()).isEqualTo("Banana fictícia");
        // A edição do item que perdeu o vínculo leva o nome que veio na leitura.
        JsonNode semVinculo = api.put(cuidados() + "/" + um, treinador, corpo("tipo", "ALERGIA_ALIMENTAR", "nomeDoAlimento",
                "Kiwi fictício", "oQue", "detalhe novo", "nivel", "NAO_USAR", "versao", editado.path("versao").asLong()), 200);
        assertThat(semVinculo.path("nomeDoAlimento").asString()).isEqualTo("Kiwi fictício");

        String exportado = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).path("cuidadosDeSaude").toString();
        assertThat(exportado).contains("Kiwi fictício", "Banana fictícia", "Ovos", "Fruta inventada", "detalhe novo");
    }

    @Test
    void alergiaAlimentarSemONomeDoAlimentoERecusadaNaApiENoBanco() throws Exception {
        recusa(corpo("tipo", "ALERGIA_ALIMENTAR", "oQue", "texto-digitado"), "nomeDoAlimento");
        recusa(corpo("tipo", "ALERGIA_ALIMENTAR", "nomeDoAlimento", "  "), "nomeDoAlimento");
        UUID id = registrar(corpo("tipo", "ALERGIA_ALIMENTAR", "codigo", "OVOS"));
        for (String vazio : new String[] {"null", "'  '"}) {
            assertThatThrownBy(() -> banco.update("update cuidado_saude set nome_do_alimento = " + vazio + " where id = ?", id))
                    .hasMessageContaining("ck_cuidado_saude_nome_do_alimento");
        }
    }

    @Test
    void resolverComOFimApagadoDeixaSemFim() throws Exception {
        JsonNode criado = api.post(cuidados(), treinador, corpo("tipo", "OUTRA_RESTRICAO", "oQue", "restricao ficticia",
                "fim", LocalDate.now(Fuso.BRASILIA).toString()), 200);
        JsonNode resolvido = api.post(cuidados() + "/" + criado.path("id").asString() + "/resolver", treinador,
                corpo("fim", null, "versao", criado.path("versao").asLong()), 200);
        assertThat(resolvido.path("situacao").asString()).isEqualTo("RESOLVIDO");
        assertThat(resolvido.path("fim").isNull()).isTrue();
    }

    @Test
    void reenviarOCadastroNaoDuplica() throws Exception {
        Map<String, Object> corpo = lesao();
        corpo.put("pedidoId", UUID.randomUUID());
        UUID um = registrar(corpo);
        assertThat(registrar(corpo)).isEqualTo(um);
        assertThat(contar("select count(*) from cuidado_saude where aluno_id = ?", alunoId)).isOne();
        assertThat(contar("select count(*) from cuidado_evento where cuidado_id = ?", um)).isOne();
        assertThat(contar("select count(*) from auditoria where acao = 'CUIDADO_REGISTRADO' and entidade_id = ?", um)).isOne();

        corpo.put("oQue", "outro texto ficticio");
        assertThat(api.post(cuidados(), treinador, corpo, 409).path("codigo").asString()).isEqualTo("PEDIDO_JA_USADO");
        assertThat(contar("select count(*) from cuidado_saude where aluno_id = ?", alunoId)).isOne();
    }

    @Test
    void reenviarALiberacaoNaoDuplica() throws Exception {
        String pedido = UUID.randomUUID().toString();
        Map<String, String> campos = Map.of("data", "2026-09-10", "pedidoId", pedido);
        String um = json.readTree(enviar(treinador, PDF, campos, 200).getResponse().getContentAsString()).path("id").asString();
        assertThat(json.readTree(enviar(treinador, PDF, campos, 200).getResponse().getContentAsString()).path("id").asString())
                .isEqualTo(um);
        assertThat(contar("select count(*) from liberacao_medica where aluno_id = ?", alunoId)).isOne();
        assertThat(contar("select count(*) from auditoria where acao = 'LIBERACAO_MEDICA_REGISTRADA' and entidade_id = ?::uuid", um)).isOne();

        enviar(treinador, null, campos, 409);
        enviar(treinador, PDF, Map.of("data", "2026-09-11", "pedidoId", pedido), 409);
        assertThat(contar("select count(*) from liberacao_medica where aluno_id = ?", alunoId)).isOne();
    }

    @Test
    void exportaSemAAnotacaoInternaEAAuditoriaNaoGuardaConteudo() throws Exception {
        registrar(lesao());
        enviar(treinador, null, Map.of("data", "2026-09-10"), 200);

        JsonNode dados = api.get("/alunos/" + alunoId + "/exportacao", treinador, 200);
        assertThat(dados.path("cuidadosDeSaude").toString()).contains("lesao ficticia", "orientacao ficticia", "INFORMADO")
                .doesNotContain(NOTA);
        assertThat(dados.path("liberacoesMedicas").toString()).contains("2026-09-10");
        assertThat(dados.toString()).doesNotContain(NOTA);

        String auditoria = String.join(" ", banco.queryForList(
                "select row_to_json(a)::text from auditoria a where consultoria_id = (select consultoria_id from aluno where id = ?)",
                String.class, alunoId));
        assertThat(auditoria).contains("CUIDADO_REGISTRADO", "LIBERACAO_MEDICA_REGISTRADA")
                .doesNotContain(NOTA, "lesao ficticia", "orientacao ficticia", "OMBRO");
    }

    @Test
    void anotacaoInternaSaiSoNoArquivoDaEquipe() throws Exception {
        String rota = "/alunos/" + alunoId + "/exportacao/anotacoes-internas";
        UUID semNota = registrar(corpo("tipo", "OUTRA_RESTRICAO", "oQue", "restricao ficticia"));
        assertThat(api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).path("secoesOmitidas").toString())
                .doesNotContain("anotacaoInterna");
        // Em branco, como a cópia das lesões pode ter deixado: não é anotação.
        banco.update("update cuidado_saude set anotacao_interna = '   ' where id = ?", semNota);
        assertThat(api.get(rota, treinador, 200).path("anotacoes")).isEmpty();
        UUID alergia = registrar(corpo("tipo", "ALERGIA_ALIMENTAR", "codigo", "TRIGO_SARRACENO", "anotacaoInterna", NOTA));

        var resposta = mvc.perform(get(rota).header("X-Treinos-Cliente", "nativo")
                        .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(resposta.getHeader("Cache-Control")).contains("no-store");
        assertThat(resposta.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"anotacoes-internas.json\"");
        JsonNode arquivo = json.readTree(resposta.getContentAsString(StandardCharsets.UTF_8));
        assertThat(arquivo.path("alunoId").asString()).isEqualTo(alunoId.toString());
        assertThat(arquivo.path("geradoEm").asString()).isNotBlank();
        assertThat(arquivo.path("anotacoes")).hasSize(1);
        JsonNode linha = arquivo.path("anotacoes").get(0);
        assertThat(linha.path("cuidadoId").asString()).isEqualTo(alergia.toString());
        assertThat(linha.path("tipo").asString()).isEqualTo("ALERGIA_ALIMENTAR");
        assertThat(linha.path("titulo").asString()).isEqualTo("Trigo-sarraceno");
        assertThat(linha.path("situacao").asString()).isEqualTo("CONFIRMADO");
        assertThat(linha.path("anotacaoInterna").asString()).isEqualTo(NOTA);
        assertThat(api.get("/alunos/" + alunoId + "/exportacao", treinador, 200).path("secoesOmitidas").toString())
                .contains("cuidadosDeSaude.anotacaoInterna");
        String auditoria = banco.queryForList("select row_to_json(a)::text from auditoria a where a.resumo = ? and a.consultoria_id = "
                        + "(select consultoria_id from aluno where id = ?)", String.class,
                "Exportou as anotações internas de um aluno.", alunoId).toString();
        assertThat(auditoria).contains("ALUNO_EXPORTADO").doesNotContain(NOTA, "Trigo-sarraceno");

        api.get(rota, api.novoTreinador(), 404);
        api.get(rota, api.convidarEEntrar(treinador, alunoId), 403);
        api.get(rota, membro(false, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER")), 403);
        api.get(rota, membro(true, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR")), 404);
        api.get(rota, membro(false, Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "ALUNO_EXPORTAR")), 200);
    }

    @Test
    void liberacoesParamNoTetoComESemAnexo() throws Exception {
        enviar(treinador, null, Map.of("data", "2026-09-10"), 200);
        banco.update("insert into liberacao_medica(id, consultoria_id, aluno_id, data, registrado_por) select gen_random_uuid(), "
                + "consultoria_id, aluno_id, data, registrado_por from liberacao_medica, generate_series(2, ?) where aluno_id = ?",
                RegrasDoExame.EXAMES_POR_ALUNO - 1, alunoId);
        enviar(treinador, null, Map.of("data", "2026-09-10"), 200); // a última vaga

        assertThat(api.ler(enviar(treinador, null, Map.of("data", "2026-09-10"), 422)).path("codigo").asString())
                .isEqualTo("LIBERACAO_LIMITE");
        assertThat(api.ler(enviar(treinador, PDF, Map.of(), 422)).path("codigo").asString()).isEqualTo("LIBERACAO_LIMITE");
        assertThat(contar("select count(*) from liberacao_medica where aluno_id = ?", alunoId))
                .isEqualTo(RegrasDoExame.EXAMES_POR_ALUNO);
    }

    @Test
    void anonimizarApagaCuidadosLiberacoesEAsLesoesParadas() throws Exception {
        registrar(lesao());
        String id = api.ler(enviar(treinador, PDF, Map.of(), 200)).path("id").asString();
        String chave = chaveDoAnexo(id);
        // Linha antiga, de antes da V617: a tabela ficou parada, mas ainda é apagada na anonimização.
        banco.update("insert into lesao_aluno(id, consultoria_id, aluno_id, regiao, situacao, data_inicio, registrado_por) "
                + "select gen_random_uuid(), consultoria_id, aluno_id, 'Joelho', 'ATIVA', date '2026-09-01', informado_por "
                + "from cuidado_saude where aluno_id = ?", alunoId);

        api.patch("/alunos/" + alunoId + "/situacao", treinador, Map.of("ativo", false), 200);
        api.post("/alunos/" + alunoId + "/anonimizar", treinador, Map.of("nomeConfirmado", NOME), 200);

        assertThat(contar("select count(*) from cuidado_saude where aluno_id = ?", alunoId)).isZero();
        assertThat(contar("select count(*) from liberacao_medica where aluno_id = ?", alunoId)).isZero();
        assertThat(contar("select count(*) from lesao_aluno where aluno_id = ?", alunoId)).isZero();
        assertThat(MinioDeTeste.existe(chave)).isFalse();
        assertThat(api.post(cuidados(), treinador, lesao(), 409).path("codigo").asString()).isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(api.ler(enviar(treinador, null, Map.of("data", "2026-09-10"), 409)).path("codigo").asString())
                .isEqualTo("ALUNO_ANONIMIZADO");
        assertThat(api.get(cuidados(), treinador, 200)).isEmpty();
        assertThat(api.get(liberacoes(), treinador, 200).path("liberacoes")).isEmpty();
    }
}
