package br.com.treinos.api.comunidade;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;

/**
 * Gravação idempotente da conquista do aluno. SQL nativo permitido no {@code ArquiteturaTest}: o {@code @TenantId} não protege
 * SQL nativo, então consultoria e aluno vão sempre explícitos, vindos da sessão (o {@code TenantContext} da requisição).
 *
 * <p>{@code ON CONFLICT DO NOTHING} na {@code uk_conquista_aluno_tipo}: duas requisições simultâneas do mesmo aluno não dão 500 (um
 * try/catch no {@code saveAndFlush} não serve, porque no Postgres a violação aborta a transação inteira).</p>
 *
 * <p>Não público: só o pacote {@code comunidade} usa.</p>
 */
@Component
class ConquistaGravacao {

    private final JdbcTemplate jdbc;

    ConquistaGravacao(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    void desbloquear(UUID consultoriaId, UUID alunoId, TipoConquista t) {
        // conquistada_em vem do Java, como no construtor da entidade: o now() do banco repetiria o instante entre tipos da mesma transação.
        jdbc.update("""
                insert into conquista_aluno (id, consultoria_id, aluno_id, tipo, titulo, descricao, icone, conquistada_em)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                on conflict (aluno_id, tipo) do nothing
                """, UUID.randomUUID(), consultoriaId, alunoId, t.name(), t.titulo(), t.descricao(), t.icone(),
                Timestamp.from(Instant.now()));
    }
}
