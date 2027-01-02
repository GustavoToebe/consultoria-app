package br.com.treinos.api.migration;

import br.com.plataforma.comum.auth.AuthProperties;
import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.TreinosApiApplication;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.callback.Callback;
import org.flywaydb.core.api.callback.Context;
import org.flywaydb.core.api.callback.Event;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.sql.DataSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Papéis do banco (docs/papeis-banco.md), como na VPS: banco NOVO e vazio, papéis criados pelo scripts/roles-banco.sql, e a
 * API subindo de verdade (perfil docker) com o migrador no Flyway e no módulo de autenticação e o papel só de dados em DB_*.
 * Prova que o app opera dados, não altera schema e é recusado nos dois históricos (flyway_schema_history e
 * plataforma.historico_migracao) já na primeira subida, sem passo manual, e que não entra no banco de outro aplicativo.
 */
class PapeisBancoIntegrationTest extends AbstractIntegrationTest {
    private static final String SENHA_MIGRADOR = "senha-migrador";
    private static final String SENHA_APP = "senha-app";

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;

    private static String sql(String arquivo) throws Exception {
        return Files.readString(Path.of(arquivo), StandardCharsets.UTF_8);
    }

    private void admin(String banco, String comando) throws SQLException {
        try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
            st.execute(comando);
        }
    }

    /** Mesma instância do Postgres de teste, outro banco. */
    private String urlDe(String banco) {
        int barra = urlPadrao.indexOf('/', "jdbc:postgresql://".length());
        int interrogacao = urlPadrao.indexOf('?', barra);
        String resto = interrogacao < 0 ? "" : urlPadrao.substring(interrogacao);
        return urlPadrao.substring(0, barra + 1) + banco + resto;
    }

    /** URL do compose de produção: host, porta e banco, sem parâmetros (o `?options=` do módulo auth é anexado pela configuração). */
    private String urlSemParametros(String banco) {
        String url = urlDe(banco);
        int interrogacao = url.indexOf('?');
        return interrogacao < 0 ? url : url.substring(0, interrogacao);
    }

    /** Banco vazio e sem dono definido, como o `CREATE DATABASE` da VPS, e os papéis criados pelo roles-banco.sql. */
    private void bancoNovoComPapeis(String banco, String migrador, String app) throws Exception {
        admin("postgres", "CREATE DATABASE " + banco);
        admin(banco, sql("scripts/roles-banco.sql").replace("{{banco}}", banco).replace("{{migrador}}", migrador)
                .replace("{{app}}", app).replace("{{senha_migrador}}", SENHA_MIGRADOR).replace("{{senha_app}}", SENHA_APP));
    }

    private void limpar(String banco, String migrador, String app) throws SQLException {
        admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        admin("postgres", "DROP ROLE IF EXISTS " + migrador);
        admin("postgres", "DROP ROLE IF EXISTS " + app);
    }

    private Connection como(String banco, String papel, String senha) throws SQLException {
        return DriverManager.getConnection(urlDe(banco), papel, senha);
    }

    private static String sufixo() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 10);
    }

    /** A API de verdade, no perfil docker: DB_* do app, MIGRATION_DB_* do migrador e PLATAFORMA_PAPEL_APP. */
    private ConfigurableApplicationContext subirApi(String banco, String migrador, String app) {
        return subirApi(banco, migrador, app, contexto -> { });
    }

    private ConfigurableApplicationContext subirApi(String banco, String migrador, String app,
                                                    ApplicationContextInitializer<ConfigurableApplicationContext> inicializador) {
        return new SpringApplicationBuilder(TreinosApiApplication.class)
                .web(WebApplicationType.SERVLET)
                .profiles("test", "docker")
                .initializers(inicializador)
                .properties("server.port=0",
                        "DB_URL=" + urlSemParametros(banco), "DB_USUARIO=" + app, "DB_SENHA=" + SENHA_APP,
                        "MIGRATION_DB_USER=" + migrador, "MIGRATION_DB_PASSWORD=" + SENHA_MIGRADOR,
                        "PLATAFORMA_PAPEL_APP=" + app)
                // Argumento de linha de comando vence o application-test.yml: padrão de produção, fotos desligadas.
                .run("--treinos.fotos.habilitado=false");
    }

    /** Valor em uso de um parâmetro do Postgres (em ms, nos de tempo), lido de pg_settings: o SHOW diria "1min". */
    private static String parametro(Connection c, String nome) throws SQLException {
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("SELECT setting FROM pg_settings WHERE name = '" + nome + "'")) {
            rs.next();
            return rs.getString(1);
        }
    }

    /** Lê o lock_timeout da conexão que o próprio Flyway abriu, antes de cada migration (não fecha a conexão: é dele). */
    private static Callback leitorDoLockTimeout(List<String> lidos) {
        return new Callback() {
            @Override
            public boolean supports(Event evento, Context contexto) {
                return evento == Event.BEFORE_EACH_MIGRATE;
            }

            @Override
            public boolean canHandleInTransaction(Event evento, Context contexto) {
                return true;
            }

            @Override
            public void handle(Event evento, Context contexto) {
                try {
                    lidos.add(parametro(contexto.getConnection(), "lock_timeout"));
                } catch (SQLException e) {
                    throw new IllegalStateException(e);
                }
            }

            @Override
            public String getCallbackName() {
                return "leitor-do-lock-timeout";
            }
        };
    }

    private void assertHistoricosFechadosParaOApp(String banco, String app) throws SQLException {
        try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
            for (String historico : new String[] {"flyway_schema_history", "plataforma.historico_migracao"}) {
                assertThatThrownBy(() -> st.executeQuery("SELECT * FROM " + historico)).as(historico).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("INSERT INTO " + historico + " (installed_rank, description, type, script, checksum, installed_by, execution_time, success)"
                        + " VALUES (9999, 'x', 'SQL', 'x', 0, 'x', 0, true)")).as(historico).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("UPDATE " + historico + " SET success = false")).as(historico).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("DELETE FROM " + historico)).as(historico).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("TRUNCATE " + historico)).as(historico).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("DROP TABLE " + historico)).as(historico).hasMessageContaining("must be owner");
            }
        }
    }

    @Test
    void apiSobeComOMigradorEOAppSoOperaDadosEFicaForaDosHistoricos() throws Exception {
        String sufixo = sufixo();
        String banco = "papeis_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        String outroBanco = "outro_" + sufixo;
        String outroMigrador = "migrador2_" + sufixo;
        String outroApp = "app2_" + sufixo;
        Path novaMigration = Files.createTempDirectory("migration-nova");
        Files.writeString(novaMigration.resolve("V9001__tabela_do_migrador.sql"),
                """
                CREATE TABLE nova_tabela(id bigserial PRIMARY KEY, nome text);
                """);
        try {
            bancoNovoComPapeis(banco, migrador, app);
            bancoNovoComPapeis(outroBanco, outroMigrador, outroApp);

            // 1. Primeira subida: a API roda com o papel de dados; quem cria public e plataforma é o migrador.
            try (ConfigurableApplicationContext api = subirApi(banco, migrador, app)) {
                assertThat(api.isRunning()).isTrue();
            }
            try (Connection c = como(banco, usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                for (String tabela : new String[] {"public.flyway_schema_history", "public.consultoria", "plataforma.historico_migracao", "plataforma.refresh_token"}) {
                    try (var rs = st.executeQuery("SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = '" + tabela + "'::regclass")) {
                        rs.next();
                        assertThat(rs.getString(1)).as("dono de " + tabela).isEqualTo(migrador);
                    }
                }
                try (var rs = st.executeQuery("SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '" + banco + "'")) {
                    rs.next();
                    assertThat(rs.getString(1)).as("dono do banco").isEqualTo(migrador);
                }
                try (var rs = st.executeQuery("SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = '" + app + "'")) {
                    rs.next();
                    assertThat(new boolean[] {rs.getBoolean(1), rs.getBoolean(2), rs.getBoolean(3), rs.getBoolean(4)}).containsOnly(false);
                }
            }
            // Já na primeira subida, sem rodar mais nada: os dois históricos estão fechados.
            assertHistoricosFechadosParaOApp(banco, app);

            // 2. Segunda subida (nada a migrar): continua fechado.
            try (ConfigurableApplicationContext api = subirApi(banco, migrador, app)) {
                assertThat(api.isRunning()).isTrue();
            }
            assertHistoricosFechadosParaOApp(banco, app);

            // 3. Migration nova só com as credenciais do migrador: o app enxerga a tabela nova (privilégios padrão) e a sequência.
            var nova = Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR)
                    .locations("classpath:db/migration", "filesystem:" + novaMigration.toAbsolutePath())
                    .placeholders(Map.of("papelApp", app)).load().migrate();
            assertThat(nova.success).isTrue();
            assertThat(nova.migrationsExecuted).isEqualTo(1);

            // 4. A API (app): dados sim, schema não, histórico não, outro banco não.
            try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
                st.execute("INSERT INTO nova_tabela (nome) VALUES ('tabela criada pelo migrador')");
                try (var rs = st.executeQuery("SELECT count(*) FROM nova_tabela")) {
                    rs.next();
                    assertThat(rs.getInt(1)).isEqualTo(1);
                }
                st.execute("UPDATE nova_tabela SET nome = 'ok'");
                st.execute("DELETE FROM nova_tabela");
                st.execute("SELECT count(*) FROM consultoria");
                st.execute("SELECT count(*) FROM plataforma.refresh_token");
                st.execute("DELETE FROM plataforma.refresh_token");

                assertThatThrownBy(() -> st.execute("CREATE TABLE intruso(id int)")).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("CREATE TABLE plataforma.intruso(id int)")).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("ALTER TABLE nova_tabela ADD COLUMN x int")).hasMessageContaining("must be owner");
                assertThatThrownBy(() -> st.execute("ALTER TABLE plataforma.refresh_token ADD COLUMN x int")).hasMessageContaining("must be owner");
                assertThatThrownBy(() -> st.execute("DROP TABLE nova_tabela")).hasMessageContaining("must be owner");
                assertThatThrownBy(() -> st.execute("TRUNCATE nova_tabela")).hasMessageContaining("permission denied");
                assertThatThrownBy(() -> st.execute("DROP SCHEMA plataforma CASCADE")).hasMessageContaining("must be owner");
            }
            assertHistoricosFechadosParaOApp(banco, app);
            assertThatThrownBy(() -> como(outroBanco, app, SENHA_APP)).hasMessageContaining("permission denied for database");
            assertThatThrownBy(() -> como(outroBanco, migrador, SENHA_MIGRADOR)).hasMessageContaining("permission denied for database");
            assertThatThrownBy(() -> como(banco, outroApp, SENHA_APP)).hasMessageContaining("permission denied for database");
        } finally {
            limpar(banco, migrador, app);
            limpar(outroBanco, outroMigrador, outroApp);
        }
    }

    /**
     * Travas contra sessão parada: o Flyway da API sai com lock_timeout de 60 s (init-sqls do perfil docker) e o do módulo de
     * autenticação também (`options` na URL de migração), a conexão da própria API continua sem limite de espera e o banco
     * novo, criado pelo roles-banco.sql, derruba sessão parada em transação em 10 min.
     */
    @Test
    void flywayTemLockTimeoutDeSessentaSegundosESoEleEOBancoDerrubaSessaoParada() throws Exception {
        String sufixo = sufixo();
        String banco = "travas_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        List<String> lockTimeoutDoFlyway = new CopyOnWriteArrayList<>();
        try {
            bancoNovoComPapeis(banco, migrador, app);
            try (ConfigurableApplicationContext api = subirApi(banco, migrador, app,
                    contexto -> contexto.getBeanFactory().registerSingleton("leitorDoLockTimeout", leitorDoLockTimeout(lockTimeoutDoFlyway)))) {
                assertThat(api.isRunning()).isTrue();
                // Prova que o leitor rodou (todas as migrations) e que todas viram 60 s (60000 ms); lista vazia seria teste sem efeito.
                assertThat(lockTimeoutDoFlyway).isNotEmpty().containsOnly("60000");
                // O limite é só do Flyway: o datasource da API segue com o padrão do Postgres (0 = esperar).
                try (Connection c = api.getBean(DataSource.class).getConnection()) {
                    assertThat(parametro(c, "lock_timeout")).isEqualTo("0");
                }
                // O módulo de autenticação migra o schema plataforma com um Flyway próprio, que não lê init-sqls: o limite vem do
                // `options` na URL dele. Abre uma conexão com a URL que o módulo recebeu da configuração (não uma montada aqui).
                String urlDoModulo = api.getBean(AuthProperties.class).migracao().url();
                assertThat(urlDoModulo).isNotBlank().contains("options=");
                try (Connection c = DriverManager.getConnection(urlDoModulo, migrador, SENHA_MIGRADOR)) {
                    assertThat(parametro(c, "lock_timeout")).isEqualTo("60000");
                }
            }
            try (Connection c = como(banco, app, SENHA_APP)) {
                assertThat(parametro(c, "idle_in_transaction_session_timeout")).isEqualTo("600000");
            }
        } finally {
            limpar(banco, migrador, app);
        }
    }

    /** O callback roda a cada subida, também sem migration nova: se alguém reabrir o histórico, a próxima subida fecha. */
    @Test
    void callbackFechaOHistoricoDeNovoMesmoSemMigrationNova() throws Exception {
        String sufixo = sufixo();
        String banco = "novo_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        try {
            bancoNovoComPapeis(banco, migrador, app);
            Map<String, String> papel = Map.of("papelApp", app);

            var primeira = Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR).locations("classpath:db/migration")
                    .placeholders(papel).load().migrate();
            assertThat(primeira.success).isTrue();
            // V112 regras de atenção, V113 cardio na biblioteca e V114 exceção por aluno (renumeradas de V190, V199 e V191 no merge da leva 1); V115 origem da receita; V116 texto de "Outro" no plano da inscrição; V117 funcionalidades das consultorias existentes; V118 formato JPG e PNG da importação assistida; V119 paleta de 10 cores das tags de aluno; V120 pedidos de cadastro pendentes de confirmação por e-mail; V121 cor das tags de aluno em hex; V122 execução e fim do treino; V123 agenda: lembretes do evento e histórico do compromisso; V124 inadimplência (aviso e pausa automática, ajuste de cobrança, aviso_de_atraso); V125 totais de volume e séries; V126 perfil com a trava "Só os próprios alunos"; V128 cardios padrão na biblioteca; V129 redes do aluno na comunidade; V130 chia, ovo e pão nas dietas padrão; V131 placas na série, placas por exercício do aluno e troca livre do exercício; V137 modo do editor de treino (número provisório, renumerar no merge: V132 e V133 são da frente restricoes-do-aluno); V138 lista de espera da landing; V139 onboarding: plano escondível da inscrição, aluno sem senha com código por e-mail e link público da anamnese; V140 reengajamento automático (configuração e avisos por sumiço); V141 inadimplência, onda final (push do atraso e da pausa, regra "Pagamento atrasado"); V142 pesquisa de satisfação (configuração, convites, respostas e a regra de atenção NOTA_BAIXA); V143 layouts de comunicação (#TAGS#) e contratos ricos; V144 fontes novas do nome da marca; V146 várias contas por e-mail (único por consultoria e a escolha da conta; não há V145); V147 convites de equipe pendentes vencem (o link passa a ir só ao e-mail); V148 código de 6 dígitos do aceite do convite de equipe. V149 código de suporte da Central e autor de suporte na auditoria. V150 novidades vistas do painel. V151 mais quatro fontes do nome da marca. V152 atualizações recorrentes (aditiva: item do fim por pasta e lista padrão). V153 fecha as atualizações recorrentes (toda ocorrência vira linha; item_id obrigatório; sai o UNIQUE (pasta_id)). V154 índice das pastas abertas por fim (Início). V155 medidas caseiras da dieta (lote 3A). V156 direitos_locais.contratacao_id anulável. V157 saída durável para a Central. V158 dados de cobrança do cadastro e direitos_locais.teste_ja_usado. V159 marca dados de cobrança pendentes. V160 indica itens criados na montagem. V161 TACO como base de leitura direta (NA e vazio = nulo, sódio, 472 e 540 "Feijoada"). V166 campos alterados na auditoria (só nomes). V167 meta de água definida pelo treinador (`meta_de_agua_do_aluno`). V168 carga extra e equipamento na série. V169 exames de sangue e V170 marcadores. V171 fotos antigas do aluno (tabela foto_historica). V172 quem viu a nota no treino (coluna visto_por). V173 notificações e V174 comunicados da Central. V175 a V180 assistente de IA. V183 sessão só-guia na conclusão. V184 backfill das permissões de fotos antigas e exames no Treinador padrão (função e gatilho). V185 vários arquivos por exame. V200 cadastro manual de interessado (origem_cadastro e criada_por). V202 montagem do aparelho. V203 cor personalizada da agenda. V210 tipo do compromisso da agenda. V211 agenda com nome repetido (sai o índice único do nome). V212 link de pagamento antes do aceite (inscricao_cobranca, PAGO_ONLINE). V213 aluno_id dos filhos do exame amarrado ao exame. V214 lembrete diário. V215 marca das boas-vindas ao cliente (direitos_locais). V700 Google Agenda (conexão, fila e gatilho no compromisso; número provisório). V238 alunos anotam aquecimento e feeder. V242 proposta de alteração do Over; V243 temporadas da gamificação (histórico por aluno). V244 suspensão do Over. V245 e V246 campeonatos de marca (tentativas com vídeo, colunas novas do desafio e do participante; medalhas). V247 reserva de crédito da leitura com IA. V248 prazo de acesso e oferta de inscrição (E5). V249 e V250: posts da consultoria e as imagens deles. V260 transições da sessão concluída (V251 a V259 livres para outras frentes; número provisório). V270 aparelhos do aluno e anilhas do adicional (número provisório). número provisório). V290 perfil profissional público e V291 a foto dele (números provisórios). V295 motivo do não envio e falha das automações (número provisório). V296 hash do CPF do responsável no contrato (número provisório). V297 segunda logo da consultoria, para fundo escuro (V363 é de outra branch). V298 posts escritos pela IA e a revisão antes de baixar. V299 temas de hoje dos posts (tabela global). V300 último sinal de treino ao vivo, "Treinando agora" (número provisório). V301 a escolha do aluno no "Treinando agora" (número provisório). V330 e V331: avaliação física em blocos e coleta (números provisórios). V350 reserva online (disponibilidade e links) e V351 as reservas, V352 a FK da disponibilidade (números provisórios). V353 a opção da ficha "não usar IA com os dados de saúde" (número provisório). V360 a V362 fontes do Over (números provisórios). V363 citações da resposta do Over (número provisório). V364 seção do "Como eu trabalho" e chave das sugestões; V365 as sugestões do Over (números provisórios). V367 meta de peso em kg do aluno. V368 registro de cardio. V369 versão do app por usuário (número provisório). V371 dia da retomada das cobranças depois de teste encerrado (número provisório). V372 ranking para todos, aviso e recordes em destaque. V393 "O que você recebe" e plano destacado do perfil profissional; V394 a capa dele (números provisórios). V395 receitas de cardio (Java; número provisório). V401 profissão do aluno e V402 destino PROFISSAO nas pendências da anamnese (números provisórios). V411 avisos de interessado: preferências de push em usuario e três tipos no CHECK de push_envio (número provisório). V421 contatos dos interessados (tabela inscricao_contato), V422 perguntas em destaque (coluna em consultoria) e V423 "Chamar de novo em" (coluna em inscricao) (números provisórios). V441 a V443 conversas do WhatsApp: conexão, conversa e mensagem (números provisórios). V541 momentos do ciclo menstrual (tabela ciclo_momento) e V542 o que o treinador vê, a data do aceite e o convite (colunas em aluno) (números provisórios). V561 materiais dos posts. V601 a V606 Movimentações do financeiro (categorias, contas, conta padrão, transferências, repetição e colunas anuláveis; números provisórios). V607 e V608 Google Agenda de ida e volta (vínculo, código de erro e colunas da conexão e do evento; a FK do vínculo sozinha), V609 academia do aluno, V610 valor previsto do lançamento e V611 mídia do treino apagada; V612 dados das contas do financeiro (colunas nulas). V613 vídeo do exercício (a V612 é do financeiro); V614 estilo do elo (colunas com DEFAULT). V615 marca do registro feito no plano anterior (colunas com DEFAULT em execucao_serie, mobilidade_registro e registro_cardio). V616 outras agendas do Google, só leitura (colunas na conexão; só aditiva). V617 a V621: página pública da consultoria (colunas em vitrine_configuracao), avaliação do aluno, o "sim" das fotos no aluno, antes e depois e a capa. V622: link para retirar a avaliação por e-mail. V623 "Em alta" dos posts. V626 tarefas do treinador. V627 cuidados de saúde e V628 ciclo com dia, energia, sono e humor (renumeradas em 01/01/2027). V631 desconto por N cobranças e pagamento parcial (só colunas anuláveis). V632 a caixa de eventos das conversas do WhatsApp (e recebe_desde na conexão), V633 a fila de envio e V634 o arquivo das mensagens. V639 porcentagem do repasse por membro (coluna anulável em usuario). V640 a data em que a aluna escolheu o que o treinador vê do ciclo (coluna em aluno). V650 os alimentos mantidos apesar do alerta de alérgeno. V670 a conversa do WhatsApp escondida do aluno. V671 o responsável e a porcentagem de antes de cada troca, para o repasse de mês fechado. V672 a V676 conversas antigas, respostas prontas, modelo enviado, cadastro pela Meta e quem foi removido das conversas (tabelas novas; números provisórios).
            assertThat(primeira.migrationsExecuted).isEqualTo(307);
            try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
                assertThatThrownBy(() -> st.executeQuery("SELECT * FROM flyway_schema_history")).hasMessageContaining("permission denied");
                // V120: a tabela global dos pedidos de cadastro chega ao app pelos privilégios padrão (lê e apaga; a limpeza é do app).
                st.execute("UPDATE agente_proposta_de_plano SET situacao = situacao WHERE false"); // V242
                st.execute("UPDATE agente_suspensao SET ate = now() WHERE false"); // V244
                // V441 a V443, V632 a V634, V670 e V672 a V676: as conversas do WhatsApp chegam ao app pelos privilégios padrão (grava, lê, corrige e apaga).
                for (String tabela : new String[] {"whatsapp_conversas_conexao", "whatsapp_conversa", "whatsapp_mensagem",
                        "whatsapp_conversas_evento", "whatsapp_conversas_envio", "whatsapp_midia", "whatsapp_conversa_escondida",
                        "whatsapp_conversas_sincronizacao", "whatsapp_resposta_pronta", "whatsapp_conversas_modelo",
                        "whatsapp_conversas_cadastro", "whatsapp_conversas_removido"}) {
                    st.execute("INSERT INTO " + tabela + " SELECT * FROM " + tabela + " WHERE false");
                    st.execute("UPDATE " + tabela + " SET consultoria_id = consultoria_id WHERE false");
                    st.execute("DELETE FROM " + tabela + " WHERE false");
                }
                // V369: a última versão do app (grava, corrige, lê e apaga na anonimização).
                st.execute("INSERT INTO versao_do_app SELECT * FROM versao_do_app WHERE false");
                st.execute("UPDATE versao_do_app SET avisado_em = now() WHERE false");
                st.execute("DELETE FROM versao_do_app WHERE false");
                // V360 a V362 e V365: as fontes e as sugestões do Over chegam ao app pelos privilégios padrão (grava, lê, corrige e apaga).
                for (String tabela : new String[] {"agente_fonte", "agente_fonte_trecho", "agente_fonte_arquivo", "agente_sugestao"}) {
                    st.execute("INSERT INTO " + tabela + " SELECT * FROM " + tabela + " WHERE false");
                    st.execute("UPDATE " + tabela + " SET consultoria_id = consultoria_id WHERE false");
                    st.execute("DELETE FROM " + tabela + " WHERE false");
                }
                st.execute("SELECT count(*) FROM cadastro_pendente");
                st.execute("DELETE FROM cadastro_pendente WHERE false");
                // V169 e V170: os exames de sangue e os marcadores chegam ao app pelos privilégios padrão.
                st.execute("SELECT count(*) FROM exame");
                st.execute("DELETE FROM exame_arquivo WHERE false");
                st.execute("UPDATE exame_marcador SET valor = valor WHERE false");
                // V157: a saída durável para a Central chega ao app pelos privilégios padrão (insere, reserva e atualiza).
                st.execute("SELECT count(*) FROM central_saida");
                st.execute("UPDATE central_saida SET situacao = situacao WHERE false");
                st.execute("DELETE FROM central_saida WHERE false");
                // V122: as tabelas novas da execução do treino chegam ao app do mesmo jeito.
                st.execute("SELECT count(*) FROM nota_de_exercicio");
                st.execute("SELECT count(*) FROM sessao_midia");
                st.execute("UPDATE push_envio SET corpo = NULL, referencia = referencia WHERE false");
                st.execute("SELECT count(*) FROM aviso_nota_no_treino");
                // V171: a tabela das fotos antigas do aluno chega ao app pelos privilégios padrão (grava e apaga).
                st.execute("SELECT count(*) FROM foto_historica");
                st.execute("DELETE FROM foto_historica WHERE false");
                // V143: layout_envio chega ao app pelos privilégios padrão.
                st.execute("SELECT count(*) FROM layout_envio");
                // V149: o código de suporte da Central chega ao app pelos privilégios padrão (grava, consome e encerra).
                st.execute("UPDATE suporte_codigo SET encerrado_em = now() WHERE false");
                // V150: as novidades vistas chegam ao app pelos privilégios padrão (grava e lê; as linhas saem com o usuário).
                st.execute("INSERT INTO novidade_vista SELECT * FROM novidade_vista WHERE false");
                st.execute("INSERT INTO primeiros_passos_marca SELECT * FROM primeiros_passos_marca WHERE false");
                st.execute("UPDATE usuario SET novidades_adiadas_ate = NULL WHERE false");
                // V173 e V174: o sino e os comunicados da Central chegam ao app pelos privilégios padrão (grava, marca lida, limpa os antigos).
                st.execute("INSERT INTO notificacao SELECT * FROM notificacao WHERE false");
                st.execute("UPDATE notificacao SET lida_em = now() WHERE false");
                st.execute("DELETE FROM notificacao WHERE false");
                st.execute("INSERT INTO comunicado SELECT * FROM comunicado WHERE false");
                st.execute("DELETE FROM comunicado WHERE false");
                st.execute("INSERT INTO comunicado_leitura SELECT * FROM comunicado_leitura WHERE false");
                // V561: os materiais da Central (o job grava, marca encerrado e apaga).
                st.execute("INSERT INTO material SELECT * FROM material WHERE false");
                st.execute("INSERT INTO material_arquivo SELECT * FROM material_arquivo WHERE false");
                st.execute("UPDATE material SET encerrado_em = now() WHERE false");
                st.execute("DELETE FROM material WHERE false");
                // V623: "Em alta" (o job reserva o dia, grava e apaga; o retrato da Central é uma linha trocada).
                st.execute("INSERT INTO em_alta_do_dia SELECT * FROM em_alta_do_dia WHERE false");
                st.execute("UPDATE em_alta_do_dia SET itens = '[]' WHERE false");
                st.execute("DELETE FROM em_alta_do_dia WHERE false");
                st.execute("INSERT INTO em_alta_da_equipe SELECT * FROM em_alta_da_equipe WHERE false");
                st.execute("UPDATE em_alta_da_equipe SET itens = '[]' WHERE false");
                // V152: os itens de atualização chegam ao app pelos privilégios padrão (grava, troca, remove e apaga a lista padrão).
                st.execute("INSERT INTO atualizacao_item SELECT * FROM atualizacao_item WHERE false");
                st.execute("UPDATE atualizacao_item SET removido_em = now() WHERE false");
                st.execute("DELETE FROM atualizacao_item WHERE false");
                st.execute("UPDATE atualizacao SET item_id = item_id, sequencia = sequencia WHERE false");
            }

            admin(banco, "GRANT SELECT, INSERT, UPDATE, DELETE ON public.flyway_schema_history TO " + app);
            try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
                st.execute("SELECT count(*) FROM flyway_schema_history");
            }
            var segunda = Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR).locations("classpath:db/migration")
                    .placeholders(papel).load().migrate();
            assertThat(segunda.success).isTrue();
            assertThat(segunda.migrationsExecuted).isZero();
            try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
                assertThatThrownBy(() -> st.executeQuery("SELECT * FROM flyway_schema_history")).hasMessageContaining("permission denied");
            }
        } finally {
            limpar(banco, migrador, app);
        }
    }

    @Test
    void semPapelInformadoOCallbackNaoFazNada() throws Exception {
        String sufixo = sufixo();
        String banco = "vazio_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        try {
            bancoNovoComPapeis(banco, migrador, app);
            Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR).locations("classpath:db/migration")
                    .placeholders(Map.of("papelApp", "")).load().migrate();
            try (Connection c = como(banco, app, SENHA_APP); Statement st = c.createStatement()) {
                st.execute("SELECT count(*) FROM flyway_schema_history");
            }
        } finally {
            limpar(banco, migrador, app);
        }
    }

    /** Sem separação de papéis (API e Flyway no mesmo usuário) o callback não pode tirar o acesso do dono da tabela. */
    @Test
    void papelIgualAoDoFlywayNaoTiraOAcessoDoDono() throws Exception {
        String sufixo = sufixo();
        String banco = "mesmo_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        try {
            bancoNovoComPapeis(banco, migrador, app);
            for (int vez = 0; vez < 2; vez++) {
                var r = Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR).locations("classpath:db/migration")
                        .placeholders(Map.of("papelApp", migrador)).load().migrate();
                assertThat(r.success).isTrue();
            }
            try (Connection c = como(banco, migrador, SENHA_MIGRADOR); Statement st = c.createStatement()) {
                st.execute("SELECT count(*) FROM flyway_schema_history");
            }
        } finally {
            limpar(banco, migrador, app);
        }
    }

    @Test
    void papelInformadoQueNaoExisteFalhaASubida() throws Exception {
        String sufixo = sufixo();
        String banco = "inexistente_" + sufixo;
        String migrador = "migrador_" + sufixo;
        String app = "app_" + sufixo;
        try {
            bancoNovoComPapeis(banco, migrador, app);
            assertThatThrownBy(() -> Flyway.configure().dataSource(urlDe(banco), migrador, SENHA_MIGRADOR).locations("classpath:db/migration")
                    .placeholders(Map.of("papelApp", "papel_que_nao_existe_" + sufixo)).load().migrate())
                    .hasMessageContaining("papel_que_nao_existe_");
        } finally {
            limpar(banco, migrador, app);
        }
    }
}
