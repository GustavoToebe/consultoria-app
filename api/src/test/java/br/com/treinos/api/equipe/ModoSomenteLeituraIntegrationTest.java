package br.com.treinos.api.equipe;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Ergogenico;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.dieta.ConteudoDieta.Opcao;
import br.com.treinos.api.dieta.ConteudoDieta.Refeicao;
import br.com.treinos.api.receitas.Receita;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Modo somente leitura (docs/planos/modo-somente-leitura.md, seção 5 e D1 a D3): por papel, quem lê, edita e publica treino, dieta,
 * mobilidade e modelo de cada tipo; o 403 sem o {@code *_LER} igual para id existente, de outra consultoria e inventado; o 404 de outra
 * consultoria e de fora da trava igual ao do inexistente; e a exceção da trava (403 no plano de aluno próprio sem o {@code *_LER}, 404
 * nos outros). Perfis padrão reais (V013). Dados fictícios.
 */
@AutoConfigureMockMvc
class ModoSomenteLeituraIntegrationTest extends AbstractIntegrationTest {

    /** Plano do aluno: o caminho e as permissões que o editam e publicam (a mobilidade usa as do treino). */
    private enum TipoDePlano {
        TREINO("/planos-treino"), DIETA("/planos-dieta"), MOBILIDADE("/planos-mobilidade");

        final String caminho;

        TipoDePlano(String caminho) {
            this.caminho = caminho;
        }
    }

