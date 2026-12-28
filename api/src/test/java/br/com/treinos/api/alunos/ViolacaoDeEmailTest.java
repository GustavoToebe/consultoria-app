package br.com.treinos.api.alunos;

import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

import java.sql.SQLException;

import static org.assertj.core.api.Assertions.assertThat;

class ViolacaoDeEmailTest {

    @Test
    void soOIndiceDeEmailContaComoEmailEmUso() {
        assertThat(AlunoService.violouEmailDeUsuario(violacao("ux_usuario_email_consultoria"))).isTrue();
        assertThat(AlunoService.violouEmailDeUsuario(violacao("fk_usuario_aluno"))).isFalse();
        assertThat(AlunoService.violouEmailDeUsuario(new DataIntegrityViolationException("sem restrição"))).isFalse();
    }

    private static DataIntegrityViolationException violacao(String restricao) {
        return new DataIntegrityViolationException("x", new ConstraintViolationException("x", new SQLException("x"), restricao));
    }
}
