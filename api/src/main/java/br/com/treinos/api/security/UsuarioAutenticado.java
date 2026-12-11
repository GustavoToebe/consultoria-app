package br.com.treinos.api.security;

import java.util.UUID;

/**
 * Quem está na requisição, montado a partir do banco pelo {@link JwtAuthenticationFilter}. {@code alunoId} só existe
 * para o papel ALUNO: rotas {@code /aluno/**} usam sempre este id, nunca um id vindo do cliente. {@code suporteId} só existe na
 * sessão de suporte da Central ({@link SessaoDeSuporte}); nela {@code usuarioId} é o mesmo id do código, que não é usuário.
 */
public record UsuarioAutenticado(UUID usuarioId, UUID consultoriaId, String papel, UUID alunoId, UUID suporteId) {

    public UsuarioAutenticado(UUID usuarioId, UUID consultoriaId, String papel, UUID alunoId) {
        this(usuarioId, consultoriaId, papel, alunoId, null);
    }

    public boolean suporte() {
        return suporteId != null;
    }
}
