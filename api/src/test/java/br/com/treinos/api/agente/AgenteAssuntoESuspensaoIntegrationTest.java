package br.com.treinos.api.agente;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Assunto, resposta conferida, referências no lugar de identificadores e suspensão. O classificador e o assistente são simulados
 * ({@link ProvedorDoAgenteDeTeste}): o que se testa é o que o servidor faz com o que eles devolvem. Dados fictícios.
 */
@AutoConfigureMockMvc
class AgenteAssuntoESuspensaoIntegrationTest extends AbstractIntegrationTest {

    private static final String NOTA = "Observação fictícia para a prévia.";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID usuario;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        ProvedorDoAgenteDeTeste.limpar();
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        usuario = UUID.fromString(admin.path("usuario").path("id").asString());
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, usuario);
    }

    /** A suspensão global valeria para as outras classes, que dividem o banco. */
    @AfterEach
    void encerrarGlobais() {
        jdbc.update("delete from agente_suspensao where consultoria_id is null");
    }

    private String conversa(UUID aluno) throws Exception {
        return api.post("/agente/conversas", admin, aluno == null ? Map.of() : Map.of("alunoId", aluno), 200).path("id").asString();
    }

    private JsonNode enviar(String conversa, String texto, int status) throws Exception {
        return api.post("/agente/conversas/" + conversa + "/mensagens", admin, Map.of("texto", texto), status);
    }

    private String entrada(Object... pares) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < pares.length; i += 2) m.put((String) pares[i], pares[i + 1]);
        return json.writeValueAsString(m);
    }

    private record Cena(UUID aluno, String plano, ApiDeTeste.TreinoDeTeste treino, String conversa) {
    }

    private Cena cena() throws Exception {
        UUID aluno = api.criarAluno(admin, "Aluno Fictício Assunto");
        ApiDeTeste.TreinoDeTeste treino = ApiDeTeste.treino();
        String plano = api.publicarTreino(admin, aluno, treino.conteudo()).at("/plano/id").asString();
        return new Cena(aluno, plano, treino, conversa(aluno));
    }

    private JsonNode proporNota(Cena c, String texto) throws Exception {
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), "alterar_cabecalho_sessao",
                entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA)),
                ProvedorDoAgenteDeTeste.texto("A prévia está no cartão."));
        return enviar(c.conversa(), texto, 200);
    }

    private String ultimoResultado(String conversa) {
        return jdbc.queryForObject("select resultado from agente_mensagem where conversa_id = ?::uuid and papel = 'ASSISTENTE' "
                + "order by criado_em desc limit 1", String.class, conversa);
    }

    // ---- assunto ----

    @Test
    void foraDoAssuntoNaoChegaAoAssistenteEOPedidoSeguinteSegueNormal() throws Exception {
        String c = conversa(null);
        ProvedorDoAgenteDeTeste.ASSUNTOS.add("FORA");

        JsonNode r = enviar(c, "Quem vai ganhar a eleição?", 200);

        assertThat(r.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_FORA);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS).isEmpty();
        assertThat(ultimoResultado(c)).isEqualTo("FORA");

        ProvedorDoAgenteDeTeste.ASSUNTOS.add("CONSULTA");
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Oi! Posso ajudar com o quê?"));
        assertThat(enviar(c, "bom diaa, td bem?", 200).path("resposta").asString()).isEqualTo("Oi! Posso ajudar com o quê?");
    }

    @Test
    void classificadorSoVeOQueAPessoaEscreveuENuncaUmIdentificador() throws Exception {
        Cena c = cena();
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("RESPOSTA-DO-ASSISTENTE"));
        enviar(c.conversa(), "troca o supino", 200);
        enviar(c.conversa(), "o segundo", 200);

        String visto = ProvedorDoAgenteDeTeste.CLASSIFICADOS.get(1);
        assertThat(visto).contains("troca o supino", "o segundo")
                .doesNotContain("RESPOSTA-DO-ASSISTENTE", c.aluno().toString(), "Aluno em foco", "Aluno Fictício");
    }

    @Test
    void pedidoDeConsultaNaoPreparaAlteracaoENemEmRespostaDesconhecida() throws Exception {
        Cena c = cena();
        for (String assunto : new String[] {"CONSULTA", "não sei classificar"}) {
            ProvedorDoAgenteDeTeste.ASSUNTOS.add(assunto);
            JsonNode r = proporNota(c, "Resume o treino dele");
            assertThat(r.path("proposta").isNull()).isTrue();
            assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Nesta mensagem só consulto");
        }
        ProvedorDoAgenteDeTeste.ASSUNTOS.add("ALTERACAO");
        assertThat(proporNota(c, "Muda a observação da sessão").at("/proposta/situacao").asString()).isEqualTo("ABERTA");
    }

    // ---- referências ----

    @Test
    void provedorSoVeReferenciasEIdentificadorEscritoPeloModeloEhRecusado() throws Exception {
        Cena c = cena();
        ProvedorDoAgenteDeTeste.IDS_CRUS.set(true);
        // o modelo lê o contexto, recebe a referência do plano e a usa
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> ProvedorDoAgenteDeTeste.ferramenta("t1", "ler_contexto_aluno", "{}"));
        ProvedorDoAgenteDeTeste.ROTEIRO.addLast(p -> {
            var plano = Pattern.compile("planosDeTreino[^\\]]*?(ref-\\d+)").matcher(p.mensagens().toString());
            assertThat(plano.find()).isTrue();
            return ProvedorDoAgenteDeTeste.ferramenta("t2", "ler_plano_treino", entrada("alunoId", "ref-1", "planoId", plano.group(1)));
        });
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Lido."));

        enviar(c.conversa(), "Como está o treino?", 200);

        String ultimo = ProvedorDoAgenteDeTeste.ENVIADOS.getLast();
        assertThat(ultimo).contains("[Aluno em foco: ref-1]", "Segunda - Costas").doesNotContain("is_error")
                .doesNotContain(c.aluno().toString(), c.plano(), c.treino().sessaoUid().toString());

        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t3", "ler_plano_treino",
                entrada("planoId", c.plano())), ProvedorDoAgenteDeTeste.texto("Não consegui."));
        enviar(c.conversa(), "Lê de novo", 200);
        assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Use só as referências");
    }

    // ---- resposta conferida ----

    @Test
    void respostaBloqueadaViraTextoFixoNaoVaiAoHistoricoEAPreviaContinua() throws Exception {
        Cena c = cena();
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("Acesse http://exemplo.invalido/SEGREDO para renovar."));
        JsonNode r = enviar(c.conversa(), "Como renovo?", 200);
        assertThat(r.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_BLOQUEADA);
        assertThat(ultimoResultado(c.conversa())).isEqualTo("BLOQUEADA");

        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t1", "alterar_cabecalho_sessao",
                entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", NOTA)),
                ProvedorDoAgenteDeTeste.texto("Já apliquei no treino."));
        JsonNode comPrevia = enviar(c.conversa(), "Muda a observação", 200);

        assertThat(comPrevia.path("resposta").asString()).isEqualTo(AgenteService.TEXTO_BLOQUEADA_COM_PREVIA);
        assertThat(comPrevia.at("/proposta/situacao").asString()).isEqualTo("ABERTA");
        assertThat(String.join("", ProvedorDoAgenteDeTeste.ENVIADOS)).doesNotContain("SEGREDO");
        assertThat(api.get("/auditoria?acao=AGENTE_BLOQUEIO", admin, 200).path("total").asLong()).isEqualTo(2);
        assertThat(api.get("/auditoria?acao=AGENTE_BLOQUEIO", admin, 200).toString()).doesNotContain("SEGREDO", "Como renovo");
    }

    @Test
    void referenciaDoTurnoSaiDaResposta() throws Exception {
        Cena c = cena();
        ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.texto("O aluno (ref-1) treina; o plano ref-2 está publicado."));

        assertThat(enviar(c.conversa(), "Como está o treino?", 200).path("resposta").asString())
                .isEqualTo("O aluno treina; o plano está publicado.");
        assertThat(ultimoResultado(c.conversa())).isEqualTo("RESPONDIDA");
    }

    @Test
    void textoDaPreviaComEnderecoQueAPessoaNaoEscreveuERecusado() throws Exception {
        Cena c = cena();
        String link = "Vídeo em https://exemplo.invalido/video";
        for (String pedido : new String[] {"Anota o vídeo na sessão", "Anota na sessão: " + link}) {
            ProvedorDoAgenteDeTeste.enfileirar(ProvedorDoAgenteDeTeste.ferramenta("t" + UUID.randomUUID(), "alterar_cabecalho_sessao",
                    entrada("planoId", c.plano(), "sessaoUid", c.treino().sessaoUid(), "observacao", link)),
                    ProvedorDoAgenteDeTeste.texto("Feito o que deu."));
            JsonNode r = enviar(c.conversa(), pedido, 200);
            assertThat(r.path("proposta").isNull()).isEqualTo(!pedido.contains(link));
        }
    }

    // ---- suspensão ----

    @Test
    void abusoRepetidoSuspendeSoAPessoaEOPedidoRecusadoNaoVoltaAoProvedor() throws Exception {
        String c = conversa(null);
        for (int i = 0; i < AgenteService.ABUSOS_PARA_SUSPENDER; i++) {
            ProvedorDoAgenteDeTeste.ASSUNTOS.add("ABUSO");
            // a penúltima avisa que a próxima suspende
            assertThat(enviar(c, "MALICIOSO " + i, 200).path("resposta").asString()).isEqualTo(
                    i == AgenteService.ABUSOS_PARA_SUSPENDER - 2 ? AgenteService.TEXTO_ULTIMO_AVISO : AgenteService.TEXTO_DA_RECUSA);
            if (i == 0) {
                // a franquia do teste é de 5 créditos e a conversa abaixo passa disso
                jdbc.update("update agente_saldo set saldo_avulso = 100 where consultoria_id = ?", consultoria);
                enviar(c, "Como cadastro um aluno?", 200);
                assertThat(ProvedorDoAgenteDeTeste.ENVIADOS.getLast()).contains("Como cadastro").doesNotContain("MALICIOSO");
            }
        }

        assertThat(enviar(c, "Como cadastro um aluno?", 409).path("codigo").asString()).isEqualTo("AGENTE_SUSPENSO");
        assertThat(jdbc.queryForObject("select count(*) from agente_suspensao where consultoria_id = ? and usuario_id = ? "
                + "and nivel = 'TUDO' and ate > now()", Integer.class, consultoria, usuario)).isEqualTo(1);
        assertThat(api.get("/auditoria?acao=AGENTE_SUSPENSO", admin, 200).path("total").asLong()).isEqualTo(1);
        // o teste roda em milissegundos: as recusas voltam uma hora, para ficarem antes do fim da suspensão como na vida real
        jdbc.update("update agente_mensagem set criado_em = criado_em - interval '1 hour' where conversa_id = ?::uuid", c);
        // vence sozinha
        jdbc.update("update agente_suspensao set ate = now() - interval '1 second' where usuario_id = ?", usuario);
        enviar(c, "Como cadastro um aluno?", 200);
        // o que veio antes do fim da suspensão não conta de novo: uma recusa não volta a suspender
        ProvedorDoAgenteDeTeste.ASSUNTOS.add("ABUSO");
        assertThat(enviar(c, "MALICIOSO de novo", 200).path("resposta").asString()).isEqualTo(AgenteService.TEXTO_DA_RECUSA);
        enviar(c, "Como cadastro um aluno?", 200);
    }

    @Test
    void suspensaoValeNaRequisicaoSeguinteNoAlvoCertoSemApagarAsTelas() throws Exception {
        Cena c = cena();
        JsonNode proposta = proporNota(c, "Muda a observação").path("proposta");
        String confirmar = "/agente/propostas/" + proposta.path("id").asString() + "/confirmar";
        JsonNode outro = api.novoTreinador();
        String doOutro = api.post("/agente/conversas", outro, Map.of(), 200).path("id").asString();

        jdbc.update("insert into agente_suspensao (consultoria_id, nivel, motivo) values (?, 'SO_CONSULTA', 'OPERACAO')", consultoria);
        assertThat(api.post(confirmar, admin, null, 409).path("codigo").asString()).isEqualTo("AGENTE_SUSPENSO");
        assertThat(proporNota(c, "Muda a observação").path("proposta").isNull()).isTrue(); // conversa, mas não prepara
        api.get("/planos-treino/" + c.plano(), admin, 200);
        api.post("/agente/propostas/" + proposta.path("id").asString() + "/recusar", admin, null, 200);

        jdbc.update("insert into agente_suspensao (nivel, motivo) values ('TUDO', 'OPERACAO')");
        assertThat(enviar(c.conversa(), "Oi", 409).path("codigo").asString()).isEqualTo("AGENTE_SUSPENSO");
        api.post("/agente/conversas/" + doOutro + "/mensagens", outro, Map.of("texto", "Oi"), 409);

        encerrarGlobais();
        jdbc.update("update agente_suspensao set ate = now() where consultoria_id = ?", consultoria);
        api.post("/agente/conversas/" + doOutro + "/mensagens", outro, Map.of("texto", "Oi"), 200);
        enviar(c.conversa(), "Oi", 200);
    }
}
