package br.com.treinos.api.auditoria;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Busca livre e nomes dos campos alterados em {@code GET /auditoria} (A6). Dados fictícios. */
@AutoConfigureMockMvc
class AuditoriaBuscaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;

    private ApiDeTeste api;
    private JsonNode admin;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
    }

    private List<String> acoes(String consulta, JsonNode quem) throws Exception {
        List<String> acoes = new ArrayList<>();
        api.get("/auditoria?" + consulta, quem, 200).path("itens").forEach(e -> acoes.add(e.path("acao").asString()));
        return acoes;
    }

    @Test
    void buscaSemCaixaNemAcentoNoResumoNoObjetoENaOrigemSomadaAosFiltros() throws Exception {
        JsonNode aluno = api.post("/alunos", admin, Map.of("nome", "Zélia Müller Fictícia"), 200);
        api.put("/alunos/" + aluno.path("id").asString(), admin,
                Map.of("nome", "Zélia Müller Fictícia", "telefone", "(11) 99999-0000", "versao", aluno.path("versao").asLong()), 200);

        // Objeto (nome do aluno): termo sem acento e em outra caixa casa o nome acentuado.
        assertThat(acoes("busca=zelia MULLER", admin)).contains("ALUNO_CRIADO", "ALUNO_ALTERADO");
        // Resumo, com acento digitado e sem ele.
        assertThat(acoes("busca=CADASTRO DO ALUNO", admin)).containsExactly("ALUNO_ALTERADO");
        assertThat(acoes("busca=editou", admin)).containsExactly("ALUNO_ALTERADO");
        // Soma (E) com os outros filtros; em branco é ignorada; termo sem resultado.
        assertThat(acoes("busca=zelia&acao=ALUNO_CRIADO", admin)).containsExactly("ALUNO_CRIADO");
        assertThat(acoes("busca=zelia&acaoExceto=ALUNO_CRIADO", admin)).containsExactly("ALUNO_ALTERADO");
        assertThat(acoes("busca=  ", admin)).isEqualTo(acoes("", admin));
        assertThat(acoes("busca=inexistente-xyz", admin)).isEmpty();
        // Coringas do LIKE não viram curinga.
        assertThat(acoes("busca=%", admin)).isEmpty();
        // Autor: o nome do usuário (criado por ApiDeTeste) e a origem do evento (sem User-Agent o evento não tem origem).
        String nomeAutor = jdbc.queryForObject("select nome from usuario where id = ?::uuid", String.class,
                admin.path("usuario").path("id").asString());
        assertThat(acoes("busca=" + nomeAutor.toUpperCase(java.util.Locale.ROOT).replace(" ", " "), admin)).contains("ALUNO_CRIADO");
        // Mais de 100 caracteres: 400 sem repetir o termo.
        String longo = "a".repeat(101);
        JsonNode recusa = api.get("/auditoria?busca=" + longo, admin, 400);
        assertThat(recusa.path("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        assertThat(recusa.toString()).doesNotContain(longo);
        api.get("/auditoria?busca=" + "a".repeat(100), admin, 200);
    }

    @Test
    void camposAlteradosSaoSoNomesESemVazarParaOutraConsultoria() throws Exception {
        JsonNode aluno = api.post("/alunos", admin, Map.of("nome", "Aluno Quimera"), 200);
        api.put("/alunos/" + aluno.path("id").asString(), admin, Map.of("nome", "Aluno Quimera", "telefone", "(11) 98888-7777",
                "objetivo", "Objetivo secreto fictício", "cpf", "529.982.247-25", "versao", aluno.path("versao").asLong()), 200);

        JsonNode itens = api.get("/auditoria?acao=ALUNO_ALTERADO", admin, 200).path("itens");
        assertThat(itens).hasSize(1);
        JsonNode campos = itens.get(0).path("camposAlterados");
        List<String> nomes = new ArrayList<>();
        campos.forEach(c -> nomes.add(c.asString()));
        assertThat(nomes).containsExactly("Telefone", "CPF", "Objetivo");
        // Nunca valor: nada do que foi enviado aparece na resposta da auditoria.
        assertThat(itens.toString()).doesNotContain("98888").doesNotContain("secreto").doesNotContain("529.982");
        assertThat(jdbc.queryForObject("select campos_alterados from auditoria where acao = 'ALUNO_ALTERADO' and entidade_id = ?::uuid",
                String.class, aluno.path("id").asString())).isEqualTo("Telefone,CPF,Objetivo");
        // Evento sem campos: ausente (nulo).
        assertThat(api.get("/auditoria?acao=ALUNO_CRIADO", admin, 200).path("itens").get(0).path("camposAlterados").isNull()).isTrue();

        // Outra consultoria: não acha por busca o que é desta, nem vê campos.
        JsonNode outro = api.novoTreinador();
        assertThat(acoes("busca=Quimera", outro)).isEmpty();
        assertThat(acoes("acao=ALUNO_ALTERADO", outro)).isEmpty();
        api.post("/alunos", outro, Map.of("nome", "Aluno Quimera"), 200);
        assertThat(acoes("busca=quimera", outro)).containsExactly("ALUNO_CRIADO");
        assertThat(acoes("busca=quimera", admin)).containsExactlyInAnyOrder("ALUNO_CRIADO", "ALUNO_ALTERADO");
    }
}