    /** O que cada papel pode além de ler (todos os padrão leem treino, dieta, mobilidade e modelos). */
    private record Papel(String nome, JsonNode login, Set<TipoDePlano> altera, Set<TipoDePlano> publica, boolean alteraModelo) {
    }

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    private ApiDeTeste api;
    private JsonNode admin;
    private UUID aluno;
    private Map<TipoDePlano, String> planos;
    private Map<Receita.Tipo, String> modelos;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        admin = api.novoTreinador();
        aluno = api.criarAluno(admin, "Aluno Fictício da Leitura");
        planos = publicarOsTres(admin, aluno);
        modelos = modelosDeCadaTipo();
    }

    @Test
    void cadaPapelLeTudoEEditaEPublicaSoOQueOPerfilPermite() throws Exception {
        var todos = Set.of(TipoDePlano.values());
        List<Papel> papeis = List.of(
                new Papel("Administrador", admin, todos, todos, true),
                new Papel("Treinador", membroDoPadrao("Treinador"), todos, todos, true),
                // D2: MODELO_ALTERAR vale para todo tipo, então a Nutricionista edita modelo de treino.
                new Papel("Nutricionista", membroDoPadrao("Nutricionista"), Set.of(TipoDePlano.DIETA), Set.of(TipoDePlano.DIETA), true),
                new Papel("Assistente", membroDoPadrao("Assistente"), Set.of(), Set.of(), false));
        for (Papel p : papeis) {
            for (TipoDePlano tipo : TipoDePlano.values()) {
                String base = tipo.caminho + "/" + planos.get(tipo);
                JsonNode detalhe = api.get(base, p.login(), 200);
                api.get(base + "/versoes/1", p.login(), 200);
                // Corpo válido (o que acabou de ler) para o 403 vir do @PreAuthorize, não da validação.
                JsonNode salvo = api.put(base + "/rascunho", p.login(), ApiDeTeste.rascunho(detalhe.at("/plano/titulo").asString(),
                        detalhe.path("rascunho"), detalhe.at("/plano/versao").asLong()), p.altera().contains(tipo) ? 200 : 403);
                long versao = p.altera().contains(tipo) ? salvo.at("/plano/versao").asLong() : detalhe.at("/plano/versao").asLong();
                api.post(base + "/publicar", p.login(), Map.of("versao", versao, "confirmarAvisos", true),
                        p.publica().contains(tipo) ? 200 : 403);
            }
            for (var modelo : modelos.entrySet()) {
                JsonNode lido = api.get("/receitas/" + modelo.getValue(), p.login(), 200);
                assertThat(lido.path("tipo").asString()).isEqualTo(modelo.getKey().name());
                api.put("/receitas/" + modelo.getValue() + "/conteudo", p.login(), Map.of("nome", lido.path("nome").asString(),
                        "conteudo", lido.path("conteudo"), "versao", lido.path("versao").asLong()), p.alteraModelo() ? 200 : 403);
            }
        }
        // A dieta lida por quem não tem ERGOGENICO_LER (Assistente e Nutricionista) vem sem os ergogênicos.
        String dieta = "/planos-dieta/" + planos.get(TipoDePlano.DIETA);
        assertThat(api.get(dieta, admin, 200).at("/rascunho/ergogenicos")).hasSize(1);
        assertThat(api.get(dieta, papeis.get(3).login(), 200).at("/rascunho/ergogenicos").isNull()).isTrue();
        assertThat(api.get(dieta + "/versoes/1", papeis.get(3).login(), 200).at("/conteudo/ergogenicos").isNull()).isTrue();
    }

    @Test
    void semOLerO403EIgualParaIdExistenteDeOutraConsultoriaEInventado() throws Exception {
        JsonNode semLer = membro(Set.of("ALUNO_LER"), false);
        JsonNode outra = api.novoTreinador();
        Map<TipoDePlano, String> daOutra = publicarOsTres(outra, api.criarAluno(outra, "Aluno Fictício da Outra"));
        String modeloDaOutra = modeloDe(outra, Receita.Tipo.PLANO_TREINO);
        for (TipoDePlano tipo : TipoDePlano.values()) {
            for (String sufixo : List.of("", "/versoes/1")) {
                String esperado = negado(api.get(tipo.caminho + "/" + UUID.randomUUID() + sufixo, semLer, 403));
                assertThat(negado(api.get(tipo.caminho + "/" + planos.get(tipo) + sufixo, semLer, 403))).isEqualTo(esperado);
                assertThat(negado(api.get(tipo.caminho + "/" + daOutra.get(tipo) + sufixo, semLer, 403))).isEqualTo(esperado);
            }
        }
        String esperado = negado(api.get("/receitas/" + UUID.randomUUID(), semLer, 403));
        for (String modelo : modelos.values()) {
            assertThat(negado(api.get("/receitas/" + modelo, semLer, 403))).isEqualTo(esperado);
        }
        assertThat(negado(api.get("/receitas/" + modeloDaOutra, semLer, 403))).isEqualTo(esperado);
    }

    @Test
    void outraConsultoriaRecebeO404DoIdInexistente() throws Exception {
        JsonNode outra = api.novoTreinador();
        for (TipoDePlano tipo : TipoDePlano.values()) {
            for (String sufixo : List.of("", "/versoes/1")) {
                assertThat(semRequestId(api.get(tipo.caminho + "/" + planos.get(tipo) + sufixo, outra, 404)))
                        .isEqualTo(semRequestId(api.get(tipo.caminho + "/" + UUID.randomUUID() + sufixo, outra, 404)));
            }
        }
        String inexistente = semRequestId(api.get("/receitas/" + UUID.randomUUID(), outra, 404));
        for (String modelo : modelos.values()) {
            assertThat(semRequestId(api.get("/receitas/" + modelo, outra, 404))).isEqualTo(inexistente);
        }
    }

    @Test
    void comATravaForaDosPropriosE404ESemOLerOProprioDa403() throws Exception {
        JsonNode outra = api.novoTreinador();
        Map<TipoDePlano, String> daOutra = publicarOsTres(outra, api.criarAluno(outra, "Aluno Fictício da Outra"));
        // Com o *_LER: plano de aluno de outro responsável e de outra consultoria = o 404 do inexistente.
        JsonNode leitorTravado = membro(Set.of("ALUNO_LER", "TREINO_LER", "DIETA_LER"), true);
        // Sem o *_LER (D3, exceção aceita): a trava roda antes do @PreAuthorize.
        JsonNode semLerTravado = membro(Set.of("ALUNO_LER"), true);
        Map<TipoDePlano, String> doProprio = publicarOsTres(admin, alunoDe(semLerTravado));
        for (JsonNode travado : List.of(leitorTravado, semLerTravado)) {
            for (TipoDePlano tipo : TipoDePlano.values()) {
                for (String sufixo : List.of("", "/versoes/1")) {
                    String inexistente = semRequestId(api.get(tipo.caminho + "/" + UUID.randomUUID() + sufixo, travado, 404));
                    assertThat(semRequestId(api.get(tipo.caminho + "/" + planos.get(tipo) + sufixo, travado, 404))).isEqualTo(inexistente);
                    assertThat(semRequestId(api.get(tipo.caminho + "/" + daOutra.get(tipo) + sufixo, travado, 404))).isEqualTo(inexistente);
                }
            }
        }
        for (TipoDePlano tipo : TipoDePlano.values()) {
            negado(api.get(tipo.caminho + "/" + doProprio.get(tipo), semLerTravado, 403));
            negado(api.get(tipo.caminho + "/" + doProprio.get(tipo) + "/versoes/1", semLerTravado, 403));
        }
        // O leitor travado lê o plano do próprio aluno.
        Map<TipoDePlano, String> doLeitor = publicarOsTres(admin, alunoDe(leitorTravado));
        for (TipoDePlano tipo : TipoDePlano.values()) {
            api.get(tipo.caminho + "/" + doLeitor.get(tipo), leitorTravado, 200);
        }
    }

    // ---- apoio ----

    private Map<TipoDePlano, String> publicarOsTres(JsonNode quem, UUID alunoId) throws Exception {
        String treino = api.publicarTreino(quem, alunoId, ApiDeTeste.treino().conteudo()).at("/plano/id").asString();
        String mobilidade = api.publicarMobilidade(quem, alunoId, ApiDeTeste.mobilidade().conteudo()).at("/plano/id").asString();
        JsonNode plano = api.post("/alunos/" + alunoId + "/planos-dieta", quem, Map.of("titulo", "Dieta fictícia"), 200);
        String dieta = plano.at("/plano/id").asString();
        JsonNode salvo = api.put("/planos-dieta/" + dieta + "/rascunho", quem,
                ApiDeTeste.rascunho("Dieta fictícia", dietaComErgogenico(), plano.at("/plano/versao").asLong()), 200);
        api.post("/planos-dieta/" + dieta + "/publicar", quem, Map.of("versao", salvo.at("/plano/versao").asLong(), "confirmarAvisos", true), 200);
        return Map.of(TipoDePlano.TREINO, treino, TipoDePlano.DIETA, dieta, TipoDePlano.MOBILIDADE, mobilidade);
    }

    private static ConteudoDieta dietaComErgogenico() {
        Ergogenico ergogenico = new Ergogenico(UUID.randomUUID(), "Item fictício", "Princípio fictício", "200 mg/ml", "Dose fictícia",
                "Horário fictício", "Observação fictícia", "Prescrição fictícia");
        return dieta(List.of(ergogenico));
    }

    private static ConteudoDieta dieta(List<Ergogenico> ergogenicos) {
        Item arroz = new Item(UUID.randomUUID(), UUID.randomUUID(), "Arroz branco cozido", new BigDecimal("150"), "g",
                new BigDecimal("191.7"), BigDecimal.ONE, BigDecimal.TEN, BigDecimal.ZERO, false);
        return new ConteudoDieta(null, null, null, List.of(new Refeicao(UUID.randomUUID(), "Almoço", "12:00", null,
                List.of(new Opcao(UUID.randomUUID(), "A", List.of(arroz))))), List.of(), null, List.of(), ergogenicos);
    }

    /** Os tipos sem modelo padrão: criados com um conteúdo mínimo. */
    private static Map<Receita.Tipo, Object> semPadrao() {
        return Map.of(Receita.Tipo.REFEICAO, dieta(List.of()), Receita.Tipo.PASTA_PLANO, Map.of("planos", List.of(
                Map.of("titulo", "Semana fictícia", "treino", ApiDeTeste.treino().conteudo()),
                Map.of("titulo", "Dieta fictícia", "dieta", dieta(List.of())))));
    }

    /** Um modelo próprio (origem CONSULTORIA) de cada tipo: a cópia do primeiro padrão daquele tipo, ou um criado. */
    private Map<Receita.Tipo, String> modelosDeCadaTipo() throws Exception {
        Map<Receita.Tipo, String> porTipo = new java.util.EnumMap<>(Receita.Tipo.class);
        for (Receita.Tipo tipo : Receita.Tipo.values()) {
            porTipo.put(tipo, modeloDe(admin, tipo));
        }
        return porTipo;
    }

    private String modeloDe(JsonNode quem, Receita.Tipo tipo) throws Exception {
        JsonNode padroes = api.get("/receitas?tipo=" + tipo, quem, 200);
        if (padroes.isEmpty() && semPadrao().containsKey(tipo)) {
            return api.post("/receitas", quem, Map.of("tipo", tipo, "nome", "Modelo fictício " + tipo, "conteudo", semPadrao().get(tipo)), 200)
                    .path("id").asString();
        }
        assertThat(padroes).as("modelo padrão do tipo %s", tipo).isNotEmpty();
        return api.post("/receitas/" + padroes.get(0).path("id").asString() + "/duplicar", quem, null, 200).path("id").asString();
    }

    private JsonNode membroDoPadrao(String perfil) throws Exception {
        for (JsonNode p : api.get("/perfis", admin, 200)) {
            if (p.path("nome").asString().equals(perfil)) return membro(p.path("id").asString());
        }
        throw new AssertionError("Perfil padrão ausente: " + perfil);
    }

    private JsonNode membro(Set<String> permissoes, boolean trava) throws Exception {
        return membro(api.post("/perfis", admin, Map.of("nome", "Perfil " + UUID.randomUUID(), "permissoes", permissoes,
                "soAlunosProprios", trava), 200).path("id").asString());
    }

    private JsonNode membro(String perfilId) throws Exception {
        var convite = api.post("/usuarios/convites", admin, Map.of("nome", "Membro fictício", "email", ApiDeTeste.emailUnico("membro"),
                "perfilId", perfilId), 200);
        return api.post("/publico/convites-equipe/aceitar", null, Map.of("codigo", convite.path("codigo").asString(), "senha", ApiDeTeste.SENHA), 200);
    }

    private UUID alunoDe(JsonNode responsavel) throws Exception {
        return UUID.fromString(api.post("/alunos", admin, Map.of("nome", "Aluno Fictício Próprio",
                "responsavelId", responsavel.path("usuario").path("id").asString()), 200).path("id").asString());
    }

    /** O 403 do @PreAuthorize: código PERMISSAO_NEGADA; devolve o corpo sem o id da requisição. */
    private static String negado(JsonNode erro) {
        assertThat(erro.path("codigo").asString()).isEqualTo("PERMISSAO_NEGADA");
        return semRequestId(erro);
    }

    /** O corpo do erro sem o id da requisição (o resto, código e mensagem, tem de ser igual). */
    private static String semRequestId(JsonNode erro) {
        return erro.path("codigo").asString() + "|" + erro.path("message").asString() + "|" + erro.path("status").asString();
    }
}
