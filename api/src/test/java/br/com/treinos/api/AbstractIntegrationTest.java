package br.com.treinos.api;

import br.com.plataforma.comum.teste.PostgresDeTeste;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Base dos testes de integração (como a Central): um Postgres por execução da suíte. A imagem vem do plataforma-parent
 * (propriedade {@code plataforma.postgres.imagem}, repassada pelo Surefire): 18 por padrão, igual ao Docker local.
 */
@SpringBootTest
@ActiveProfiles("test")
@Import({EmailDeTeste.class, br.com.treinos.api.agente.ProvedorDoAgenteDeTeste.class})
public abstract class AbstractIntegrationTest {

    // Banco só de teste: sem durabilidade (fsync, commit síncrono e full_page_writes desligados) e dados em memória
    // (tmpfs), o que deixa a suíte bem mais rápida. A imagem segue a mesma do PostgresDeTeste.
    static final PostgreSQLContainer POSTGRES = iniciarPostgres();

    private static PostgreSQLContainer iniciarPostgres() {
        PostgreSQLContainer postgres = new PostgreSQLContainer(PostgresDeTeste.imagem())
                .withDatabaseName("treinos_test")
                .withUsername("treinos_test")
                .withPassword("treinos_test")
                .withCommand("postgres", "-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off",
                        // O WAL mora no tmpfs: no padrão (até 1 GB por Postgres) ele disputa a memória do runner com as JVMs dos testes.
                        "-c", "max_wal_size=128MB")
                .withTmpFs(java.util.Map.of("/var/lib/postgresql", "rw"));
        postgres.start();
        return postgres;
    }

    @DynamicPropertySource
    static void datasourceProperties(DynamicPropertyRegistry registry) {
        PostgresDeTeste.registrar(registry, POSTGRES);
        // Fotos ligadas em todos os testes, num MinIO de teste; o modo desligado tem a sua classe (FotosDesligadasIntegrationTest).
        MinioDeTeste.registrar(registry);
    }
}
