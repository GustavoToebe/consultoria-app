package br.com.treinos.api.alunos;

import java.util.UUID;

/**
 * Linha da consulta de aniversariantes ({@link AlunoRepository#nascimentosSemAnoDoEscopo}): só dia e mês, o ano não sai do banco.
 * {@code telefone} é o do usuário do aluno ou, sem acesso, o guardado no cadastro (nulo se não há). Nome, telefone e data de nascimento são dado pessoal: não vão a log nem a {@code toString}.
 */
public record NascimentoSemAno(UUID alunoId, String nome, Integer mes, Integer dia, String telefone) {

    @Override
    public String toString() {
        return "NascimentoSemAno[...]";
    }
}
