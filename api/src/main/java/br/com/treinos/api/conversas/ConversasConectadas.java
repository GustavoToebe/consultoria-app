package br.com.treinos.api.conversas;

import java.util.UUID;

/** Publicado na transação que conecta o número; quem traz as conversas antigas (T-004) ouve depois do commit. */
public record ConversasConectadas(UUID consultoriaId, String phoneNumberId) {
}
