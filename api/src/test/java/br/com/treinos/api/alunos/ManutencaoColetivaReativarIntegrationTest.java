package br.com.treinos.api.alunos;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code POST /alunos/lote/reativar} com o plano aplicado (o mesmo contexto do {@code PlanoAplicadoIntegrationTest}): reativa os
 * que cabem e devolve em {@code recusados} o anonimizado e quem ficou de fora pelo limite do plano ou do responsável. Dados fictícios.
 */
@AutoConfigureMockMvc
@TestPropertySource(properties = "treinos.plano.aplicar=true")
class ManutencaoColetivaReativarIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate banco;
    @Autowired private ContaLocalRepositorio contas;
    private ApiDeTeste api;
    private JsonNode admin;
    private UUID consultoria;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        consultoria = banco.queryForObject("select consultoria_id from usuario where id = ?::uuid", UUID.class,
                admin.path("usuario").path("id").asString());
    }

    private void limiteDeAlunos(long limite) {
        contas.gravarDireitos(new DireitosLocais(consultoria, UUID.randomUUID(), 1, "ATIVA", true, null, null, "PAGO", "Pago",
                Map.of("alunos_ativos", limite), List.of("MOBILIDADE", "PDF", "EQUIPE"), Instant.now()));
    }

    private UUID inativo(String nome) throws Exception {
        UUID id = api.criarAluno(admin, nome);
        api.patch("/alunos/" + id + "/situacao", admin, Map.of("ativo", false), 200);
        return id;
    }

    private boolean ativo(UUID aluno) {
        return banco.queryForObject("select ativo from aluno where id = ?", Boolean.class, aluno);
    }

    private int auditorias(UUID aluno) {
        return banco.queryForObject("select count(*) from auditoria where acao = 'ALUNO_SITUACAO' and entidade_id = ?",
                Integer.class, aluno);
    }

    @Test
    void reativaOsQueCabemNoPlanoERecusaOAnonimizadoEOsDeFora() throws Exception {
        List<UUID> inativos = new ArrayList<>();
        for (int i = 1; i <= 3; i++) inativos.add(inativo("Aluno Fictício Volta " + i));
        UUID anonimo = inativo("Aluno Fictício Anônimo");
        api.post("/alunos/" + anonimo + "/anonimizar", admin, Map.of("nomeConfirmado", "Aluno Fictício Anônimo"), 200);
        UUID jaAtivo = api.criarAluno(admin, "Aluno Fictício Já Ativo");
        limiteDeAlunos(3); // o já ativo ocupa uma: sobram duas

        List<UUID> pedido = new ArrayList<>(inativos);
        pedido.add(anonimo);
        pedido.add(jaAtivo);
        JsonNode r = api.post("/alunos/lote/reativar", admin, Map.of("alunoIds", pedido), 200);

        assertThat(r.path("selecionados").asInt()).isEqualTo(5);
        assertThat(r.path("alterados").asInt()).isEqualTo(2);
        assertThat(r.path("recusados")).hasSize(2);
        List<String> codigos = new ArrayList<>();
        r.path("recusados").forEach(x -> codigos.add(x.path("codigo").asString()));
        assertThat(codigos).containsExactlyInAnyOrder("ALUNO_ANONIMIZADO", "LIMITE_DO_PLANO");
        assertThat(r.toString()).doesNotContain("Fictício");
        // Os dois primeiros em ordem de id voltaram; o terceiro ficou de fora.
        // A ordem do Postgres (byte a byte) é a do texto; UUID.compareTo compara com sinal e diverge.
        List<UUID> emOrdem = inativos.stream().sorted(java.util.Comparator.comparing(UUID::toString)).toList();
        assertThat(ativo(emOrdem.get(0))).isTrue();
        assertThat(ativo(emOrdem.get(1))).isTrue();
        assertThat(ativo(emOrdem.get(2))).isFalse();
        assertThat(ativo(anonimo)).isFalse();
        assertThat(auditorias(emOrdem.get(0))).isEqualTo(2); // inativar e reativar
        assertThat(auditorias(emOrdem.get(2))).isEqualTo(1); // só o inativar
        assertThat(auditorias(jaAtivo)).isZero();

        // De novo: nada cabe mais, e quem já está ativo não é recusado.
        JsonNode de_novo = api.post("/alunos/lote/reativar", admin, Map.of("alunoIds", inativos), 200);
        assertThat(de_novo.path("alterados").asInt()).isZero();
        assertThat(de_novo.path("recusados")).hasSize(1);
        assertThat(de_novo.path("recusados").get(0).path("alunoId").asString()).isEqualTo(emOrdem.get(2).toString());
    }

    @Test
    void respeitaOLimiteDoResponsavel() throws Exception {
        UUID a = inativo("Aluno Fictício Responsável A");
        UUID b = inativo("Aluno Fictício Responsável B");
        banco.update("update usuario set limite_de_alunos = 1 where id = ?::uuid", admin.path("usuario").path("id").asString());

        JsonNode r = api.post("/alunos/lote/reativar", admin, Map.of("alunoIds", List.of(a, b)), 200);
        assertThat(r.path("alterados").asInt()).isEqualTo(1);
        assertThat(r.path("recusados")).hasSize(1);
        assertThat(r.path("recusados").get(0).path("codigo").asString()).isEqualTo(LimiteDoTreinador.CODIGO);
        assertThat(ativo(a) ^ ativo(b)).isTrue();
    }
}
