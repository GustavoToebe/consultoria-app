package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** O Over mantém o perfil de resistência ao ajustar e o tira ao trocar o exercício (é do aparelho que saiu). */
class FerramentasDeTreinoTest {

    private final PreviaDoPlano previas = mock(PreviaDoPlano.class);
    private final ExercicioRepository exercicios = mock(ExercicioRepository.class);
    private final List<FerramentaDoAgente> ferramentas = new FerramentasDeTreino(previas, exercicios).ferramentas();
    private final ObjectNode raiz = (ObjectNode) JsonMapper.builder().build().readTree("""
            {"sessoes":[{"uid":"s","exercicios":[{"uid":"e","modalidade":"MAQUINA","perfilDeResistencia":{"recado":"do exercício"},
              "series":[{"uid":"a","perfilDeResistencia":{"recado":"da série"}}]}]}]}""");

    @BeforeEach
    void preparar() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("fictício", null,
                List.of(new SimpleGrantedAuthority("PERM_BIBLIOTECA_LER"))));
        doAnswer(chamada -> {
            chamada.<Consumer<ObjectNode>>getArgument(2).accept(raiz);
            return Dados.objeto();
        }).when(previas).treino(any(), any(), any());
    }

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    private void executar(String nome, ObjectNode entrada) {
        ferramentas.stream().filter(f -> f.nome().equals(nome)).findFirst().orElseThrow()
                .executor().executar(entrada, new ContextoDoAgente(null, ""));
    }

    private ObjectNode exercicio() {
        return (ObjectNode) raiz.path("sessoes").get(0).path("exercicios").get(0);
    }

    @Test
    void acrescentarSeriesMantemOPerfil() {
        executar("ajustar_series_exercicio", Dados.objeto().put("exercicioUid", "e").put("acrescentarSeries", 1));

        assertThat(exercicio().path("perfilDeResistencia").path("recado").asString()).isEqualTo("do exercício");
        assertThat(exercicio().path("series")).hasSize(2)
                .allSatisfy(s -> assertThat(s.path("perfilDeResistencia").path("recado").asString()).isEqualTo("da série"));
    }

    @Test
    void trocarOExercicioTiraOPerfilDoExercicioEDasSeries() {
        Exercicio novo = new Exercicio("Outra remada", "Costas", null, Exercicio.Modalidade.MAQUINA, null, null,
                Exercicio.Origem.MANUAL);
        UUID id = UUID.randomUUID();
        when(exercicios.findById(id)).thenReturn(Optional.of(novo));
        // O id só nasce no banco.
        org.springframework.test.util.ReflectionTestUtils.setField(novo, "id", id);

        executar("substituir_exercicio_treino", Dados.objeto().put("exercicioUid", "e").put("novoExercicioId", id.toString()));

        assertThat(raiz.toString()).doesNotContain("perfilDeResistencia");
    }
}
