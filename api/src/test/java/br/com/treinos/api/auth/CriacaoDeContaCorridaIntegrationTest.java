package br.com.treinos.api.auth;

import br.com.treinos.api.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

/** Duas contas criadas ao mesmo tempo com o mesmo nome de consultoria: a segunda ganha outro slug, não "e-mail em uso" (#349, 6). */
class CriacaoDeContaCorridaIntegrationTest extends AbstractIntegrationTest {

    @Autowired private CriacaoDeConta criacao;
    @Autowired private PlatformTransactionManager transacoes;
    @Autowired private JdbcTemplate banco;

    @Test
    void mesmoNomeAoMesmoTempoGanhaOutroSlug() throws Exception {
        String nome = "Corrida " + UUID.randomUUID().toString().substring(0, 8);
        var segunda = new AtomicReference<CompletableFuture<Usuario>>();

        Usuario primeira = new TransactionTemplate(transacoes).execute(status -> {
            Usuario criada = criar(nome, "a");
            segunda.set(CompletableFuture.supplyAsync(() -> criar(nome, "b")));
            // Só confirma a primeira quando a segunda estiver parada esperando por ela.
            esperarBloqueio(segunda.get());
            return criada;
        });

        String slug = slug(primeira);
        assertThat(slug(segunda.get().get(20, TimeUnit.SECONDS))).isEqualTo(slug + "-2");
    }

    private Usuario criar(String nome, String quem) {
        return criacao.criarTreinador(nome, "Treinador Exemplo", quem + "-" + UUID.randomUUID() + "@exemplo.com", "senha-ficticia-123");
    }

    private String slug(Usuario usuario) {
        return banco.queryForObject("select slug from consultoria where id = ?", String.class, usuario.getConsultoriaId());
    }

    private void esperarBloqueio(CompletableFuture<?> outra) {
        for (int i = 0; i < 400 && !outra.isDone(); i++) {
            if (banco.queryForObject("select count(*) from pg_locks where not granted and locktype = 'advisory'", Integer.class) > 0) {
                return;
            }
            try {
                Thread.sleep(25);
            } catch (InterruptedException e) {
                throw new IllegalStateException(e);
            }
        }
        throw new AssertionError("A segunda criação não ficou esperando a primeira.");
    }
}
