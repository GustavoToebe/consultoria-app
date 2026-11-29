package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Limpeza diária dos pedidos de cadastro ({@link LimpezaDeCadastrosPendentes}, sem agenda nos testes): apaga só o pedido vencido há
 * 24 h ou mais, mantém o vigente e o vencido há menos, nunca apaga consultoria e repetir não apaga mais nada. A tabela é global e
 * outros testes deixam pedidos nela: as linhas deste são inseridas aqui e conferidas pelo e-mail.
 */
class LimpezaDeCadastrosPendentesIntegrationTest extends AbstractIntegrationTest {

    @Autowired private LimpezaDeCadastrosPendentes limpeza;
    @Autowired private JdbcTemplate banco;

    @Test
    void apagaSoOVencidoHa24HorasOuMaisNuncaConsultoriaEEIdempotente() {
        Instant agora = Instant.now();
        String vencidoHaDias = pedido(agora.minus(Duration.ofHours(25)));
        String vencidoHa24 = pedido(agora.minus(Duration.ofHours(24)));
        String vencidoHaPouco = pedido(agora.minus(Duration.ofHours(23)));
        String vigente = pedido(agora.plus(Duration.ofHours(10)));
        int consultoriasAntes = banco.queryForObject("select count(*) from consultoria", Integer.class);

        assertThat(limpeza.limpar(agora)).isGreaterThanOrEqualTo(2);

        assertThat(existe(vencidoHaDias)).isFalse();
        assertThat(existe(vencidoHa24)).isFalse();
        assertThat(existe(vencidoHaPouco)).as("vencido há menos de 24 h fica").isTrue();
        assertThat(existe(vigente)).isTrue();
        // invariante global: a limpeza não toca em consultoria
        assertThat(banco.queryForObject("select count(*) from consultoria", Integer.class)).isEqualTo(consultoriasAntes);

        assertThat(limpeza.limpar(agora)).as("repetir não apaga mais nada").isZero();
        assertThat(existe(vencidoHaPouco)).isTrue();
        assertThat(existe(vigente)).isTrue();

        banco.update("delete from cadastro_pendente where email in (?, ?)", vencidoHaPouco, vigente);
    }

    /** Insere um pedido fictício com o vencimento dado e devolve o e-mail (único). */
    private String pedido(Instant expiraEm) {
        String email = ApiDeTeste.emailUnico("limpeza");
        banco.update("insert into cadastro_pendente (id, email, nome_consultoria, nome, codigo_hash, expira_em, criado_em) "
                        + "values (?, ?, ?, ?, ?, ?, ?)", UUID.randomUUID(), email, "Consultoria Fictícia", "Pessoa Fictícia",
                OpaqueTokenGenerator.hash(UUID.randomUUID().toString()), Timestamp.from(expiraEm),
                Timestamp.from(expiraEm.minus(Duration.ofDays(2))));
        return email;
    }

    private boolean existe(String email) {
        return banco.queryForObject("select count(*) from cadastro_pendente where email = ?", Integer.class, email) > 0;
    }
}
