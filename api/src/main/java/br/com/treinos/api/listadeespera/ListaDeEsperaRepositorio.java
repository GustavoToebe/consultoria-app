package br.com.treinos.api.listadeespera;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Retenção da antiga lista de espera da landing ({@code lista_de_espera}, V138, tabela global sem {@code @TenantId}): ninguém mais
 * entra nela, e os dados ficam 12 meses desde a última atualização (decisão de 04/12/2026). Liberada no {@code ArquiteturaTest}.
 */
@Component
public class ListaDeEsperaRepositorio {

    private static final Logger LOG = LoggerFactory.getLogger(ListaDeEsperaRepositorio.class);

    private final JdbcTemplate jdbc;

    public ListaDeEsperaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Apaga, uma vez por dia, quem passou dos 12 meses. Nada em log além da contagem. */
    @Scheduled(cron = "0 40 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        int apagados = jdbc.update("delete from lista_de_espera where atualizado_em < now() - interval '12 months'");
        if (apagados > 0) {
            LOG.info("Lista de espera: {} cadastro(s) com mais de 12 meses apagado(s).", apagados);
        }
    }
}
