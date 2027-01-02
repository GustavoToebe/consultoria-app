package br.com.treinos.api.push;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.ciclo.CicloProperties;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.web.Fuso;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Lembrete diário de registro (V214): opt-in da aluna, quem recebe, um por dia, reconferência no envio, texto fixo e genérico e
 * isolamento entre consultorias. Expo de mentira; a rotina percorre o banco compartilhado, então só se afirma sobre o que o teste criou.
 */
@AutoConfigureMockMvc
class LembreteDiarioIntegrationTest extends AbstractIntegrationTest {

    private static final ExpoFalso EXPO = new ExpoFalso();
    private static final String SENTINELA_NOME = "Aluna Sentinela Lembrete";

    @DynamicPropertySource
    static void expoDeMentira(DynamicPropertyRegistry registry) {
        registry.add("treinos.push.expo-url", EXPO::url);
        registry.add("treinos.push.timeout-segundos", () -> "1");
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PushDoExpo job;
    @Autowired private LembreteDiario rotina;
    @Autowired private ConsultoriaRepository consultorias;
    @Autowired private ContaLocalRepositorio contas;
    @Autowired private AlunoRepository alunos;
    @Autowired private UsuarioRepository usuarios;
    @Autowired private PushRepositorio fila;
    @Autowired private PushProperties push;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private LocalDate hoje;
    private final List<Aluna> criadas = new ArrayList<>();

    private record Aluna(JsonNode treinador, JsonNode login, UUID alunoId, UUID usuarioId, UUID consultoriaId, String token) { }

    @BeforeEach
    void preparar() {
        EXPO.zerar();
        api = new ApiDeTeste(mvc, json);
        hoje = LocalDate.now(Fuso.BRASILIA);
    }

    @AfterEach
    void limpar() {
        criadas.forEach(a -> jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'TESTE' "
                + "where situacao = 'PENDENTE' and consultoria_id = ?", a.consultoriaId()));
    }

