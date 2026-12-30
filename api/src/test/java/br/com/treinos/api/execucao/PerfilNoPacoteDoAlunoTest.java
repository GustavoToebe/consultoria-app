package br.com.treinos.api.execucao;

import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * O pedido do treinador chega ao aluno inteiro, no exercício e na série, mas só ao app que o pede: o publicado antes dele recusa o
 * pacote com uma chave que não conhece e o aluno ficaria sem treino.
 */
class PerfilNoPacoteDoAlunoTest {

    private static final PerfilPrescrito PERFIL = new PerfilPrescrito(List.of(new PontoDaDivisao("Em cima", 10),
            new PontoDaDivisao("No meio", 90), new PontoDaDivisao("Embaixo", 0)), "devagar");
    private static final PerfilPrescrito DA_SERIE = new PerfilPrescrito(null, "só nesta");

    private static ConteudoTreino plano() {
        var serie = ConteudoTreino.Serie.de(UUID.randomUUID(), "WORKING", 6, 8, null).comPerfil(DA_SERIE);
        var exercicio = new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, "Remada", "MAQUINA", null, null, true,
                "kg", List.of(serie)).comPerfil(PERFIL);
        return new ConteudoTreino(null, null, List.of(new ConteudoTreino.Sessao(UUID.randomUUID(), "Treino A", 1,
                "TREINO", null, null, null, List.of(exercicio))));
    }

    @Test
    void appQuePedeRecebeOPerfilDoExercicioEODaSerie() {
        var enviado = AlunoAppService.paraOAluno(plano(), true).todasAsSessoes().getFirst().exercicios().getFirst();

        assertThat(enviado.perfilDeResistencia()).isEqualTo(PERFIL);
        assertThat(enviado.series().getFirst().perfilDeResistencia()).isEqualTo(DA_SERIE);
    }

    @Test
    void appAntigoRecebeOMesmoTreinoSemAChave() {
        ConteudoTreino plano = plano();
        ConteudoTreino enviado = AlunoAppService.paraOAluno(plano, false);

        assertThat(JsonMapper.builder().build().writeValueAsString(enviado)).doesNotContain("perfilDeResistencia").contains("Remada");
        assertThat(enviado.todasAsSessoes().getFirst().exercicios().getFirst().series().getFirst().uid())
                .isEqualTo(plano.todasAsSessoes().getFirst().exercicios().getFirst().series().getFirst().uid());
    }

    @Test
    void soVaiComOParametro() throws Exception {
        AlunoAppService servico = mock(AlunoAppService.class);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new AlunoAppController(servico, null, null, null)).build();

        mvc.perform(get("/aluno/painel"));
        verify(servico).painel(any(), eq(false));
        mvc.perform(get("/aluno/painel").param("perfilDeResistencia", "true"));
        verify(servico).painel(any(), eq(true));
    }
}
