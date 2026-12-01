package br.com.treinos.api.migration;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import db.migration.V128__cardios_padrao_na_biblioteca;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.configuration.FluentConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * V128: toda consultoria ganha Bike, Caminhada e Corrida (CARDIO, com o tipo) que ainda não tem pelo nome, sem caixa e
 * contando os excluídos; rodar de novo não cria nada. Outro banco na mesma instância: migra até a V124 (a V125 a V127 de
 * outras frentes, quando existirem, entram junto com a V128), grava as linhas e aplica até a V128. A consultoria nova recebe a
 * mesma lista no cadastro ({@code ReceitaService.garantirPadrao}). Só dados fictícios.
 */
@AutoConfigureMockMvc
class CardiosPadraoMigrationTest extends AbstractIntegrationTest {

    private static final UUID SEM_CARDIO = UUID.randomUUID();
    private static final UUID COM_BIKE = UUID.randomUUID();
    private static final UUID COM_CORRIDA_EXCLUIDA = UUID.randomUUID();

    @Value("${spring.datasource.url}") String urlPadrao;
    @Value("${spring.datasource.username}") String usuarioAdmin;
    @Value("${spring.datasource.password}") String senhaAdmin;
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;

    @Test
    void criaSoOQueFaltaSemDuplicarNemVoltarOExcluidoEEIdempotente() throws Exception {
        String banco = "v128_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        try {
            admin("postgres", "CREATE DATABASE " + banco);
            flyway(banco).target("124").load().migrate();
            try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
                for (UUID id : new UUID[] {SEM_CARDIO, COM_BIKE, COM_CORRIDA_EXCLUIDA}) {
                    st.execute("insert into consultoria(id, nome, slug) values ('" + id + "', 'Consultoria fictícia V128', 'v128-" + id + "')");
                }
                // O "bike" do treinador (outra caixa, sem tipo) fica como está; a "Corrida" excluída não volta.
                st.execute("insert into exercicio(id, consultoria_id, nome, modalidade) values (gen_random_uuid(), '" + COM_BIKE + "', 'bike', 'CARDIO')");
                st.execute("insert into exercicio(id, consultoria_id, nome, modalidade, ativo) values (gen_random_uuid(), '" + COM_CORRIDA_EXCLUIDA
                        + "', 'Corrida', 'CARDIO', false)");

                flyway(banco).target("128").load().migrate();
                conferir(c);

                for (UUID id : new UUID[] {SEM_CARDIO, COM_BIKE, COM_CORRIDA_EXCLUIDA}) {
                    assertThat(V128__cardios_padrao_na_biblioteca.gravarFaltantes(c, id)).isZero();
                }
                conferir(c);
            }
        } finally {
            admin("postgres", "DROP DATABASE IF EXISTS " + banco + " WITH (FORCE)");
        }
    }

    @Test
    void consultoriaNovaJaTemOsCardiosComOTipo() throws Exception {
        ApiDeTeste api = new ApiDeTeste(mvc, json);
        JsonNode treinador = api.novoTreinador();
        List<String> cardios = new ArrayList<>();
        for (JsonNode e : api.get("/exercicios", treinador, 200)) {
            if ("CARDIO".equals(e.get("modalidade").asString())) cardios.add(e.get("nome").asString() + "/" + e.get("tipoDeCardio").asString());
        }
        assertThat(cardios).containsExactlyInAnyOrder("Bike/BIKE", "Caminhada/OUTRO", "Corrida/CORRIDA_AO_AR_LIVRE");
    }

    private static void conferir(Connection c) throws SQLException {
        assertThat(linhas(c, SEM_CARDIO)).containsExactly(
                "Bike|CARDIO|MANUAL|BIKE|true", "Caminhada|CARDIO|MANUAL|OUTRO|true", "Corrida|CARDIO|MANUAL|CORRIDA_AO_AR_LIVRE|true");
        assertThat(linhas(c, COM_BIKE)).containsExactly(
                "bike|CARDIO|MANUAL|null|true", "Caminhada|CARDIO|MANUAL|OUTRO|true", "Corrida|CARDIO|MANUAL|CORRIDA_AO_AR_LIVRE|true");
        assertThat(linhas(c, COM_CORRIDA_EXCLUIDA)).containsExactly(
                "Bike|CARDIO|MANUAL|BIKE|true", "Caminhada|CARDIO|MANUAL|OUTRO|true", "Corrida|CARDIO|MANUAL|null|false");
    }

    /** "nome|modalidade|origem|tipo|ativo" de cada exercício da consultoria, pelo nome. */
    private static List<String> linhas(Connection c, UUID consultoria) throws SQLException {
        List<String> linhas = new ArrayList<>();
        try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery("select nome, modalidade, origem, tipo_de_cardio, ativo "
                + "from exercicio where consultoria_id = '" + consultoria + "' order by lower(nome)")) {
            while (rs.next()) {
                linhas.add(rs.getString(1) + "|" + rs.getString(2) + "|" + rs.getString(3) + "|" + rs.getString(4) + "|" + rs.getBoolean(5));
            }
        }
        return linhas;
    }

    private FluentConfiguration flyway(String banco) {
        return Flyway.configure().dataSource(urlDe(banco), usuarioAdmin, senhaAdmin)
                .locations("classpath:db/migration").placeholders(Map.of("papelApp", ""));
    }

    private void admin(String banco, String comando) throws Exception {
        try (Connection c = DriverManager.getConnection(urlDe(banco), usuarioAdmin, senhaAdmin); Statement st = c.createStatement()) {
            st.execute(comando);
        }
    }

    private String urlDe(String banco) {
        int barra = urlPadrao.indexOf('/', "jdbc:postgresql://".length());
        int interrogacao = urlPadrao.indexOf('?', barra);
        String resto = interrogacao < 0 ? "" : urlPadrao.substring(interrogacao);
        return urlPadrao.substring(0, barra + 1) + banco + resto;
    }
}
