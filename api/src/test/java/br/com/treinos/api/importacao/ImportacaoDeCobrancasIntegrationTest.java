package br.com.treinos.api.importacao;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.Documentos;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Importação de cobranças por planilha (destino {@code cobrancas}, R1128-C54): casamento por e-mail e CPF só entre os alunos
 * ativos da consultoria, prévia sem efeito, confirmação só das linhas boas, ABERTA e PAGA (com a baixa manual), reconfirmar sem
 * duplicar, permissões e isolamento. Planilhas e pessoas fictícias. O 503 do financeiro desligado está em
 * {@link ImportacaoDeCobrancasDesligadaIntegrationTest}.
 */
@AutoConfigureMockMvc
class ImportacaoDeCobrancasIntegrationTest extends AbstractIntegrationTest {

    private static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String CABECALHO = "E-mail;CPF;Valor;Vencimento;Descrição;Situação;Data do pagamento;Forma de pagamento\n";
    private static final Map<String, Integer> MAPA = Map.of("email", 0, "cpf", 1, "valor", 2, "vencimento", 3, "descricao", 4,
            "situacao", 5, "pagamento", 6, "forma", 7);

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private final LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    @Test
    void casaPorEmailEPorCpfPreviaNaoGravaEConfirmarGravaSoAsBoas() throws Exception {
        String emailAna = ApiDeTeste.emailUnico("ana");
        UUID ana = aluno(admin, "Ana Fictícia", emailAna, null);
        String cpfBia = Documentos.cpf();
        UUID bia = aluno(admin, "Bia Fictícia", null, cpfBia);
        String emailCaio = ApiDeTeste.emailUnico("caio");
        UUID caio = aluno(admin, "Caio Fictício", emailCaio, null);
        jdbc.update("update aluno set ativo = false, inativado_em = now() where id = ?", caio);
        String emailGabi = ApiDeTeste.emailUnico("gabi");
        aluno(admin, "Gabi Fictícia", emailGabi, Documentos.cpf());
        String repetido = ApiDeTeste.emailUnico("rep");
        aluno(admin, "Duda Fictícia", repetido, null);
        aluno(admin, "Edu Fictício", repetido, null);
        // Aluno de OUTRA consultoria: o e-mail dele não casa aqui.
        JsonNode outro = api.novoTreinador();
        String emailDeFora = ApiDeTeste.emailUnico("fora");
        UUID deFora = aluno(outro, "Fábio Fictício", emailDeFora, null);
        String vence = hoje.plusDays(10).format(BR);
        String csv = CABECALHO
                + emailAna.toUpperCase(Locale.ROOT) + ";;R$ 1.234,56;" + vence + ";Mensalidade antiga;;;\n" // 2: e-mail (caixa diferente)
                + ";" + Documentos.semPontuacao(cpfBia) + ";150;" + hoje.plusDays(3) + ";;paga;" + hoje.format(BR) + ";Pix\n" // 3: CPF, PAGA
                + ApiDeTeste.emailUnico("ninguem") + ";;10,00;" + vence + ";;;;\n" // 4: não casou
                + repetido + ";;10,00;" + vence + ";;;;\n" // 5: ambíguo
                + emailCaio + ";;10,00;" + vence + ";;;;\n" // 6: inativo
                + emailDeFora + ";;10,00;" + vence + ";;;;\n" // 7: outra consultoria
                + emailAna + ";;R$ 1.777;" + vence + ";;;;\n" // 8: valor ambíguo
                + emailAna + ";;10,00;" + vence + ";;paga;;\n" // 9: PAGA sem data nem forma
                + emailAna + ";" + cpfBia + ";10,00;" + vence + ";;;;\n" // 10: e-mail e CPF de alunos diferentes
                + emailCaio + ";" + cpfBia + ";10,00;" + vence + ";;;;\n" // 11: e-mail de um inativo e CPF de outro aluno
                + emailGabi + ";" + Documentos.cpf() + ";10,00;" + vence + ";;;;\n"; // 12: CPF da linha diferente do gravado
        String config = config(MAPA);

        JsonNode previa = enviar(admin, "cobrancas/previa", csv, config, null, 200);
        assertThat(previa.path("linhas").asInt()).isEqualTo(11);
        assertThat(previa.path("novos").asInt()).isEqualTo(2);
        assertThat(previa.path("comErro").asInt()).isEqualTo(9);
        assertThat(previa.path("naoCasaram").asInt()).isEqualTo(7); // 4, 5, 6, 7, 10, 11 e 12
        assertThat(cobrancas(ana) + cobrancas(bia)).as("a prévia não grava").isZero();
        Map<Integer, String> motivos = new LinkedHashMap<>();
        previa.path("erros").forEach(e -> motivos.put(e.path("linha").asInt(), e.path("motivo").asString()));
        assertThat(motivos).containsEntry(4, GravadorDeCobrancas.NAO_ENCONTRADO).containsEntry(5, GravadorDeCobrancas.AMBIGUO)
                .containsEntry(6, GravadorDeCobrancas.INATIVO).containsEntry(7, GravadorDeCobrancas.NAO_ENCONTRADO)
                .containsEntry(8, GravadorDeCobrancas.VALOR_AMBIGUO).containsEntry(9, "Informe a data do pagamento.")
                .containsEntry(10, GravadorDeCobrancas.ALUNOS_DIFERENTES).containsEntry(11, GravadorDeCobrancas.ALUNOS_DIFERENTES)
                .containsEntry(12, GravadorDeCobrancas.ALUNOS_DIFERENTES);
        // Nenhum motivo repete e-mail, CPF ou valor da planilha.
        String erros = previa.path("erros").toString();
        for (String sensivel : List.of(emailAna, repetido, emailCaio, emailDeFora, cpfBia, Documentos.semPontuacao(cpfBia), "1.777")) {
            assertThat(erros).doesNotContain(sensivel);
        }

        JsonNode feito = enviar(admin, "cobrancas", csv, config, previa.path("hash").asString(), 200);
        assertThat(feito.path("novos").asInt()).isEqualTo(2);
        assertThat(feito.path("comErro").asInt()).isEqualTo(9);
        assertThat(feito.path("situacao").asString()).isEqualTo("CONCLUIDA_COM_ERROS");

        Map<String, Object> daAna = jdbc.queryForMap("select tipo, situacao, valor_centavos, vencimento, descricao, contratacao_id, "
                + "competencia, parcela, pedido_id from cobranca_aluno where aluno_id = ?", ana);
        assertThat(daAna).containsEntry("tipo", "AVULSA").containsEntry("situacao", "ABERTA").containsEntry("valor_centavos", 123_456L)
                .containsEntry("descricao", "Mensalidade antiga").containsEntry("parcela", 1);
        assertThat(daAna.get("vencimento").toString()).isEqualTo(hoje.plusDays(10).toString());
        assertThat(daAna.get("contratacao_id")).isNull();
        assertThat(daAna.get("competencia")).isNull();
        assertThat(daAna.get("pedido_id")).isNotNull();

        Map<String, Object> daBia = jdbc.queryForMap("select id, situacao, valor_centavos, descricao, forma, provedor, pago_em "
                + "from cobranca_aluno where aluno_id = ?", bia);
        assertThat(daBia).containsEntry("situacao", "PAGA").containsEntry("valor_centavos", 15_000L)
                .containsEntry("descricao", GravadorDeCobrancas.DESCRICAO_PADRAO).containsEntry("forma", "PIX_DIRETO")
                .containsEntry("provedor", "MANUAL");
        assertThat(daBia.get("pago_em").toString()).isEqualTo(hoje.toString());
        // A baixa audita como a baixa manual; a importação, um evento só, com resumo fixo.
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'PAGAMENTO_MANUAL_REGISTRADO' and entidade_id = ?",
                Integer.class, daBia.get("id"))).isEqualTo(1);
        List<String> resumos = jdbc.queryForList("select resumo from auditoria where acao = 'IMPORTACAO_CONCLUIDA' and entidade_id = ?::uuid",
                String.class, feito.path("id").asString());
        assertThat(resumos).containsExactly("Importou dados de cobranças.");
        assertThat(cobrancas(caio) + cobrancas(deFora)).isZero();
        assertThat(feito.toString()).doesNotContain(emailAna).doesNotContain(cpfBia);

        // Reconfirmar o mesmo arquivo não duplica: as duas viram "já importadas".
        JsonNode denovo = enviar(admin, "cobrancas", csv, config, previa.path("hash").asString(), 200);
        assertThat(denovo.path("novos").asInt()).isZero();
        assertThat(denovo.path("ignorados").asInt()).isEqualTo(2);
        assertThat(enviar(admin, "cobrancas/previa", csv, config, null, 200).path("ignorados").asInt()).isEqualTo(2);
        assertThat(cobrancas(ana)).isEqualTo(1);
        assertThat(cobrancas(bia)).isEqualTo(1);
        // Outra consultoria com o mesmo arquivo: só o aluno dela (linha 7) casa; os daqui não aparecem lá.
        JsonNode previaDeFora = enviar(outro, "cobrancas/previa", csv, config, null, 200);
        assertThat(previaDeFora.path("novos").asInt()).isEqualTo(1);
        assertThat(previaDeFora.path("naoCasaram").asInt()).isEqualTo(10);
    }

    /**
     * Revisão de 01/12 (IC3): o pedido sai do conteúdo da linha. Reenviar a planilha corrigida, com outros bytes e outro
     * mapeamento, grava só as linhas que faltavam (sem segunda baixa nem segunda auditoria da paga); duas linhas iguais no mesmo
     * arquivo são duas cobranças. A prévia conta abertas, pagas, vencidas e as da janela do lembrete, e avisa a pausa ligada.
     */
    @Test
    void reenviarAPlanilhaCorrigidaNaoDuplicaEAPreviaContaAbertasEPagas() throws Exception {
        String emailAna = ApiDeTeste.emailUnico("ana");
        UUID ana = aluno(admin, "Ana Fictícia", emailAna, null);
        String emailBia = ApiDeTeste.emailUnico("bia");
        UUID bia = aluno(admin, "Bia Fictícia", emailBia, null);
        api.put("/financeiro/lembretes", admin, Map.of("ligado", true, "diasAntes", 3, "noDia", true, "diasDepois", 3,
                "atrasoAvisoLigado", false, "atrasoAvisoDias", 3, "pausaAutomaticaLigada", true, "pausaAutomaticaDias", 10), 200);
        String vence = hoje.plusDays(10).format(BR);
        String vencida = hoje.minusDays(5).format(BR);
        String pagoEm = hoje.format(BR);
        String primeiro = "E-mail;Valor;Vencimento;Situação;Data do pagamento;Forma\n"
                + emailAna + ";100,00;" + vence + ";;;\n" // 2: aberta
                + emailAna + ";100,00;" + vence + ";;;\n" // 3: igual à 2: outra cobrança
                + emailBia + ";250,00;" + vencida + ";paga;" + pagoEm + ";dinheiro\n" // 4: paga
                + emailBia + ";80,00;" + vencida + ";;;\n" // 5: aberta vencida
                + emailAna + ";10 mil;" + vence + ";;;\n" // 6: valor com unidade
                + emailBia + ";30,00;" + vence + ";;" + pagoEm + ";\n"; // 7: pagamento sem situação
        String configPrimeiro = config(Map.of("email", 0, "valor", 1, "vencimento", 2, "situacao", 3, "pagamento", 4, "forma", 5));
        JsonNode previa = enviar(admin, "cobrancas/previa", primeiro, configPrimeiro, null, 200);
        assertThat(previa.path("novos").asInt()).isEqualTo(4);
        assertThat(previa.path("abertas").asInt()).isEqualTo(3);
        assertThat(previa.path("pagas").asInt()).isEqualTo(1);
        assertThat(previa.path("abertasVencidas").asInt()).isEqualTo(1);
        assertThat(previa.path("abertasNaJanelaDeLembrete").asInt()).isEqualTo(3);
        assertThat(previa.path("pausaAutomaticaLigada").asBoolean()).isTrue();
        Map<Integer, String> motivos = new LinkedHashMap<>();
        previa.path("erros").forEach(e -> motivos.put(e.path("linha").asInt(), e.path("motivo").asString()));
        assertThat(motivos).containsEntry(6, GravadorDeCobrancas.VALOR_INVALIDO).containsEntry(7, GravadorDeCobrancas.SEM_SITUACAO);
        assertThat(enviar(admin, "cobrancas", primeiro, configPrimeiro, previa.path("hash").asString(), 200).path("novos").asInt())
                .isEqualTo(4);
        UUID paga = jdbc.queryForObject("select id from cobranca_aluno where aluno_id = ? and situacao = 'PAGA'", UUID.class, bia);

        // A planilha corrigida: outra ordem de colunas, uma coluna a mais e outra descrição; as quatro de antes e as duas corrigidas.
        String corrigida = "Situação;Vencimento;Descrição;Valor;E-mail;Forma;Data do pagamento\n"
                + ";" + vence + ";Mensalidade;100,00;" + emailAna + ";;\n"
                + ";" + vence + ";Mensalidade;100,00;" + emailAna + ";;\n"
                + "paga;" + vencida + ";Pacote;250,00;" + emailBia + ";Pix;" + pagoEm + "\n"
                + "aberta;" + vencida + ";;80,00;" + emailBia + ";;\n"
                + ";" + vence + ";;10,00;" + emailAna + ";;\n"
                + "aberta;" + vence + ";;30,00;" + emailBia + ";;" + pagoEm + "\n";
        String configCorrigida = config(Map.of("situacao", 0, "vencimento", 1, "descricao", 2, "valor", 3, "email", 4, "forma", 5,
                "pagamento", 6));
        JsonNode previaCorrigida = enviar(admin, "cobrancas/previa", corrigida, configCorrigida, null, 200);
        assertThat(previaCorrigida.path("novos").asInt()).isEqualTo(2);
        assertThat(previaCorrigida.path("ignorados").asInt()).isEqualTo(4);
        JsonNode segunda = enviar(admin, "cobrancas", corrigida, configCorrigida, previaCorrigida.path("hash").asString(), 200);
        assertThat(segunda.path("novos").asInt()).isEqualTo(2);
        assertThat(segunda.path("ignorados").asInt()).isEqualTo(4);
        assertThat(cobrancas(ana)).isEqualTo(3);
        assertThat(cobrancas(bia)).isEqualTo(3);
        assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'PAGAMENTO_MANUAL_REGISTRADO' and entidade_id = ?",
                Integer.class, paga)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select forma from cobranca_aluno where id = ?", String.class, paga)).isEqualTo("DINHEIRO");
        // Um evento por aluno a cada confirmação que gravou algo para ele.
        for (UUID quem : List.of(ana, bia)) {
            assertThat(jdbc.queryForObject("select count(*) from auditoria where acao = 'COBRANCAS_AVULSAS_GERADAS' and entidade_id = ?",
                    Integer.class, quem)).isEqualTo(2);
        }
    }

    /** Medição (revisão de 01/12, 1.8): 2.000 linhas pagas de 20 alunos; registra o tempo da confirmação no log do teste. */
    @Test
    void doisMilLinhasPagasMedeOTempoDaConfirmacao() throws Exception {
        StringBuilder csv = new StringBuilder("E-mail;Valor;Vencimento;Situação;Data do pagamento;Forma\n");
        String dia = hoje.minusDays(3).format(BR);
        for (int a = 0; a < 20; a++) {
            String email = ApiDeTeste.emailUnico("lote" + a);
            aluno(admin, "Aluno Fictício " + a, email, null);
            for (int i = 0; i < 100; i++) {
                csv.append(email).append(";50,00;").append(dia).append(";paga;").append(dia).append(";pix\n");
            }
        }
        String config = config(Map.of("email", 0, "valor", 1, "vencimento", 2, "situacao", 3, "pagamento", 4, "forma", 5));
        JsonNode previa = enviar(admin, "cobrancas/previa", csv.toString(), config, null, 200);
        assertThat(previa.path("pagas").asInt()).isEqualTo(2000);
        long inicio = System.nanoTime();
        JsonNode feito = enviar(admin, "cobrancas", csv.toString(), config, previa.path("hash").asString(), 200);
        long ms = (System.nanoTime() - inicio) / 1_000_000;
        System.out.println("MEDICAO importacao de cobrancas: 2000 linhas pagas confirmadas em " + ms + " ms");
        assertThat(feito.path("novos").asInt()).isEqualTo(2000);
    }

    @Test
    void permissoesDoDestino() throws Exception {
        String email = ApiDeTeste.emailUnico("gil");
        UUID gil = aluno(admin, "Gil Fictício", email, null);
        String csv = CABECALHO + email + ";;99,90;" + hoje.plusDays(5).format(BR) + ";;;;\n";
        String soEmail = config(Map.of("email", 0, "valor", 2, "vencimento", 3));

        enviar(membro("Sem financeiro", Set.of("ALUNO_LER", "ALUNO_ALTERAR")), "cobrancas/previa", csv, soEmail, null, 403);
        enviar(membro("Leitor", Set.of("FINANCEIRO_LER", "ALUNO_LER")), "cobrancas/previa", csv, soEmail, null, 403);
        JsonNode gestor = membro("Gestor", Set.of("FINANCEIRO_ALTERAR", "FINANCEIRO_LER", "ALUNO_LER"));
        // Casar pelo CPF lê dado sensível: sem ALUNO_SENSIVEL_LER, a coluna CPF é recusada (como no destino alunos).
        enviar(gestor, "cobrancas/previa", csv, config(Map.of("email", 0, "cpf", 1, "valor", 2, "vencimento", 3)), null, 403);
        // Sem a coluna do aluno: 422.
        assertThat(enviar(gestor, "cobrancas/previa", csv, config(Map.of("valor", 2, "vencimento", 3)), null, 422)
                .path("codigo").asString()).isEqualTo("ARQUIVO_INVALIDO");
        // Só com o financeiro (sem nenhuma permissão de importação antiga), a rota abre e grava.
        JsonNode previa = enviar(gestor, "cobrancas/previa", csv, soEmail, null, 200);
        assertThat(enviar(gestor, "cobrancas", csv, soEmail, previa.path("hash").asString(), 200).path("novos").asInt()).isEqualTo(1);
        assertThat(cobrancas(gil)).isEqualTo(1);
        // O histórico mostra a importação de cobranças a quem tem o financeiro.
        assertThat(api.get("/importacoes?destino=cobrancas", gestor, 200).path("total").asLong()).isEqualTo(1);
    }

    private UUID aluno(JsonNode treinador, String nome, String email, String cpf) throws Exception {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("nome", nome);
        if (email != null) {
            corpo.put("email", email);
        }
        if (cpf != null) {
            corpo.put("cpf", cpf);
        }
        return UUID.fromString(api.post("/alunos", treinador, corpo, 200).path("id").asString());
    }

    private int cobrancas(UUID aluno) {
        return jdbc.queryForObject("select count(*) from cobranca_aluno where aluno_id = ?", Integer.class, aluno);
    }

    private JsonNode membro(String nome, Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + nome + UUID.randomUUID(), "permissoes", permissoes), 200)
                .get("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin,
                Map.of("nome", nome, "email", ApiDeTeste.emailUnico("membro"), "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null,
                Map.of("codigo", convite.get("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private String config(Map<String, Integer> mapeamento) throws Exception {
        return json.writeValueAsString(Map.of("aba", 0, "linhaDoCabecalho", 1, "chave", "email_cpf", "existentes", "IGNORAR",
                "mapeamento", mapeamento));
    }

    private JsonNode enviar(JsonNode login, String caminho, String csv, String config, String hash, int esperado) throws Exception {
        var pedido = multipart("/importacoes/" + caminho)
                .file(new MockMultipartFile("arquivo", "cobrancas.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)))
                .file(new MockMultipartFile("configuracao", "config.json", "application/json", config.getBytes(StandardCharsets.UTF_8)))
                .header(HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(login))
                .header("X-Treinos-Cliente", "nativo");
        if (hash != null) {
            pedido.param("hash", hash);
        }
        MvcResult r = mvc.perform(pedido).andExpect(status().is(esperado)).andReturn();
        return json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
