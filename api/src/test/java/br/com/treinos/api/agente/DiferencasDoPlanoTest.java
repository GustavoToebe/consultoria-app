package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.Diferenca;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente.Previa;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** O cartão mostra tudo o que muda: a pessoa só confirma o que vê. */
class DiferencasDoPlanoTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static JsonNode no(String comAspasSimples) {
        return JSON.readTree(comAspasSimples.replace('\'', '"'));
    }

    private static String dieta(String primeira, String segunda, int agua) {
        return "{'aguaLitros':" + agua + ",'orientacoes':[{'titulo':'Orientações','texto':'" + primeira + "'},"
                + "{'titulo':'Orientações','texto':'" + segunda + "'}]}";
    }

    @Test
    void tituloRepetidoNaoEscondeAMudancaDoPrimeiro() {
        var sozinha = DiferencasDoPlano.dieta(no(dieta("antigo", "outro", 2)), no(dieta("novo", "outro", 2)));
        assertThat(sozinha).extracting(Diferenca::antes, Diferenca::depois)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("antigo", "novo"));

        var junto = DiferencasDoPlano.dieta(no(dieta("antigo", "outro", 2)), no(dieta("novo", "outro", 3)));
        assertThat(junto).extracting(Diferenca::depois).containsExactly("novo", "3 L");
    }

    @Test
    void uidRepetidoNaoEscondeAMudancaDoPrimeiro() {
        String item = "{'uid':'u1','nome':'Item fictício','quantidade':%d}";
        String dieta = "{'refeicoes':[{'nome':'Almoço','opcoes':[{'itens':[" + item + ",{'uid':'u1','nome':'Item fictício','quantidade':50}]}]}]}";

        var r = DiferencasDoPlano.dieta(no(dieta.formatted(100)), no(dieta.formatted(120)));

        assertThat(r).hasSize(1);
        assertThat(r.getFirst().antes()).contains("Quantidade: 100");
        assertThat(r.getFirst().depois()).contains("Quantidade: 120");
    }

    @Test
    void trocaDeModalidadeEVideoApareceNoCartao() {
        String treino = "{'sessoes':[{'uid':'s','nome':'A','exercicios':[{'uid':'e','nome':'Exercício fictício',"
                + "'modalidade':'%s','videoUrl':'https://exemplo.invalid/%s'}]}]}";

        var r = DiferencasDoPlano.treino(no(treino.formatted("MUSCULACAO", "a")), no(treino.formatted("CARDIO", "b")));

        assertThat(r).hasSize(1);
        assertThat(r.getFirst().depois()).contains("Modalidade: CARDIO", "Vídeo: https://exemplo.invalid/b");
    }

    @Test
    void mudancaQueNaoApareceNasDiferencasERecusada() {
        var servico = new PropostasDoAgente(null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        JsonNode antes = no("{'sessoes':[{'uid':'s','nome':'A','exercicios':[{'uid':'e','nome':'X'}]}]}");
        JsonNode escondida = no("{'sessoes':[{'uid':'s','nome':'A','exercicios':[{'uid':'e','nome':'X','grupoUid':'g'}]}]}");
        JsonNode soVazios = no("{'sessoes':[{'uid':'s','nome':'A','exercicios':[{'uid':'e','nome':'X','alternativas':[],'equipamento':null}]}]}");

        assertThatThrownBy(() -> servico.criar(null, null, null, previa(antes, escondida), java.util.List.of())).isInstanceOf(IllegalStateException.class);
        assertThat(servico.criar(null, null, null, previa(antes, soVazios), java.util.List.of())).isNull();
    }

    private static Previa previa(JsonNode antes, JsonNode depois) {
        return new Previa(AgenteAlteracao.TREINO, UUID.randomUUID(), UUID.randomUUID(), 1, (ObjectNode) antes, (ObjectNode) depois);
    }

    @Test
    void perfilDeResistenciaApareceComRotuloEmPortugues() {
        String treino = "{'sessoes':[{'uid':'s','nome':'A','exercicios':[{'uid':'e','nome':'Exercício fictício'%s}]}]}";

        var r = DiferencasDoPlano.treino(no(treino.formatted("")), no(treino.formatted(
                ",'perfilDeResistencia':{'divisao':[{'nome':'Alongado','percentual':100}],'alavanca':'3','recado':'recado fictício'}")));

        assertThat(r).hasSize(1);
        assertThat(r.getFirst().depois()).contains("Perfil de resistência", "Divisão do peso", "Percentual 100",
                "Posição da alavanca 3", "Recado para o aluno recado fictício");
    }
}
