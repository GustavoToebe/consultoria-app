package br.com.treinos.api.execucao;

import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import br.com.treinos.api.treino.ConteudoTreino.PontoDaDivisao;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** O pedido do treinador chega ao aluno inteiro, no exercício e na série: é dele que sai o peso de cada ponto. */
class PerfilNoPacoteDoAlunoTest {

    @Test
    void pacoteLevaOPerfilDoExercicioEODaSerie() {
        PerfilPrescrito perfil = new PerfilPrescrito(List.of(new PontoDaDivisao("Em cima", 10),
                new PontoDaDivisao("No meio", 90), new PontoDaDivisao("Embaixo", 0)), null, "devagar");
        PerfilPrescrito daSerie = new PerfilPrescrito(null, "3", null);
        var serie = ConteudoTreino.Serie.de(UUID.randomUUID(), "WORKING", 6, 8, null).comPerfil(daSerie);
        var exercicio = new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, "Remada", "MAQUINA", null, null, true,
                "kg", List.of(serie)).comPerfil(perfil);
        var plano = new ConteudoTreino(null, null, List.of(new ConteudoTreino.Sessao(UUID.randomUUID(), "Treino A", 1,
                "TREINO", null, null, null, List.of(exercicio))));

        var enviado = AlunoAppService.paraOAluno(plano).todasAsSessoes().getFirst().exercicios().getFirst();

        assertThat(enviado.perfilDeResistencia()).isEqualTo(perfil);
        assertThat(enviado.series().getFirst().perfilDeResistencia()).isEqualTo(daSerie);
    }
}
