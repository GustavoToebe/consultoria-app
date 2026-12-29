package br.com.treinos.api.execucao;

import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.PerfilPrescrito;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Enquanto a tela do aluno não existe, o pacote sai sem o perfil prescrito: o app instalado recusa chave nova. */
class PerfilNoPacoteDoAlunoTest {

    @Test
    void pacoteSaiSemOPerfilMesmoEmPlanoSemMetodologia() {
        PerfilPrescrito perfil = new PerfilPrescrito(null, "3", null);
        var serie = ConteudoTreino.Serie.de(UUID.randomUUID(), "WORKING", 6, 8, null).comPerfil(perfil);
        var exercicio = new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, "Remada", "MAQUINA", null, null, true,
                "kg", List.of(serie)).comPerfil(perfil);
        var plano = new ConteudoTreino(null, null, List.of(new ConteudoTreino.Sessao(UUID.randomUUID(), "Treino A", 1,
                "TREINO", null, null, null, List.of(exercicio))));

        var enviado = AlunoAppService.paraOAluno(plano).todasAsSessoes().getFirst().exercicios().getFirst();

        assertThat(enviado.perfilDeResistencia()).isNull();
        assertThat(enviado.series().getFirst().perfilDeResistencia()).isNull();
    }
}
