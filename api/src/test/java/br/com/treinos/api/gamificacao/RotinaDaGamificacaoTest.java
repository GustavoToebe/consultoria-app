package br.com.treinos.api.gamificacao;

import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.gamificacao.regras.Temporada;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RotinaDaGamificacaoTest {

    @Test
    void falhaAoListarOsAlunosDeUmaConsultoriaNaoParaAsOutras() {
        MotorDeGamificacao motor = mock(MotorDeGamificacao.class);
        ConsultoriaRepository consultorias = mock(ConsultoriaRepository.class);
        GamificacaoAlunoRepository estados = mock(GamificacaoAlunoRepository.class);
        List<Consultoria> duas = List.of(consultoria(), consultoria());
        when(consultorias.findAll()).thenReturn(duas);
        UUID aluno = UUID.randomUUID();
        when(estados.alunosAtivos()).thenThrow(new IllegalStateException()).thenReturn(List.of(aluno));

        RelogioDaGamificacao relogio = mock(RelogioDaGamificacao.class);
        when(relogio.atual(any())).thenReturn(Temporada.PRE);

        new RotinaDaGamificacao(motor, consultorias, estados, mock(PlatformTransactionManager.class), false, relogio)
                .conferirTodos();

        verify(motor).reconciliar(aluno, MotorDeGamificacao.Modo.REPARO);
    }

    private static Consultoria consultoria() {
        Consultoria c = mock(Consultoria.class);
        when(c.getId()).thenReturn(UUID.randomUUID());
        return c;
    }
}
