package br.com.treinos.api.notificacoes;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.tenant.TenantContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Os avisos do sino que o membro pode desligar: quem recebe o que nasce no app (o responsável que pode ver, senão os
 * administradores), só no sino, escondido de quem não pode ver ou desligou. Os ganchos de cada evento têm o teste no fluxo deles.
 */
@AutoConfigureMockMvc
class AvisosDoSinoIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private AvisosParaAEquipe avisos;
    @Autowired private PlatformTransactionManager transacoes;

    private ApiDeTeste api;
    private JsonNode admin;
    private UUID adminId;
    private UUID consultoria;
    private UUID alunoId;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        adminId = id(admin);
        consultoria = jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class, adminId);
        alunoId = api.criarAluno(admin, "Aluno Fictício");
    }

    private static UUID id(JsonNode login) {
        return UUID.fromString(login.path("usuario").path("id").asString());
    }

    private JsonNode membro(Set<String> permissoes) throws Exception {
        String perfil = api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes), 200).path("id").asString();
        JsonNode convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfil), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private void avisar(Runnable aviso) {
        TransactionTemplate t = new TransactionTemplate(transacoes);
        TenantContext.executarComo(consultoria, () -> {
            t.executeWithoutResult(s -> aviso.run());
            return null;
        });
    }

    private List<UUID> quemRecebeu(String tipo) {
        return jdbc.queryForList("select usuario_id from notificacao where consultoria_id = ? and tipo = ?", UUID.class, consultoria, tipo);
    }

    private List<String> tiposDaLista(JsonNode login) throws Exception {
        List<String> tipos = new ArrayList<>();
        api.get("/notificacoes?limite=100", login, 200).path("itens").forEach(i -> tipos.add(i.path("tipo").asString()));
        return tipos;
    }

    private long naoLidas(JsonNode login) throws Exception {
        return api.get("/notificacoes/contagem", login, 200).path("naoLidas").asLong();
    }

    @Test
    void vaiAoResponsavelQuePodeVerESenaoAosAdministradores() throws Exception {
        JsonNode comContrato = membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "CONTRATO_LER"));
        JsonNode semContrato = membro(Set.of("ALUNO_LER"));

        jdbc.update("update aluno set responsavel_id = ? where id = ?", id(comContrato), alunoId);
        UUID contrato = UUID.randomUUID();
        avisar(() -> avisos.contratoAssinado(alunoId, contrato));
        avisar(() -> avisos.contratoAssinado(alunoId, contrato));
        assertThat(quemRecebeu("CONTRATO_ASSINADO")).containsExactly(id(comContrato));

        jdbc.update("delete from notificacao where consultoria_id = ?", consultoria);
        jdbc.update("update aluno set responsavel_id = ? where id = ?", id(semContrato), alunoId);
        avisar(() -> avisos.contratoAssinado(alunoId, UUID.randomUUID()));
        assertThat(quemRecebeu("CONTRATO_ASSINADO")).containsExactly(adminId);
        // Só no sino: nada entra na fila do push.
        assertThat(jdbc.queryForObject("select count(*) from push_envio where consultoria_id = ?", Integer.class, consultoria)).isZero();
        assertThat(jdbc.queryForObject("select texto from notificacao where consultoria_id = ?", String.class, consultoria))
                .doesNotContain("Fictício");

        // Outra consultoria não vê o aviso desta.
        assertThat(tiposDaLista(api.novoTreinador())).doesNotContain("CONTRATO_ASSINADO");
    }

    @Test
    void semPermissaoDeVerOAvisoSomeDaListaEDaContagem() throws Exception {
        JsonNode membro = membro(Set.of("ALUNO_LER"));
        long antes = naoLidas(membro);
        for (String tipo : List.of("ATRASO_AVISADO", "AUTOMACAO_RESPOSTA", "AUTOMACAO_REVISAR", "CONTRATO_ASSINADO", "COBRANCA_PAGA", "INSCRICAO_NOVA")) {
            gravar(id(membro), tipo);
        }
        assertThat(tiposDaLista(membro)).doesNotContain("ATRASO_AVISADO", "AUTOMACAO_RESPOSTA", "AUTOMACAO_REVISAR", "CONTRATO_ASSINADO",
                "COBRANCA_PAGA", "INSCRICAO_NOVA");
        assertThat(naoLidas(membro)).isEqualTo(antes);
    }

    @Test
    void cadaUmDesligaOSeuEOQueEstavaGravadoVoltaAoLigar() throws Exception {
        List<String> tipos = List.of("ATRASO_AVISADO", "AUTOMACAO_RESPOSTA", "CONTRATO_ASSINADO", "COBRANCA_PAGA", "INSCRICAO_NOVA", "INSCRICAO_PAGA");
        tipos.forEach(tipo -> gravar(adminId, tipo));
        gravar(adminId, "AUTOMACAO_REVISAR");
        long antes = naoLidas(admin);
        JsonNode colega = membro(Set.of("ALUNO_LER", "ALUNO_SENSIVEL_LER", "CONTRATO_LER"));
        gravar(id(colega), "CONTRATO_ASSINADO");

        assertThat(api.get("/notificacoes/preferencias", admin, 200).path("contrato").asBoolean()).isTrue();
        JsonNode salvo = api.put("/notificacoes/preferencias", admin, Map.of("contrato", false), 200);
        assertThat(salvo.path("contrato").asBoolean()).isFalse();
        assertThat(salvo.path("atraso").asBoolean()).isTrue();
        assertThat(tiposDaLista(admin)).doesNotContain("CONTRATO_ASSINADO").contains("COBRANCA_PAGA");
        assertThat(naoLidas(admin)).isEqualTo(antes - 1);
        // A preferência é de cada um: a do colega segue ligada.
        assertThat(tiposDaLista(colega)).contains("CONTRATO_ASSINADO");

        api.put("/notificacoes/preferencias", admin,
                Map.of("atraso", false, "mensagem", false, "cobrancaPaga", false, "interessado", false), 200);
        // "Mensagem" é a resposta do aluno: o aviso para revisar as Automações não tem interruptor.
        assertThat(tiposDaLista(admin)).doesNotContainAnyElementsOf(tipos).contains("AUTOMACAO_REVISAR");
        assertThat(naoLidas(admin)).isEqualTo(antes - tipos.size());

        api.put("/notificacoes/preferencias", admin,
                Map.of("atraso", true, "mensagem", true, "contrato", true, "cobrancaPaga", true, "interessado", true), 200);
        assertThat(naoLidas(admin)).isEqualTo(antes);
    }

    @Test
    void alunoNaoTemPreferenciaDoSinoDaEquipe() throws Exception {
        JsonNode aluno = api.convidarEEntrar(admin, alunoId);
        api.get("/notificacoes/preferencias", aluno, 403);
        api.put("/notificacoes/preferencias", aluno, Map.of("contrato", false), 403);
        api.get("/notificacoes/preferencias", null, 401);
    }

    private void gravar(UUID usuarioId, String tipo) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, destino, chave) "
                + "values (?, ?, ?, ?, 'Aviso', 'Texto fixo.', '/treinador/alunos', ?)", id, consultoria, usuarioId, tipo, "teste-" + id);
    }
}
