package br.com.treinos.api.gamificacao;

import java.util.UUID;

/** Publicado por quem grava um registro do aluno (na transação dele); a gamificação recalcula depois do commit. */
public record AtividadeDoAluno(UUID consultoriaId, UUID alunoId) {
}
