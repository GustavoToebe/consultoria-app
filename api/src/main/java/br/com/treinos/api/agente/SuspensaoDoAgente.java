package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Suspensão do assistente, lida a cada requisição (vale sem reiniciar): de todas as consultorias, de uma ou de uma pessoa. {@code TUDO}
 * não conversa; {@code SO_CONSULTA} conversa sem preparar alteração. Nos dois, nada é aplicado. As telas manuais não mudam.
 * SQL direto porque a linha global não tem consultoria; toda consulta filtra a consultoria atual. Quem opera grava e encerra as
 * manuais no banco (docs/regras); a automática, por abuso, vence sozinha.
 */
@Component
public class SuspensaoDoAgente {

    enum Nivel { TUDO, SO_CONSULTA }

    private final JdbcTemplate jdbc;
    private final Auditoria auditoria;

    SuspensaoDoAgente(JdbcTemplate jdbc, Auditoria auditoria) {
        this.jdbc = jdbc;
        this.auditoria = auditoria;
    }

    /** A mais forte em vigor para a pessoa; nulo = nenhuma. */
    Nivel vigente(UUID usuarioId) {
        List<String> niveis = jdbc.queryForList("select nivel from agente_suspensao where (ate is null or ate > now()) "
                + "and (consultoria_id is null or (consultoria_id = ? and (usuario_id is null or usuario_id = ?)))",
                String.class, TenantContext.get(), usuarioId);
        if (niveis.isEmpty()) return null;
        return niveis.contains(Nivel.TUDO.name()) ? Nivel.TUDO : Nivel.SO_CONSULTA;
    }

    /** O nível TUDO também barra o que roda fora da conversa (fontes). */
    public boolean bloqueiaTudo(UUID usuarioId) {
        return vigente(usuarioId) == Nivel.TUDO;
    }

    /** Quando terminou a última suspensão da pessoa; nulo = nenhuma terminada. */
    Instant fimDaUltima(UUID usuarioId) {
        Timestamp fim = jdbc.queryForObject("select max(ate) from agente_suspensao where consultoria_id = ? and usuario_id = ? "
                + "and ate <= now()", Timestamp.class, TenantContext.get(), usuarioId);
        return fim == null ? null : fim.toInstant();
    }

    public static ConflictException suspenso() {
        return new ConflictException("O assistente está suspenso no momento. Você continua podendo fazer tudo pelas telas.",
                "AGENTE_SUSPENSO");
    }

    /** Só a categoria: nunca o texto da pessoa nem o do modelo. */
    @Transactional
    void registrarBloqueio(UUID conversaId, String categoria) {
        auditoria.registrarEvento("AGENTE_BLOQUEIO", "AGENTE_CONVERSA", conversaId, "O assistente bloqueou uma resposta: " + categoria + ".");
    }

    @Transactional
    void suspenderPorAbuso(UUID usuarioId, Duration duracao) {
        jdbc.update("insert into agente_suspensao (consultoria_id, usuario_id, nivel, motivo, ate) values (?, ?, 'TUDO', 'ABUSO', ?)",
                TenantContext.get(), usuarioId, Timestamp.from(Instant.now().plus(duracao)));
        auditoria.registrarEvento("AGENTE_SUSPENSO", "USUARIO", usuarioId, "Assistente suspenso: pedidos recusados repetidos.");
    }
}
