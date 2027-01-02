package br.com.treinos.api.conversas;

import java.util.UUID;

/**
 * Publicado na transação que conecta o número. {@code coexistencia}: veio do cadastro da Meta, então há conversas antigas para
 * pedir (o número de teste, colado à mão, não tem).
 */
public record ConversasConectadas(UUID consultoriaId, String phoneNumberId, boolean coexistencia) {
}
