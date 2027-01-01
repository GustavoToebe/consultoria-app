package br.com.treinos.api.notificacoes;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

/**
 * SQL nativo do sino (V173), permitido no {@code ArquiteturaTest}: a gravação é um INSERT ... SELECT que confere o destinatário
 * (usuário ativo, aluno ativo e não anonimizado) e é idempotente pela chave de origem; toda escrita leva {@code consultoria_id}
 * explícito. A limpeza roda uma consultoria por vez. Nada daqui lê
 * dado de saúde, nome ou valor: o texto vem pronto, fixo e genérico, de quem registra.
 */
@Component
class NotificacaoRepositorio {

    private static final String ON_CONFLICT = " on conflict (usuario_id, tipo, chave) do nothing";

    private final JdbcTemplate jdbc;

    NotificacaoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** O usuário do aluno (ativo, não anonimizado, com acesso ao app). Verdadeiro se a linha entrou (falso: repetida ou sem destinatário). */
    boolean registrarParaAluno(UUID consultoriaId, UUID alunoId, String tipo, String titulo, String texto, String destino, String chave) {
        return jdbc.update("insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, destino, chave) "
                + "select ?, a.consultoria_id, a.usuario_id, ?, ?, ?, ?, ? from aluno a where a.consultoria_id = ? and a.id = ? "
                + "and a.ativo and a.anonimizado_em is null and a.usuario_id is not null" + ON_CONFLICT,
                UUID.randomUUID(), tipo, titulo, texto, destino, chave, consultoriaId, alunoId) > 0;
    }

    /** O membro ativo da equipe (as permissões e o papel já foram conferidos em Java). Verdadeiro se a linha entrou. */
    boolean registrarParaMembro(UUID consultoriaId, UUID usuarioId, String tipo, String titulo, String texto, String destino, String chave) {
        return jdbc.update("insert into notificacao (id, consultoria_id, usuario_id, tipo, titulo, texto, destino, chave) "
                + "select ?, u.consultoria_id, u.id, ?, ?, ?, ?, ? from usuario u where u.consultoria_id = ? and u.id = ? "
                + "and u.ativo and u.papel = 'TREINADOR'" + ON_CONFLICT,
                UUID.randomUUID(), tipo, titulo, texto, destino, chave, consultoriaId, usuarioId) > 0;
    }

    /** Algum usuário da consultoria já recebeu este aviso? */
    boolean existe(UUID consultoriaId, String tipo, String chave) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from notificacao where consultoria_id = ? "
                + "and tipo = ? and chave = ?)", Boolean.class, consultoriaId, tipo, chave));
    }

    /** Retenção: os lidos antes de {@code lidas} e os não lidos criados antes de {@code naoLidas}. Devolve quantos saíram. */
    int limpar(UUID consultoriaId, Instant lidas, Instant naoLidas) {
        return jdbc.update("delete from notificacao where consultoria_id = ? and (lida_em < ? or (lida_em is null and criada_em < ?))",
                consultoriaId, Timestamp.from(lidas), Timestamp.from(naoLidas));
    }
}
