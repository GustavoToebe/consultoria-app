package br.com.treinos.api.biblioteca;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.receitas.SemanasPadrao;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Locale;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Seção 15.1, item 7 (links de vídeo), mais biblioteca, catálogo e receitas padrão. */
@AutoConfigureMockMvc
class BibliotecaIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JsonMapper json;

    private ApiDeTeste api;
    private JsonNode treinador;

    @BeforeEach
    void preparar() throws Exception {
        api = new ApiDeTeste(mvc, json);
        treinador = api.novoTreinador();
        // A biblioteca nova já traz os cardios padrão (CardiosPadrao, V128); estes testes contam a partir dela vazia.
        for (JsonNode e : api.get("/exercicios", treinador, 200)) api.delete("/exercicios/" + e.get("id").asString(), treinador, 204);
    }

    @Test
    void criacaoNaMontagemPreservaCaloriasEEncontraSoNaPropriaBiblioteca() throws Exception {
        var dados = Map.of("nome", "Pera teste montagem", "baseQuantidade", 100, "baseUnidade", "g",
                "kcal", 85, "proteina", 1, "carboidrato", 10, "gordura", 0, "grupo", "Frutas");
        var alimento = api.post("/alimentos?criadoNaMontagem=true&estadoPreparo=CRU", treinador, dados, 200);
        assertThat(alimento.get("kcal").asInt()).isEqualTo(85);
        assertThat(alimento.get("estadoPreparo").asString()).isEqualTo("CRU");
        assertThat(alimento.get("criadoNaMontagem").asBoolean()).isTrue();

        var achados = api.get("/alimentos/similares?nome=Pera teste montagem", treinador, 200);
        assertThat(achados.get(0).get("id").asString()).isEqualTo(alimento.get("id").asString());
        var outra = api.novoTreinador();
        assertThat(api.get("/alimentos/similares?nome=Pera teste montagem", outra, 200).valueStream())
                .noneMatch(a -> a.get("id").asString().equals(alimento.get("id").asString()));

        var editado = api.put("/alimentos/" + alimento.get("id").asString(), treinador, dados, 200);
        assertThat(editado.get("criadoNaMontagem").asBoolean()).isFalse();
        assertThat(editado.get("kcal").asInt()).isEqualTo(44);
    }

    @Test
    void sugestoesDeExercicioRespeitamModalidade() throws Exception {
        var e = api.post("/exercicios?criadoNaMontagem=true&finalidade=MUSCULACAO",
                treinador, exercicio("Supino teste montagem", null), 200);
        assertThat(e.get("criadoNaMontagem").asBoolean()).isTrue();
        assertThat(e.get("finalidade").asString()).isEqualTo("MUSCULACAO");
        assertThat(api.get("/exercicios/similares?nome=Supino teste montagem&cardio=false", treinador, 200)).hasSize(1);
        assertThat(api.get("/exercicios/similares?nome=Supino teste montagem&cardio=true", treinador, 200)).isEmpty();
    }

    @Test
    void alunoNaoConsultaSugestoesNemCriaNaBiblioteca() throws Exception {
        var aluno = api.convidarEEntrar(treinador, api.criarAluno(treinador, "Aluno fictício da montagem"));
        api.get("/exercicios/similares?nome=Supino", aluno, 403);
        api.get("/alimentos/similares?nome=Pera", aluno, 403);
        api.post("/exercicios?criadoNaMontagem=true", aluno, exercicio("Supino fictício", null), 403);
        api.post("/alimentos?criadoNaMontagem=true", aluno, Map.of("nome", "Pera fictícia", "baseUnidade", "g",
                "baseQuantidade", 100), 403);
    }

    @Test
    void linkDeVideoSoHttpsDoYoutube() throws Exception {
        api.post("/exercicios", treinador, exercicio("Com javascript", "javascript:alert(1)"), 400);
        api.post("/exercicios", treinador, exercicio("Com data", "data:text/html,oi"), 400);
        api.post("/exercicios", treinador, exercicio("Outro host", "https://evil.example.com/watch?v=1"), 400);
        api.post("/exercicios", treinador, exercicio("Http simples", "http://www.youtube.com/watch?v=1"), 400);
        api.post("/exercicios", treinador, exercicio("Com usuário", "https://x@youtube.com/watch?v=1"), 400);
        JsonNode ok = api.post("/exercicios", treinador, exercicio("Com vídeo", "https://youtu.be/abc"), 200);
        assertThat(ok.get("videoUrl").asString()).isEqualTo("https://youtu.be/abc");
    }

    @Test
    void nomeRepetidoInativarEBusca() throws Exception {
        JsonNode e = api.post("/exercicios", treinador, exercicio("Supino Teste", null), 200);
        assertThat(api.post("/exercicios", treinador, exercicio("supino teste", null), 409).get("codigo").asString())
                .isEqualTo("NOME_EM_USO");
        assertThat(api.get("/exercicios?busca=SUPINO", treinador, 200)).hasSize(1);
        assertThat(api.get("/exercicios?busca=%25", treinador, 200)).isEmpty();
        api.delete("/exercicios/" + e.get("id").asString(), treinador, 204);
        assertThat(api.get("/exercicios", treinador, 200)).isEmpty();
        // Inativado libera o nome.
        api.post("/exercicios", treinador, exercicio("Supino Teste", null), 200);
    }

    @Test
    void importarDoCatalogoIgnoraOQueJaExiste() throws Exception {
        JsonNode catalogo = api.get("/catalogo/exercicios?busca=remada&limite=6", treinador, 200).get("itens");
        assertThat(catalogo.size()).isEqualTo(6);
        List<String> ids = catalogo.valueStream().map(c -> c.get("id").asString()).toList();
        JsonNode primeiro = api.post("/exercicios/importar-catalogo", treinador, Map.of("ids", ids), 200);
        assertThat(primeiro.get("importados").asInt()).isEqualTo(ids.size());
        JsonNode segundo = api.post("/exercicios/importar-catalogo", treinador, Map.of("ids", ids), 200);
        assertThat(segundo.get("importados").asInt()).isZero();
        assertThat(segundo.get("ignorados").asInt()).isEqualTo(ids.size());

        JsonNode alimentos = api.get("/catalogo/alimentos?busca=arroz", treinador, 200).get("itens");
        assertThat(alimentos.size()).isGreaterThanOrEqualTo(6);
        // A busca também devolve preparações do Batel Grill, que vêm antes na ordem alfabética.
        JsonNode taco = alimentos.valueStream()
                .filter(a -> "Arroz, tipo 1, cozido".equals(a.get("nome").asString()))
                .findFirst()
                .orElseThrow();
        assertThat(taco.get("fonte").asString()).contains("TACO");
        JsonNode biblioteca = api.get("/alimentos", treinador, 200);
        assertThat(biblioteca.valueStream().filter(a -> "Arroz, tipo 1, cozido".equals(a.get("nome").asString())))
                .hasSize(1);
        JsonNode deNovo = api.post("/alimentos/importar-catalogo", treinador,
                Map.of("ids", List.of(taco.get("id").asString())), 200);
        assertThat(deNovo.get("importados").asInt()).isZero();
        assertThat(deNovo.get("ignorados").asInt()).isEqualTo(1);
        assertThat(api.get("/alimentos", treinador, 200)).hasSize(biblioteca.size());
    }

    @Test
    void buscaDoCatalogoIgnoraAcentoEMostraOTotal() throws Exception {
        JsonNode feijao = api.get("/catalogo/alimentos?busca=feijao&limite=5", treinador, 200);
        assertThat(feijao.get("itens")).hasSize(5);
        assertThat(feijao.get("total").asInt()).isGreaterThan(5);
        assertThat(feijao.get("itens").valueStream().map(a -> a.get("nome").asString()))
                .allMatch(n -> n.toLowerCase(Locale.ROOT).contains("feij"));
        // Com ou sem acento, maiúsculas ou espaços sobrando: mesmo resultado.
        assertThat(api.get("/catalogo/alimentos?busca= FEIJÃO ", treinador, 200).get("total").asInt())
                .isEqualTo(api.get("/catalogo/alimentos?busca=feijao", treinador, 200).get("total").asInt());
        assertThat(api.get("/catalogo/exercicios?busca=triceps", treinador, 200).get("total").asInt())
                .isEqualTo(api.get("/catalogo/exercicios?busca=tríceps", treinador, 200).get("total").asInt())
                .isGreaterThan(5);
        // Curinga digitado é texto, não padrão; limite fora da faixa vira o mínimo/máximo.
        assertThat(api.get("/catalogo/alimentos?busca=%25", treinador, 200).get("total").asInt()).isZero();
        assertThat(api.get("/catalogo/alimentos?limite=0", treinador, 200).get("itens")).hasSize(1);
        assertThat(api.get("/catalogo/alimentos?limite=5000", treinador, 200).get("itens")).hasSize(200);
        assertThat(api.get("/catalogo/alimentos", treinador, 200).get("itens")).hasSize(50);
    }

    @Test
    void catalogoFiltraPorGrupoEExpoeFonteETracos() throws Exception {
        JsonNode grupos = api.get("/catalogo/alimentos/grupos", treinador, 200);
        assertThat(grupos.valueStream().map(JsonNode::asString)).contains("Cereais e derivados", "Carnes e derivados");
        JsonNode cereais = api.get("/catalogo/alimentos?grupo=Cereais e derivados&limite=200", treinador, 200);
        assertThat(cereais.get("itens").valueStream().map(a -> a.get("grupo").asString()))
                .containsOnly("Cereais e derivados");
        JsonNode arroz = api.get("/catalogo/alimentos?busca=arroz&grupo=Cereais e derivados", treinador, 200);
        assertThat(arroz.get("total").asInt()).isLessThanOrEqualTo(cereais.get("total").asInt());
        assertThat(api.get("/catalogo/alimentos?grupo=Inexistente", treinador, 200).get("total").asInt()).isZero();

        // Vários grupos valem "ou": o total é a soma dos totais de cada um; vazio não filtra; vírgula no nome não separa.
        int carnes = api.get("/catalogo/alimentos?grupo=Carnes e derivados&limite=1", treinador, 200).get("total").asInt();
        assertThat(api.get("/catalogo/alimentos?grupo=Cereais e derivados&grupo=Carnes e derivados&grupo=Carnes e derivados&limite=1",
                treinador, 200).get("total").asInt()).isEqualTo(cereais.get("total").asInt() + carnes);
        assertThat(api.get("/catalogo/alimentos?grupo=&limite=1", treinador, 200).get("total").asInt())
                .isEqualTo(api.get("/catalogo/alimentos?limite=1", treinador, 200).get("total").asInt());
        JsonNode verduras = api.get("/catalogo/alimentos?grupo=Verduras, hortaliças e derivados&limite=200", treinador, 200);
        assertThat(verduras.get("total").asInt()).isGreaterThan(0);
        assertThat(verduras.get("itens").valueStream().map(a -> a.get("grupo").asString()))
                .containsOnly("Verduras, hortaliças e derivados");
        String muitos = "?" + java.util.stream.IntStream.rangeClosed(1, 51).mapToObj(i -> "grupo=g" + i)
                .collect(java.util.stream.Collectors.joining("&"));
        api.get("/catalogo/alimentos" + muitos, treinador, 400);

        JsonNode comTraco = api.get("/catalogo/alimentos?busca=cerveja&limite=200", treinador, 200).get("itens");
        assertThat(comTraco.valueStream().anyMatch(a -> a.get("tracos").size() > 0)).isTrue();
        assertThat(comTraco.get(0).get("codigoFonte").asString()).isNotBlank();

        assertThat(api.get("/catalogo/exercicios/grupos", treinador, 200).valueStream().map(JsonNode::asString))
                .contains("Peito", "Costas", "Quadríceps");
        JsonNode peito = api.get("/catalogo/exercicios?grupo=Peito&modalidade=MAQUINA&limite=200", treinador, 200);
        int costas = api.get("/catalogo/exercicios?grupo=Costas&limite=1", treinador, 200).get("total").asInt();
        assertThat(api.get("/catalogo/exercicios?grupo=Peito&grupo=Costas&limite=1", treinador, 200).get("total").asInt())
                .isEqualTo(api.get("/catalogo/exercicios?grupo=Peito&limite=1", treinador, 200).get("total").asInt() + costas);
        assertThat(peito.get("total").asInt()).isGreaterThan(0);
        assertThat(peito.get("itens").valueStream().map(e -> e.get("modalidade").asString()))
                .containsOnly("MAQUINA");
        JsonNode agachamento = api.get("/catalogo/exercicios?busca=agachamento bulgaro", treinador, 200).get("itens");
        assertThat(agachamento.size()).isGreaterThan(0);
        assertThat(agachamento.get(0).get("instrucoes").asString()).isNotBlank();
        assertThat(agachamento.get(0).get("fonte").asString()).contains("exercicios-bd-ptbr");
    }

    /**
     * "Já na biblioteca" (24/11): cada item diz se a consultoria já tem um ativo com o mesmo nome (a regra da importação)
     * e o filtro {@code naBiblioteca} vale antes do limite; a biblioteca de outra consultoria não conta.
     */
    @Test
    void catalogoMarcaEFiltraOQueJaEstaNaBibliotecaSoDaPropriaConsultoria() throws Exception {
        String busca = "/catalogo/exercicios?busca=remada&limite=200";
        JsonNode antes = api.get(busca, treinador, 200);
        int total = antes.get("total").asInt();
        long jaTinha = antes.get("itens").valueStream().filter(e -> e.get("naBiblioteca").asBoolean()).count();
        JsonNode alvo = antes.get("itens").valueStream().filter(e -> !e.get("naBiblioteca").asBoolean()).findFirst().orElseThrow();
        String id = alvo.get("id").asString();
        api.post("/exercicios/importar-catalogo", treinador, Map.of("ids", List.of(id)), 200);

        JsonNode depois = api.get(busca, treinador, 200);
        assertThat(depois.get("itens").valueStream().filter(e -> id.equals(e.get("id").asString())).findFirst().orElseThrow()
                .get("naBiblioteca").asBoolean()).isTrue();
        JsonNode jaTem = api.get(busca + "&naBiblioteca=true", treinador, 200);
        JsonNode falta = api.get(busca + "&naBiblioteca=false", treinador, 200);
        assertThat(jaTem.get("total").asInt()).isEqualTo((int) jaTinha + 1);
        assertThat(jaTem.get("total").asInt() + falta.get("total").asInt()).isEqualTo(total);
        assertThat(jaTem.get("itens").valueStream().map(e -> e.get("naBiblioteca").asBoolean())).containsOnly(true);
        assertThat(falta.get("itens").valueStream().map(e -> e.get("id").asString())).doesNotContain(id);

        // Outra consultoria: o que a primeira importou não aparece como dela.
        JsonNode outro = api.novoTreinador();
        assertThat(api.get(busca + "&naBiblioteca=true", outro, 200).get("total").asInt()).isEqualTo((int) jaTinha);
        assertThat(api.get(busca, outro, 200).get("itens").valueStream().filter(e -> id.equals(e.get("id").asString()))
                .findFirst().orElseThrow().get("naBiblioteca").asBoolean()).isFalse();

        // Alimentos: a mesma regra (o comum; suplemento com o mesmo nome não conta).
        JsonNode arroz = api.get("/catalogo/alimentos?busca=arroz&limite=200", treinador, 200);
        JsonNode umArroz = arroz.get("itens").valueStream().filter(a -> !a.get("naBiblioteca").asBoolean()).findFirst().orElseThrow();
        int arrozJaTem = api.get("/catalogo/alimentos?busca=arroz&naBiblioteca=true&limite=1", treinador, 200).get("total").asInt();
        api.post("/alimentos/importar-catalogo", treinador, Map.of("ids", List.of(umArroz.get("id").asString())), 200);
        assertThat(api.get("/catalogo/alimentos?busca=arroz&naBiblioteca=true&limite=1", treinador, 200).get("total").asInt())
                .isEqualTo(arrozJaTem + 1);
        assertThat(api.get("/catalogo/alimentos?busca=arroz&naBiblioteca=false&limite=1", treinador, 200).get("total").asInt())
                .isEqualTo(arroz.get("total").asInt() - arrozJaTem - 1);
        // Unidade (repetível, "ou"): g e ml somam o catálogo inteiro (o Batel tem preparações em ml).
        int g = api.get("/catalogo/alimentos?unidade=g&limite=1", treinador, 200).get("total").asInt();
        int ml = api.get("/catalogo/alimentos?unidade=ml&limite=1", treinador, 200).get("total").asInt();
        assertThat(ml).isPositive();
        assertThat(api.get("/catalogo/alimentos?unidade=g&unidade=ml&limite=1", treinador, 200).get("total").asInt()).isEqualTo(g + ml)
                .isEqualTo(api.get("/catalogo/alimentos?limite=1", treinador, 200).get("total").asInt());
    }

    /** Modalidade repetível ("ou", fora do enum = 400) e imagem (com ou sem foto) antes do limite. */
    @Test
    void catalogoDeExerciciosFiltraModalidadesEImagem() throws Exception {
        int maquina = api.get("/catalogo/exercicios?modalidade=MAQUINA&limite=1", treinador, 200).get("total").asInt();
        int livre = api.get("/catalogo/exercicios?modalidade=LIVRE&limite=1", treinador, 200).get("total").asInt();
        assertThat(maquina).isPositive();
        assertThat(api.get("/catalogo/exercicios?modalidade=MAQUINA&modalidade=LIVRE&limite=1", treinador, 200).get("total").asInt())
                .isEqualTo(maquina + livre);
        assertThat(api.get("/catalogo/exercicios?modalidade=VOADOR", treinador, 400).get("codigo").asString()).isEqualTo("FILTRO_INVALIDO");

        int todos = api.get("/catalogo/exercicios?limite=1", treinador, 200).get("total").asInt();
        JsonNode com = api.get("/catalogo/exercicios?imagem=true&limite=200", treinador, 200);
        JsonNode sem = api.get("/catalogo/exercicios?imagem=false&limite=200", treinador, 200);
        assertThat(sem.get("total").asInt()).isPositive();
        assertThat(com.get("total").asInt() + sem.get("total").asInt()).isEqualTo(todos);
        assertThat(com.get("itens").valueStream().map(e -> e.get("imagens").size())).allMatch(n -> n > 0);
        assertThat(sem.get("itens").valueStream().map(e -> e.get("imagens").size())).containsOnly(0);
    }

    @Test
    void catalogoExigeTreinador() throws Exception {
        mvc.perform(get("/catalogo/alimentos"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/catalogo/exercicios/grupos"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void consultoriaNovaJaTemAsReceitasPadrao() throws Exception {
        JsonNode receitas = api.get("/receitas", treinador, 200);
        assertThat(receitas).hasSize(SemanasPadrao.totalNaConsultoriaNova());
        assertThat(api.get("/receitas?tipo=METODOLOGIA", treinador, 200)).hasSize(1);
        assertThat(api.get("/receitas?tipo=SERIES", treinador, 200).valueStream().map(r -> r.get("nome").asString()))
                .contains("Aquecimento + 3 FS + WS + 2 Back off 85%", "Séries simples 3x8-12", "WS + Rest pause", "3 FS + WS + Rest pause", "3 FS + Cluster")
                .doesNotContain("Cardio");
        api.post("/receitas", treinador, Map.of("tipo", "PLANO_TREINO", "nome", "Inválida",
                "conteudo", Map.of("sessoes", "isto não é lista")), 400);
    }

    @Test
    void paginaDeExerciciosIgnoraAcentoEOutraConsultoria() throws Exception {
        for (int i = 1; i <= 5; i++) {
            api.post("/exercicios", treinador, comGrupo("Remada " + i, i <= 3 ? "Costas" : "Ombro"), 200);
        }
        api.post("/exercicios", treinador, comGrupo("Elevação lateral", "Ombro"), 200);
        api.post("/exercicios", treinador, exercicio("Sem grupo", null), 200);
        JsonNode outra = api.novoTreinador();
        api.post("/exercicios", outra, comGrupo("Remada da outra consultoria", "Costas"), 200);
        api.post("/exercicios", outra, comGrupo("Grupo alheio", "Lombar"), 200);

        JsonNode primeira = api.get("/exercicios/pagina?tamanho=3", treinador, 200);
        assertThat(primeira.get("total").asInt()).isEqualTo(7);
        assertThat(primeira.get("itens")).hasSize(3);
        // Os grupos são os da própria consultoria, sem o grupo da outra nem o filtro de grupo.
        assertThat(primeira.get("grupos").valueStream().map(JsonNode::asString)).containsExactly("Costas", "Ombro");
        JsonNode ultima = api.get("/exercicios/pagina?tamanho=3&pagina=2", treinador, 200);
        assertThat(ultima.get("itens")).hasSize(1);
        assertThat(api.get("/exercicios/pagina?tamanho=3&pagina=9", treinador, 200).get("itens")).isEmpty();
        // Páginas seguidas não repetem nem perdem exercício (ordem estável: nome e, no empate, id).
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (int pg = 0; pg < 4; pg++) {
            api.get("/exercicios/pagina?tamanho=2&pagina=" + pg, treinador, 200).get("itens")
                    .forEach(item -> ids.add(item.get("id").asString()));
        }
        assertThat(ids).hasSize(7);

        // Sem acento, em nome e grupo, e só da consultoria (a "Remada da outra consultoria" não entra no total).
        assertThat(api.get("/exercicios/pagina?busca=ELEVACAO", treinador, 200).get("total").asInt()).isEqualTo(1);
        assertThat(api.get("/exercicios/pagina?busca=remada", treinador, 200).get("total").asInt()).isEqualTo(5);
        assertThat(api.get("/exercicios/pagina?busca=costas", treinador, 200).get("total").asInt()).isEqualTo(3);
        assertThat(api.get("/exercicios/pagina?busca=%25", treinador, 200).get("total").asInt()).isZero();

        JsonNode ombro = api.get("/exercicios/pagina?grupo=Ombro", treinador, 200);
        assertThat(ombro.get("total").asInt()).isEqualTo(3);
        assertThat(ombro.get("grupos")).hasSize(2);
        assertThat(api.get("/exercicios/pagina?grupo=Ombro&grupo=Costas&busca=remada", treinador, 200).get("total").asInt())
                .isEqualTo(5);
        assertThat(api.get("/exercicios/pagina?grupo=Lombar", treinador, 200).get("total").asInt()).isZero();

        mvc.perform(get("/exercicios/pagina")).andExpect(status().isUnauthorized());
    }

    @Test
    void paginaDeExerciciosFiltraPorVideoImagemEModalidadeAntesDePaginar() throws Exception {
        String youtube = "https://youtu.be/abc";
        api.post("/exercicios", treinador, completo("Alfa Teste", "Costas", "PESO_CORPORAL", youtube), 200);
        JsonNode beta = api.post("/exercicios", treinador, completo("Beta Teste", "Costas", "MAQUINA", null), 200);
        JsonNode gama = api.post("/exercicios", treinador, completo("Gama Teste", "Ombro", "CARDIO", youtube), 200);
        api.post("/exercicios", treinador, completo("Delta Teste", "Ombro", "ELASTICO", null), 200);
        // Imagem própria em Beta e Gama; o quinto exercício vem do catálogo, com as fotos dele.
        enviarImagem(beta.get("id").asString());
        enviarImagem(gama.get("id").asString());
        JsonNode doCatalogo = api.get("/catalogo/exercicios?busca=remada&modalidade=LIVRE&limite=1", treinador, 200).get("itens").get(0);
        api.post("/exercicios/importar-catalogo", treinador, Map.of("ids", List.of(doCatalogo.get("id").asString())), 200);
        String nomeDoCatalogo = doCatalogo.get("nome").asString();

        // Outra consultoria: nem os exercícios nem as modalidades dela entram nas contas.
        JsonNode outra = api.novoTreinador();
        api.post("/exercicios", outra, completo("Teste da outra consultoria", "Costas", "OUTRO", youtube), 200);

        assertThat(nomes("/exercicios/pagina?video=true")).containsExactlyInAnyOrder("Alfa Teste", "Gama Teste");
        assertThat(nomes("/exercicios/pagina?video=false")).containsExactlyInAnyOrder("Beta Teste", "Delta Teste", nomeDoCatalogo);
        assertThat(nomes("/exercicios/pagina?imagem=true")).containsExactlyInAnyOrder("Beta Teste", "Gama Teste", nomeDoCatalogo);
        assertThat(nomes("/exercicios/pagina?imagem=false")).containsExactlyInAnyOrder("Alfa Teste", "Delta Teste");
        assertThat(nomes("/exercicios/pagina?video=true&imagem=true")).containsExactly("Gama Teste");
        assertThat(nomes("/exercicios/pagina?video=false&imagem=false")).containsExactly("Delta Teste");
        assertThat(api.get("/exercicios/pagina", treinador, 200).get("total").asInt()).isEqualTo(5);

        assertThat(nomes("/exercicios/pagina?modalidade=LIVRE")).containsExactly(nomeDoCatalogo);
        assertThat(nomes("/exercicios/pagina?modalidade=PESO_CORPORAL&modalidade=CARDIO")).containsExactlyInAnyOrder("Alfa Teste", "Gama Teste");
        assertThat(nomes("/exercicios/pagina?modalidade=LIVRE&modalidade=MAQUINA")).containsExactlyInAnyOrder(nomeDoCatalogo, "Beta Teste");
        assertThat(nomes("/exercicios/pagina?modalidade=OUTRO")).doesNotContain("Teste da outra consultoria");

        // Combina com grupo e busca.
        // O cardio (Gama) é gravado sem grupo (D13 do docs/planos/cardio-e-hiit.md).
        assertThat(nomes("/exercicios/pagina?grupo=Ombro&video=true")).isEmpty();
        assertThat(nomes("/exercicios/pagina?grupo=Costas&video=true")).containsExactly("Alfa Teste");
        assertThat(nomes("/exercicios/pagina?busca=teste&imagem=true")).containsExactlyInAnyOrder("Beta Teste", "Gama Teste");
        assertThat(nomes("/exercicios/pagina?busca=teste&grupo=Costas&modalidade=MAQUINA&imagem=true")).containsExactly("Beta Teste");
        assertThat(nomes("/exercicios/pagina?busca=teste&modalidade=CARDIO&video=false")).isEmpty();

        // O total e as páginas contam depois do filtro.
        JsonNode primeira = api.get("/exercicios/pagina?imagem=true&tamanho=2", treinador, 200);
        assertThat(primeira.get("total").asInt()).isEqualTo(3);
        assertThat(primeira.get("itens")).hasSize(2);
        assertThat(api.get("/exercicios/pagina?imagem=true&tamanho=2&pagina=1", treinador, 200).get("itens")).hasSize(1);
        assertThat(api.get("/exercicios/pagina?imagem=true&tamanho=2&pagina=2", treinador, 200).get("itens")).isEmpty();
        JsonNode soVideo = api.get("/exercicios/pagina?video=true&tamanho=1&pagina=1", treinador, 200);
        assertThat(soVideo.get("total").asInt()).isEqualTo(2);
        assertThat(soVideo.get("itens")).hasSize(1);

        // modalidades = as da biblioteca, na ordem do enum, sem aplicar nenhum filtro e sem as de outra consultoria.
        List<String> esperadas = List.of("LIVRE", "MAQUINA", "ELASTICO", "PESO_CORPORAL", "CARDIO");
        assertThat(modalidades("/exercicios/pagina")).containsExactlyElementsOf(esperadas);
        assertThat(modalidades("/exercicios/pagina?video=true&modalidade=LIVRE&imagem=false")).containsExactlyElementsOf(esperadas);
        assertThat(modalidades("/exercicios/pagina?busca=inexistentexyz")).containsExactlyElementsOf(esperadas);

        // Valor fora do enum ou do booleano: 400, sem repetir o que veio.
        JsonNode invalida = api.get("/exercicios/pagina?modalidade=VOADOR", treinador, 400);
        assertThat(invalida.get("codigo").asString()).isEqualTo("FILTRO_INVALIDO");
        assertThat(invalida.toString()).doesNotContain("VOADOR");
        assertThat(api.get("/exercicios/pagina?video=talvez", treinador, 400).toString()).doesNotContain("talvez");
        assertThat(api.get("/exercicios/pagina?imagem=talvez", treinador, 400).toString()).doesNotContain("talvez");
    }

    private List<String> nomes(String caminho) throws Exception {
        return api.get(caminho + (caminho.contains("?") ? "&" : "?") + "tamanho=200", treinador, 200).get("itens")
                .valueStream().map(i -> i.get("nome").asString()).toList();
    }

    private List<String> modalidades(String caminho) throws Exception {
        return api.get(caminho, treinador, 200).get("modalidades").valueStream().map(JsonNode::asString).toList();
    }

    private void enviarImagem(String exercicioId) throws Exception {
        java.awt.image.BufferedImage img = new java.awt.image.BufferedImage(8, 8, java.awt.image.BufferedImage.TYPE_INT_RGB);
        java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(img, "png", bytes);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                        .multipart(org.springframework.http.HttpMethod.PUT, "/exercicios/" + exercicioId + "/imagem")
                        .file(new org.springframework.mock.web.MockMultipartFile("arquivo", "a.png", "application/octet-stream", bytes.toByteArray()))
                        .header(org.springframework.http.HttpHeaders.AUTHORIZATION, ApiDeTeste.bearer(treinador)))
                .andExpect(status().isOk());
    }

    private static Map<String, Object> completo(String nome, String grupo, String modalidade, String video) {
        Map<String, Object> m = exercicio(nome, video);
        m.put("grupoMuscular", grupo);
        m.put("modalidade", modalidade);
        return m;
    }

    private static Map<String, Object> comGrupo(String nome, String grupo) {
        Map<String, Object> m = exercicio(nome, null);
        m.put("grupoMuscular", grupo);
        return m;
    }

    private static Map<String, Object> exercicio(String nome, String video) {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("nome", nome);
        m.put("modalidade", "LIVRE");
        m.put("videoUrl", video);
        return m;
    }
}
