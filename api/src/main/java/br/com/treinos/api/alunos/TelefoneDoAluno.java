package br.com.treinos.api.alunos;

import java.util.UUID;

/** Telefone do aluno ({@link AlunoRepository#telefones}): dado pessoal, fora de log e de {@code toString}. */
public record TelefoneDoAluno(UUID alunoId, String telefone) {

    @Override
    public String toString() {
        return "TelefoneDoAluno[...]";
    }
}