    /** Aluna fictícia com o acompanhamento ativo e um aparelho registrado; sem ligar o lembrete. */
    private Aluna aluna() throws Exception {
        JsonNode treinador = api.novoTreinador();
        UUID alunoId = api.criarAluno(treinador, SENTINELA_NOME);
        JsonNode login = api.convidarEEntrar(treinador, alunoId);
        UUID usuarioId = UUID.fromString(login.path("usuario").path("id").asString());
        UUID consultoriaId = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, usuarioId);
        jdbc.update("update aluno set sexo = 'FEMININO' where id = ?", alunoId);
        api.post("/aluno/ciclo/ativar", login, ApiDeTeste.ligarOCiclo("NADA"), 200);
        String token = "ExponentPushToken[" + UUID.randomUUID().toString().replace("-", "") + "]";
        api.put("/aluno/push-token", login, Map.of("token", token, "plataforma", "ANDROID"), 204);
        Aluna a = new Aluna(treinador, login, alunoId, usuarioId, consultoriaId, token);
        criadas.add(a);
        return a;
    }

    private JsonNode ligar(Aluna a, boolean ligado) throws Exception {
        return api.put("/aluno/preferencias-de-push", a.login(), Map.of("lembreteDiario", ligado), 200);
    }

    private void registrarODia(Aluna a) throws Exception {
        api.put("/aluno/ciclo/dias", a.login(), noDia(hoje, Map.of("id", UUID.randomUUID(), "colica", "LEVE")), 200);
    }

    private int envios(Aluna a, String situacao) {
        return jdbc.queryForObject("select count(*) from push_envio where consultoria_id = ? and usuario_id = ? "
                + "and tipo = 'LEMBRETE_DIARIO' and situacao = ?", Integer.class, a.consultoriaId(), a.usuarioId(), situacao);
    }

    private List<ExpoFalso.Chamada> chamadasPara(Aluna a) {
        return EXPO.chamadas().stream().filter(c -> c.corpo().contains(a.token())).toList();
    }

    @Test
    void soComOptInRecebeUmPorDiaComTextoFixoESemNada() throws Exception {
        Aluna a = aluna();
        JsonNode antes = api.get("/aluno/preferencias-de-push", a.login(), 200);
        assertThat(antes.path("lembreteDiario").asBoolean()).isFalse();
        assertThat(antes.path("lembreteDisponivel").asBoolean()).isTrue();
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isZero();

        assertThat(ligar(a, true).path("lembreteDiario").asBoolean()).isTrue();
        rotina.rodar(hoje);
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isEqualTo(1);

        job.rodar();
        assertThat(chamadasPara(a)).hasSize(1);
        JsonNode mensagem = json.readTree(chamadasPara(a).get(0).corpo()).get(0);
        assertThat(mensagem.path("title").asString()).isEqualTo("Lembrete diário");
        assertThat(mensagem.path("body").asString()).isEqualTo("Lembrete: registre seu dia no app");
        assertThat(mensagem.path("data").path("tipo").asString()).isEqualTo("registro");
        assertThat(mensagem.path("data").size()).isEqualTo(1);
        assertThat(chamadasPara(a).get(0).corpo()).doesNotContain(SENTINELA_NOME);
        assertThat(jdbc.queryForObject("select count(*) from notificacao where consultoria_id = ? and tipo = 'LEMBRETE_DIARIO'",
                Integer.class, a.consultoriaId())).isZero();

        // Já enviado hoje: o índice do PENDENTE não segura mais, o "um por dia" sim.
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isZero();
        assertThat(envios(a, "ENVIADO")).isEqualTo(1);
        // O de ontem não impede o de hoje.
        jdbc.update("update push_envio set criado_em = criado_em - interval '1 day' where consultoria_id = ?", a.consultoriaId());
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isEqualTo(1);
    }

    @Test
    void quemNaoRecebe() throws Exception {
        Aluna a = aluna();
        ligar(a, true);
        String[][] mudancas = {
            {"update aluno set sexo = 'OUTRO' where id = ?", "update aluno set sexo = 'FEMININO' where id = ?"},
            {"update aluno set ativo = false where id = ?", "update aluno set ativo = true where id = ?"},
            {"update aluno set anonimizado_em = now() where id = ?", "update aluno set anonimizado_em = null where id = ?"},
            {"update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'ATRASO' where id = ?",
                "update aluno set acesso_desativado_em = null, acesso_desativado_motivo = null where id = ?"},
        };
        for (String[] m : mudancas) {
            jdbc.update(m[0], a.alunoId());
            rotina.rodar(hoje);
            assertThat(envios(a, "PENDENTE")).as(m[0]).isZero();
            jdbc.update(m[1], a.alunoId());
        }

        api.delete("/aluno/push-token", a.login(), 204);
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).as("sem token").isZero();
        api.put("/aluno/push-token", a.login(), Map.of("token", a.token(), "plataforma", "ANDROID"), 204);

        ligar(a, false);
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).as("lembrete desligado").isZero();
        ligar(a, true);

        // Desligar o acompanhamento leva o opt-in: ligar de novo não traz o aviso de volta.
        api.post("/aluno/ciclo/desativar", a.login(), Map.of(), 200);
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).as("acompanhamento desligado").isZero();
        api.post("/aluno/ciclo/ativar", a.login(), ApiDeTeste.ligarOCiclo("NADA"), 200);
        assertThat(api.get("/aluno/preferencias-de-push", a.login(), 200).path("lembreteDiario").asBoolean()).isFalse();
        ligar(a, true);

        // Chave do acompanhamento desligada na plataforma.
        new LembreteDiario(consultorias, contas, alunos, usuarios, fila, push, new CicloProperties(false), transacoes).rodar(hoje);
        assertThat(envios(a, "PENDENTE")).as("chave desligada").isZero();

        // Teste vencido, ainda sem o bloqueio da Central: ela não consegue entrar, então não recebe.
        jdbc.update("""
                insert into direitos_locais (consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo,
                    plano_nome, vigente_ate, confirmado_em) values (?, ?, 1, 'TRIAL', true, 'TESTE', 'Teste', ?, now())""",
                a.consultoriaId(), UUID.randomUUID(), hoje.minusDays(1));
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).as("teste vencido").isZero();
        jdbc.update("delete from direitos_locais where consultoria_id = ?", a.consultoriaId());

        // Controle: desfeito tudo, ela recebe.
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isEqualTo(1);

        Aluna registrou = aluna();
        ligar(registrou, true);
        registrarODia(registrou);
        rotina.rodar(hoje);
        assertThat(envios(registrou, "PENDENTE")).isZero();
    }

    @Test
    void registrarODiaOuDesligarDepoisDaFilaCancelaSemApagarOToken() throws Exception {
        Aluna registrou = aluna();
        Aluna desligou = aluna();
        ligar(registrou, true);
        ligar(desligou, true);
        rotina.rodar(hoje);
        registrarODia(registrou);
        ligar(desligou, false);

        job.rodar();

        for (Aluna a : List.of(registrou, desligou)) {
            assertThat(envios(a, "CANCELADO")).isEqualTo(1);
            assertThat(chamadasPara(a)).isEmpty();
            assertThat(jdbc.queryForObject("select count(*) from push_token where consultoria_id = ?", Integer.class,
                    a.consultoriaId())).isEqualTo(1);
        }
    }

    @Test
    void envioDeOutroDiaECanceladoSemAvisar() throws Exception {
        Aluna a = aluna();
        ligar(a, true);
        rotina.rodar(hoje);
        UUID envio = jdbc.queryForObject("select id from push_envio where consultoria_id = ? and usuario_id = ?", UUID.class,
                a.consultoriaId(), a.usuarioId());
        assertThat(fila.lembreteAindaVale(a.consultoriaId(), a.usuarioId(), envio, hoje)).isTrue();
        // A fila atrasou e o dia virou: ela não registrou o dia novo, mas o envio era do anterior.
        assertThat(fila.lembreteAindaVale(a.consultoriaId(), a.usuarioId(), envio, hoje.plusDays(1))).isFalse();

        // No job: a data do envio difere da de agora. Para a frente, porque para trás a limpeza de 6 h o expiraria antes.
        jdbc.update("update push_envio set criado_em = criado_em + interval '1 day' where id = ?", envio);
        job.rodar();

        assertThat(envios(a, "CANCELADO")).isEqualTo(1);
        assertThat(chamadasPara(a)).isEmpty();
    }

    @Test
    void cadaConsultoriaComOSeuESoAAlunaMexeNaPreferencia() throws Exception {
        Aluna a = aluna();
        Aluna b = aluna();
        ligar(a, true);
        rotina.rodar(hoje);
        assertThat(envios(a, "PENDENTE")).isEqualTo(1);
        assertThat(envios(b, "PENDENTE")).isZero();
        assertThat(jdbc.queryForObject("select count(*) from push_envio where usuario_id = ? and consultoria_id <> ?",
                Integer.class, a.usuarioId(), a.consultoriaId())).isZero();
        assertThat(api.get("/aluno/preferencias-de-push", b.login(), 200).path("lembreteDiario").asBoolean()).isFalse();
        api.get("/aluno/preferencias-de-push", a.treinador(), 403);
        api.put("/aluno/preferencias-de-push", a.treinador(), Map.of("lembreteDiario", true), 403);
    }

    /** A data do registro vai no corpo, nunca no endereço (o endereço cai em log). */
    private static Map<String, Object> noDia(LocalDate data, Map<?, ?> corpo) {
        Map<String, Object> pedido = new java.util.HashMap<>();
        corpo.forEach((chave, valor) -> pedido.put((String) chave, valor));
        pedido.put("data", data.toString());
        return pedido;
    }
}
