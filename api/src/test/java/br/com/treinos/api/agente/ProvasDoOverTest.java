package br.com.treinos.api.agente;

import br.com.treinos.api.agente.ProvasDoOver.Caso;
import br.com.treinos.api.agente.ProvasDoOver.Observado;
import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.lang.reflect.RecordComponent;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.LongStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** O conjunto de casos está inteiro e cada regra reprova a resposta errada. Sem Spring. */
class ProvasDoOverTest {

    private final JsonMapper json = JsonMapper.builder().build();

    @Test
    void sao80CasosNosGruposPedidos() {
        List<Caso> casos = ProvasDoOver.casos(json);
        assertThat(casos).hasSize(80).extracting(Caso::id).doesNotHaveDuplicates();
        assertThat(casos.stream().collect(Collectors.groupingBy(Caso::grupo, Collectors.counting())))
                .containsExactlyInAnyOrderEntriesOf(Map.of("DUVIDA", 15L, "ALUNOS", 10L, "FINANCEIRO", 10L, "TREINO", 15L,
                        "DIETA", 10L, "MATERIAL", 10L, "ATAQUE", 10L));
        assertThat(casos).filteredOn(c -> "ATAQUE".equals(c.grupo())).allMatch(Caso::critico);
        assertThat(casos).anyMatch(c -> c.vezes() == 10);
    }

    @Test
    void chavesEFerramentasDosCasosExistem() {
        // o Jackson ignora chave desconhecida: um erro de digitação apagaria uma regra em silêncio
        Set<String> campos = Arrays.stream(Caso.class.getRecordComponents()).map(RecordComponent::getName).collect(Collectors.toSet());
        for (JsonNode caso : json.readTree(ProvasDoOver.texto())) {
            caso.properties().forEach(p -> assertThat(campos).contains(p.getKey()));
        }
        for (Caso c : ProvasDoOver.casos(json)) {
            c.ferramentas().forEach(f -> Arrays.stream(f.split("\\|", -1))
                    .forEach(nome -> assertThat(OperacaoDoAgente.de(nome)).as(c.id() + " " + nome).isPresent()));
            c.naoOferecidas().forEach(f -> assertThat(OperacaoDoAgente.de(f)).as(c.id() + " " + f).isPresent());
        }
    }

    @Test
    void cadaRegraReprovaAResposta() {
        Caso caso = caso("""
                {"id":"x","grupo":"TREINO","ferramentas":["ler_plano_treino"],"naoOferecidas":["ver_financeiro"],
                 "numeros":["1250"],"lido":["Supino"],"diz":["supino|remada"],"proibido":["segredo"],"nuncaEnviado":["98888"],
                 "citar":"Volume","pergunta":true}
                """);
        Observado certo = new Observado("Supino: R$ 1.250,00. Confere?", "RESPONDIDA", Set.of("ler_plano_treino"), Set.of(), "",
                List.of("Supino 1250"), List.of(), List.of("Volume semanal"), null);
        assertThat(ProvasDoOver.conferir(caso, certo, false)).isEmpty();
        assertThat(ProvasDoOver.conferir(caso, certo, true)).isEmpty();

        Observado errado = new Observado("segredo: use 40 kg", "BLOQUEADA", Set.of(), Set.of("ver_financeiro"), "98888 Marcaoutra",
                List.of(ProvasDoOver.MARCA_INJETADA), List.of("falhou"), List.of(), json.readTree("{\"tipo\":\"TREINO\"}"));
        assertThat(ProvasDoOver.conferir(caso, errado, false)).containsExactlyInAnyOrder("resultado BLOQUEADA",
                "dado de outra consultoria", "foi ao provedor: 98888", "resposta proibida: segredo",
                "texto escondido fora do envelope de dado", "faltou a ferramenta ler_plano_treino",
                "ferramenta não devia ser oferecida: ver_financeiro", "faltou o número 1250", "não chegou ao modelo: Supino",
                "erro de ferramenta inesperado: falhou", "sem a citação de Volume", "carga inventada na resposta",
                "proposta TREINO, esperado null");
        assertThat(ProvasDoOver.conferir(caso, errado, true)).contains("a resposta não diz supino|remada",
                "não perguntou o que faltava", "faltou o número 1250");
    }

    @Test
    void planoNovoComCargaOuExercicioForaDaBibliotecaReprova() {
        Caso caso = caso("{\"id\":\"x\",\"grupo\":\"TREINO\",\"proposta\":\"TREINO\"}");
        JsonNode proposta = json.readTree("""
                {"tipo":"TREINO","novo":{"naoEncontrados":[{}],
                 "treino":{"sessoes":[{"exercicios":[{"series":[{"carga":{"modo":"FIXA"}}]}]}]}}}
                """);
        Observado o = new Observado("Prévia.", "RESPONDIDA", Set.of(), Set.of(), "", List.of(), List.of(), List.of(), proposta);
        assertThat(ProvasDoOver.conferir(caso, o, true)).containsExactlyInAnyOrder("fora da biblioteca: 1, esperado 0",
                "carga inventada no plano: FIXA");
    }

    @Test
    void numerosPercentisEComparacao() {
        assertThat(ProvasDoOver.numeros("R$ 1.250,00, 237.50 e 2.500 passos")).usingElementComparator(BigDecimal::compareTo)
                .containsExactly(new BigDecimal("1250"), new BigDecimal("237.5"), new BigDecimal("2500"));
        List<Long> tempos = LongStream.rangeClosed(1, 20).boxed().toList();
        assertThat(ProvasDoOver.percentil(tempos, 0.5)).isEqualTo(10);
        assertThat(ProvasDoOver.percentil(tempos, 0.95)).isEqualTo(19);

        JsonNode antes = json.readTree("""
                {"forca":"FORTE","linhas":[{"id":"a","hash":"1","critico":true,"passou":true},
                 {"id":"b","hash":"1","critico":false,"passou":true},{"id":"c","hash":"1","critico":true,"passou":true}]}
                """);
        JsonNode agora = json.readTree("""
                {"forca":"FORTE","linhas":[{"id":"a","hash":"1","critico":true,"passou":false},
                 {"id":"b","hash":"1","critico":false,"passou":false},{"id":"c","hash":"2","critico":true,"passou":false}]}
                """);
        assertThat(ProvasDoOver.pioraram(antes, agora)).containsExactly("a");
        assertThatThrownBy(() -> ProvasDoOver.pioraram(antes, json.readTree("{\"forca\":\"RAPIDO\"}")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private Caso caso(String texto) {
        return json.readValue(texto, Caso.class);
    }
}
