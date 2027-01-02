package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.numerospublicos.NumerosPublicosRepositorio.Numeros;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** O banco é da suíte inteira, então as contas são pela diferença entre antes e depois, direto no repositório (sem o cache). */
@AutoConfigureMockMvc
class NumerosPublicosIntegrationTest extends AbstractIntegrationTest {

    private static final String ROTA = "/publico/numeros";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private NumerosPublicosRepositorio repositorio;

    @Test
    void contaSoAtivosDeConsultoriaComPlanoLiberado() {
        Numeros antes = repositorio.contar(List.of());

        UUID ativa = consultoria("ATIVA", true);
        treinador(ativa, email(), true, false);
        String emDuas = email();
        treinador(ativa, emDuas, true, false);
        treinador(ativa, email(), false, false); // membro desativado
        treinador(ativa, email(), true, true); // técnico do suporte
        aluno(ativa, true, null);
        aluno(ativa, false, null); // inativo
        aluno(ativa, true, "anonimizado_em");
        aluno(ativa, true, "acesso_desativado_em");
        aluno(ativa, true, "prazo_vencido");

        UUID atrasada = consultoria("INADIMPLENTE", true);
        treinador(atrasada, emDuas.toUpperCase(java.util.Locale.ROOT), true, false); // mesma pessoa: uma vez só
        aluno(atrasada, true, null);

        for (UUID fora : List.of(consultoria("TRIAL", true), consultoria("BLOQUEADA", true), consultoria("CANCELADA", true),
                consultoria("ATIVA", false), consultoria(null, true))) {
            treinador(fora, email(), true, false);
            aluno(fora, true, null);
        }
        UUID demonstracao = consultoria("ATIVA", true);
        treinador(demonstracao, UUID.randomUUID() + "@demo.local", true, false);
        aluno(demonstracao, true, null);

        assertThat(repositorio.contar(List.of())).isEqualTo(new Numeros(antes.treinadores() + 2, antes.alunos() + 2));
        // A lista de exclusão tira a consultoria inteira; a pessoa que está em outra contada continua.
        assertThat(repositorio.contar(List.of(ativa, UUID.randomUUID())))
                .isEqualTo(new Numeros(antes.treinadores() + 1, antes.alunos() + 1));
    }

    @Test
    void respondeSoOsDoisNumerosSemLoginEComCache() throws Exception {
        JsonNode primeira = consultar();
        assertThat(primeira.propertyNames()).containsExactlyInAnyOrder("treinadores", "alunos");
        assertThat(primeira.path("treinadores").isInt()).isTrue();
        aluno(consultoria("ATIVA", true), true, null);
        assertThat(consultar()).isEqualTo(primeira);
    }

    @Test
    void soOWwwGanhaCorsESemCredencial() throws Exception {
        MvcResult www = mvc.perform(get(ROTA).header("Origin", "https://www.overtraining.app")).andExpect(status().isOk()).andReturn();
        assertThat(www.getResponse().getHeader("Access-Control-Allow-Origin")).isEqualTo("https://www.overtraining.app");
        assertThat(www.getResponse().getHeader("Access-Control-Allow-Credentials")).isNull();
        MvcResult alheio = mvc.perform(get(ROTA).header("Origin", "https://site-alheio.example")).andReturn();
        assertThat(alheio.getResponse().getHeader("Access-Control-Allow-Origin")).isNull();
    }

    private JsonNode consultar() throws Exception {
        MvcResult r = mvc.perform(get(ROTA)).andExpect(status().isOk()).andReturn();
        return json.readTree(r.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private static String email() {
        return UUID.randomUUID() + "@numeros.test";
    }

    private UUID consultoria(String situacao, boolean liberado) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into consultoria(id, nome, slug) values (?, 'Fictícia', ?)", id, "numeros-" + id);
        if (situacao != null) {
            jdbc.update("insert into direitos_locais(consultoria_id, contratacao_id, versao, situacao, acesso_liberado, plano_codigo, "
                    + "plano_nome, confirmado_em) values (?, ?, 1, ?, ?, 'PROFISSIONAL', 'Profissional', now())",
                    id, UUID.randomUUID(), situacao, liberado);
        }
        return id;
    }

    private void treinador(UUID consultoriaId, String email, boolean ativo, boolean tecnico) {
        jdbc.update("insert into usuario(id, consultoria_id, email, nome, senha_hash, papel, ativo, tecnico, perfil_id) "
                        + "values (?, ?, ?, 'Fictício', ?, 'TREINADOR', ?, ?, (select id from perfil where consultoria_id = ? limit 1))",
                UUID.randomUUID(), consultoriaId, email, tecnico ? null : "{noop}x", ativo, tecnico, consultoriaId);
    }

    private void aluno(UUID consultoriaId, boolean ativo, String marca) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into aluno(id, consultoria_id, nome, ativo) values (?, ?, 'Fictício', ?)", id, consultoriaId, ativo);
        if ("anonimizado_em".equals(marca)) {
            jdbc.update("update aluno set anonimizado_em = now() where id = ?", id);
        } else if ("acesso_desativado_em".equals(marca)) {
            jdbc.update("update aluno set acesso_desativado_em = now(), acesso_desativado_motivo = 'MANUAL' where id = ?", id);
        } else if ("prazo_vencido".equals(marca)) {
            jdbc.update("update aluno set acesso_ate = current_date - 2, acesso_definido_em = now(), acesso_origem = 'TESTE' where id = ?", id);
        }
    }
}
