package br.com.treinos.api.receitas;

import br.com.treinos.api.AbstractIntegrationTest;
import br.com.treinos.api.ApiDeTeste;
import br.com.treinos.api.biblioteca.SuplementosPadrao;
import br.com.treinos.api.biblioteca.WheyDoRotulo;
import br.com.treinos.api.receitas.DietasPadrao.Nutrientes;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import db.migration.V062__dietas_padrao;
import db.migration.V130__chia_ovo_e_pao_nas_dietas_padrao;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Consultoria nova recebe as dietas com alimento do catálogo; repetir não duplica nem mexe no que o treinador tem. */
@AutoConfigureMockMvc
class DietasPadraoIntegrationTest extends AbstractIntegrationTest {

    private static final Set<String> MANUAIS = Set.of(
            "Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi)",
            "Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate)");
    private static final String FRANGO = "Frango, peito, sem pele, grelhado";
    private static final String OVO = "Ovo, de galinha, inteiro, cozido/10minutos";
    private static final String ARROZ = "Arroz, tipo 1, cozido";
    private static final String BANANA = "Banana, prata, crua";

    @Autowired private MockMvc mvc;
    @Autowired private JsonMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DataSource dataSource;
    @Autowired private ReceitaService receitas;

    @Test
    void consultoriaNovaResolveOAlimentoENaoDuplica() throws Exception {
        UUID consultoria = consultoriaNova();
        assertThat(contarReceitas(consultoria)).isEqualTo(SemanasPadrao.totalNaConsultoriaNova());
        assertThat(jdbc.queryForObject("select count(*) from receita where consultoria_id = ? and tipo = 'PLANO_DIETA' "
                + "and pasta_id is not null", Long.class, consultoria)).isZero();
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            conferirDieta(consultoria, modelo.nome(), Set.of());
        }
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria,
                "Peito de frango grelhado")).isZero();
        assertThat(jdbc.queryForObject("select codigo_fonte from catalogo_alimento where nome = ?", String.class, FRANGO))
                .isEqualTo("410");

        long receitasAntes = contarReceitas(consultoria);
        long alimentosAntes = contar("select count(*) from alimento where consultoria_id = ?", consultoria);
        TenantContext.executarComo(consultoria, () -> {
            receitas.garantirPadrao();
            return null;
        });
        assertThat(contarReceitas(consultoria)).isEqualTo(receitasAntes);
        assertThat(contar("select count(*) from alimento where consultoria_id = ?", consultoria)).isEqualTo(alimentosAntes);

        assertThat(jdbc.update("update alimento set kcal = 1 where consultoria_id = ? and nome = ?", consultoria, ARROZ))
                .isEqualTo(1);
        TenantContext.executarComo(consultoria, () -> {
            receitas.garantirPadrao();
            return null;
        });
        assertThat(kcalDe(consultoria, ARROZ)).isEqualByComparingTo("1");
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria, ARROZ))
                .isEqualTo(1L);
    }

    @Test
    void migrationNaoDuplicaENaoAlteraOAlimentoDoTreinador() throws Exception {
        UUID consultoria = consultoriaNova();
        assertThat(jdbc.update("update alimento set kcal = 1 where consultoria_id = ? and nome = ?", consultoria, ARROZ))
                .isEqualTo(1);
        assertThat(jdbc.update("update alimento set ativo = false where consultoria_id = ? and nome = ?", consultoria, BANANA))
                .isEqualTo(1);
        jdbc.update("delete from alimento where consultoria_id = ? and origem = 'CATALOGO' and nome not in (?, ?)",
                consultoria, ARROZ, BANANA);
        apagarAsDietas(consultoria);
        jdbc.update("delete from alimento where consultoria_id = ? and tipo = 'SUPLEMENTO'", consultoria);

        try (Connection conexao = dataSource.getConnection()) {
            V062__dietas_padrao.aplicar(conexao, consultoria);
        }
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and tipo = 'SUPLEMENTO'", consultoria))
                .isEqualTo(SuplementosPadrao.itens(json).size() + 1L);
        assertThat(kcalDe(consultoria, ARROZ)).isEqualByComparingTo("1");
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria, ARROZ))
                .isEqualTo(1L);
        assertThat(jdbc.queryForObject("select ativo from alimento where consultoria_id = ? and nome = ?", Boolean.class,
                consultoria, BANANA)).isFalse();
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria, BANANA))
                .isEqualTo(1L);
        assertThat(kcalDe(consultoria, FRANGO)).isEqualByComparingTo(kcalDoCatalogo(FRANGO));
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            conferirDieta(consultoria, modelo.nome(), Set.of(ARROZ));
        }
        long receitasAntes = contarReceitas(consultoria);
        long alimentosAntes = contar("select count(*) from alimento where consultoria_id = ?", consultoria);
        try (Connection conexao = dataSource.getConnection()) {
            V062__dietas_padrao.aplicar(conexao, consultoria);
        }
        assertThat(contarReceitas(consultoria)).isEqualTo(receitasAntes);
        assertThat(contar("select count(*) from alimento where consultoria_id = ?", consultoria)).isEqualTo(alimentosAntes);
        assertThat(kcalDe(consultoria, ARROZ)).isEqualByComparingTo("1");
    }

    /**
     * Itens que abrem sem kcal num modelo pronto e ainda não têm fonte (lista em
     * {@code docs/planos/modelos-de-dieta-itens-sem-valor-01-12.md}). Valor sem fonte não entra: o item fica aqui até
     * o Gustavo trazer a fonte. A comparação é por igualdade: item novo sem valor falha, e item corrigido sai da lista.
     */
    private static final Map<String, String> PENDENTES_SEM_FONTE = Map.of(
            // Manual: é uma escolha entre várias frutas, não um alimento; fica sem valor (Gustavo, 01/12).
            "Frutas (mamão, abacaxi, melão, morango, maçã ou kiwi)", "manual",
            // Manual: escolha entre vários legumes, pelo mesmo motivo das frutas.
            "Legumes (brócolis, abobrinha, chuchu, beterraba, vagem ou tomate)", "manual");

    @Test
    void todoModeloProntoAbreComKcalEmTodosOsItensMenosOsPendentesSemFonte() throws Exception {
        UUID consultoria = consultoriaNova();
        Map<String, String> semValor = new TreeMap<>();
        StringBuilder lista = new StringBuilder("| Modelo | Item | Quantidade | Unidade | Motivo |\n|---|---|---|---|---|\n");
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            String corpo = jdbc.queryForObject("select conteudo from receita where consultoria_id = ? "
                    + "and tipo = 'PLANO_DIETA' and origem = 'PADRAO' and nome = ?", String.class, consultoria, modelo.nome());
            DietasPadrao.cadaItem(json.readValue(corpo, ConteudoDieta.class), item -> {
                if (item.kcal() != null) {
                    return;
                }
                String motivo = motivoSemKcal(item);
                semValor.put(item.nome(), motivo);
                lista.append("| ").append(modelo.nome()).append(" | ").append(item.nome()).append(" | ")
                        .append(item.quantidade().stripTrailingZeros().toPlainString()).append(" | ")
                        .append(item.unidade()).append(" | ").append(motivo).append(" |\n");
            });
        }
        // A lista por modelo sai em target/ para conferir a tabela do plano sem rodar SQL à mão.
        Files.writeString(Path.of("target", "dietas-padrao-itens-sem-valor.md"), lista);
        assertThat(semValor).as(lista.toString()).isEqualTo(PENDENTES_SEM_FONTE);
        // Total da lista do plano (soma por modelo, só frutas e legumes): mais uma ocorrência de um pendente também falha; corrigir baixa o número.
        assertThat(lista.toString().lines().count() - 2).as(lista.toString()).isEqualTo(36);
    }

    /**
     * V130 numa consultoria que tinha as dietas de antes (chia e pão manuais, ovo sem gramas por unidade): preenche só o item
     * do modelo que segue sem kcal, não mexe no que o treinador editou nem na receita da consultoria, e não repete.
     */
    @Test
    void v133PreencheChiaEOvoDasReceitasPadraoQueJaExistiam() throws Exception {
        UUID consultoria = consultoriaNova();
        String ovo = V130__chia_ovo_e_pao_nas_dietas_padrao.OVO;
        String chia = V130__chia_ovo_e_pao_nas_dietas_padrao.CHIA;
        String pao = V130__chia_ovo_e_pao_nas_dietas_padrao.PAO;
        assertThat(jdbc.update("update alimento set gramas_por_unidade = null where consultoria_id = ? and nome = ?",
                consultoria, ovo)).isEqualTo(1);
        assertThat(jdbc.update("delete from alimento where consultoria_id = ? and nome = ?", consultoria, chia))
                .isEqualTo(1);
        assertThat(jdbc.update("delete from alimento where consultoria_id = ? and nome = ?", consultoria, pao))
                .isEqualTo(1);
        String primeira = DietasPadrao.modelos().get(0).nome();
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            ConteudoDieta antigo = conteudoPadrao(consultoria, modelo.nome()).comItens(item -> comoAntes(item, ovo, chia, pao));
            jdbc.update("update receita set conteudo = cast(? as jsonb) where consultoria_id = ? and nome = ? "
                    + "and origem = 'PADRAO' and tipo = 'PLANO_DIETA'", json.writeValueAsString(antigo), consultoria,
                    modelo.nome());
        }
        // O treinador pôs kcal à mão num item de chia da primeira dieta: fica como está.
        ConteudoDieta daPrimeira = conteudoPadrao(consultoria, primeira);
        UUID[] alvo = {null};
        DietasPadrao.cadaItem(daPrimeira, item -> {
            if (alvo[0] == null && "Semente de chia".equals(item.nome())) {
                alvo[0] = item.uid();
            }
        });
        UUID uidEditado = alvo[0];
        assertThat(uidEditado).isNotNull();
        ConteudoDieta comEdicao = daPrimeira.comItens(item -> item.uid().equals(uidEditado) ? new Item(item.uid(), null,
                item.nome(), item.quantidade(), item.unidade(), BigDecimal.ONE, null, null, null, true) : item);
        jdbc.update("update receita set conteudo = cast(? as jsonb) where consultoria_id = ? and nome = ? "
                + "and origem = 'PADRAO'", json.writeValueAsString(comEdicao), consultoria, primeira);
        // A cópia da equipe (origem CONSULTORIA) com o mesmo conteúdo antigo não é lida.
        String copia = json.writeValueAsString(comEdicao);
        jdbc.update("insert into receita (id, consultoria_id, tipo, nome, conteudo, ordem, origem) "
                + "values (?, ?, 'PLANO_DIETA', ?, cast(? as jsonb), 999, 'CONSULTORIA')", UUID.randomUUID(), consultoria,
                primeira, copia);

        try (Connection conexao = dataSource.getConnection()) {
            V130__chia_ovo_e_pao_nas_dietas_padrao.aplicar(conexao, consultoria);
        }
        long versoes = contar("select sum(versao) from receita where consultoria_id = ?", consultoria);
        try (Connection conexao = dataSource.getConnection()) {
            V130__chia_ovo_e_pao_nas_dietas_padrao.aplicar(conexao, consultoria);
        }
        assertThat(contar("select sum(versao) from receita where consultoria_id = ?", consultoria)).isEqualTo(versoes);
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria, chia))
                .isEqualTo(1L);
        assertThat(jdbc.queryForObject("select gramas_por_unidade from alimento where consultoria_id = ? and nome = ?",
                BigDecimal.class, consultoria, pao)).isEqualByComparingTo("25");
        assertThat(jdbc.queryForObject("select gramas_por_unidade from alimento where consultoria_id = ? and nome = ?",
                BigDecimal.class, consultoria, ovo)).isEqualByComparingTo("50");
        assertThat(jdbc.queryForObject("select conteudo::text from receita where consultoria_id = ? "
                + "and origem = 'CONSULTORIA' and nome = ?", String.class, consultoria, primeira))
                .isEqualTo(jdbc.queryForObject("select cast(? as jsonb)::text", String.class, copia));
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            DietasPadrao.cadaItem(conteudoPadrao(consultoria, modelo.nome()), item -> {
                if (item.uid().equals(uidEditado)) {
                    assertThat(item.kcal()).isEqualByComparingTo("1");
                    assertThat(item.nome()).isEqualTo("Semente de chia");
                } else if (ovo.equals(item.nome()) || chia.equals(item.nome()) || pao.equals(item.nome())) {
                    assertThat(item.manual()).isFalse();
                    conferirItem(consultoria, item, Set.of());
                } else {
                    assertThat(item.nome()).isNotIn("Semente de chia", "Pão de forma branco");
                }
            });
        }
    }

    /** Item como as dietas eram gravadas antes da V130. */
    private static Item comoAntes(Item item, String ovo, String chia, String pao) {
        if (pao.equals(item.nome())) {
            return new Item(item.uid(), null, "Pão de forma branco", item.quantidade(), item.unidade(), null, null, null,
                    null, true);
        }
        if (chia.equals(item.nome())) {
            return new Item(item.uid(), null, "Semente de chia", item.quantidade(), item.unidade(), null, null, null,
                    null, true);
        }
        if (ovo.equals(item.nome())) {
            return new Item(item.uid(), item.alimentoId(), item.nome(), item.quantidade(), item.unidade(), null, null,
                    null, null, false);
        }
        return item;
    }

    private ConteudoDieta conteudoPadrao(UUID consultoria, String nome) {
        return json.readValue(jdbc.queryForObject("select conteudo from receita where consultoria_id = ? "
                + "and tipo = 'PLANO_DIETA' and origem = 'PADRAO' and nome = ?", String.class, consultoria, nome),
                ConteudoDieta.class);
    }

    private String motivoSemKcal(Item item) {
        if (DietasPadrao.manual(item)) {
            return "manual";
        }
        if (item.alimentoId() == null) {
            long linhas = contar("select count(*) from catalogo_alimento where nome_busca = ?", Buscas.semAcento(item.nome()));
            return linhas == 0 ? "sem correspondência no catálogo" : linhas + " linhas no catálogo";
        }
        BigDecimal porUnidade = jdbc.queryForObject("select gramas_por_unidade from alimento where id = ?",
                BigDecimal.class, item.alimentoId());
        return "un".equals(item.unidade()) && porUnidade == null ? "un sem gramas por unidade" : "outro";
    }

    private void apagarAsDietas(UUID consultoria) {
        for (String nome : DietasPadrao.modelos().stream().map(DietasPadrao.Modelo::nome).toList()) {
            jdbc.update("delete from receita where consultoria_id = ? and tipo = 'PLANO_DIETA' and nome = ?",
                    consultoria, nome);
        }
    }

    private void conferirDieta(UUID consultoria, String nome, Set<String> semConferirNumero) {
        String corpo = jdbc.queryForObject(
                "select conteudo from receita where consultoria_id = ? and tipo = 'PLANO_DIETA' and nome = ?",
                String.class, consultoria, nome);
        ConteudoDieta conteudo = json.readValue(corpo, ConteudoDieta.class);
        DietasPadrao.cadaItem(conteudo, item -> conferirItem(consultoria, item, semConferirNumero));
    }

    private void conferirItem(UUID consultoria, Item item, Set<String> semConferirNumero) {
        if (DietasPadrao.manual(item)) {
            assertThat(item.nome()).isIn(MANUAIS);
            assertThat(item.alimentoId()).isNull();
            assertThat(item.kcal()).isNull();
            assertThat(item.proteina()).isNull();
            assertThat(item.carboidrato()).isNull();
            assertThat(item.gordura()).isNull();
            return;
        }
        assertThat(item.alimentoId()).as(item.nome()).isNotNull();
        UUID id = jdbc.queryForObject("select id from alimento where consultoria_id = ? and nome = ?", UUID.class,
                consultoria, item.nome());
        assertThat(item.alimentoId()).isEqualTo(id);
        assertThat(contar("select count(*) from alimento where consultoria_id = ? and nome = ?", consultoria, item.nome()))
                .isEqualTo(1L);
        Map<String, Object> alimento = jdbc.queryForMap(
                "select base_quantidade, base_unidade, kcal, proteina, carboidrato, gordura, gramas_por_unidade, "
                        + "fator_correcao, fator_coccao, origem, tipo, marca from alimento where id = ?", id);
        conferirValoresDoItem(item, alimento);
        if (semConferirNumero.contains(item.nome())) {
            return;
        }
        if (WheyDoRotulo.NOME.equals(item.nome())) {
            assertThat(item.quantidade()).isEqualByComparingTo(WheyDoRotulo.BASE);
            assertThat(item.unidade()).isEqualTo("g");
            assertThat(alimento.get("tipo")).isEqualTo("SUPLEMENTO");
            assertThat(alimento.get("marca")).isNull();
            assertThat(alimento.get("origem")).isEqualTo("MANUAL");
            iguais((BigDecimal) alimento.get("base_quantidade"), WheyDoRotulo.BASE);
            iguais((BigDecimal) alimento.get("kcal"), WheyDoRotulo.KCAL);
            iguais((BigDecimal) alimento.get("proteina"), WheyDoRotulo.PROTEINA);
            iguais((BigDecimal) alimento.get("carboidrato"), WheyDoRotulo.CARBOIDRATO);
            iguais((BigDecimal) alimento.get("gordura"), WheyDoRotulo.GORDURA);
            return;
        }
        Map<String, Object> catalogo = jdbc.queryForMap(
                "select base_quantidade, base_unidade, kcal, proteina, carboidrato, gordura, gramas_por_unidade, "
                        + "fator_correcao, fator_coccao from catalogo_alimento where nome_busca = ?",
                Buscas.semAcento(item.nome()));
        assertThat(alimento.get("origem")).isEqualTo("CATALOGO");
        assertThat(alimento.get("base_unidade")).isEqualTo(catalogo.get("base_unidade"));
        for (String coluna : new String[] {"base_quantidade", "kcal", "proteina", "carboidrato", "gordura",
                "gramas_por_unidade", "fator_correcao", "fator_coccao"}) {
            iguais((BigDecimal) alimento.get(coluna), (BigDecimal) catalogo.get(coluna));
        }
        if (OVO.equals(item.nome())) {
            // V130: 50 g por unidade (decisão do Gustavo, 01/12), então o ovo em "un" ganha a conta.
            assertThat(item.unidade()).isEqualTo("un");
            assertThat((BigDecimal) alimento.get("gramas_por_unidade")).isEqualByComparingTo("50");
            assertThat(item.kcal()).isNotNull();
        }
        if (FRANGO.equals(item.nome())) {
            assertThat(catalogo.get("kcal")).isNotNull();
            assertThat(item.kcal()).isNotNull();
        }
    }

    /** A mesma conta gravada no item: o número vem da linha do alimento, não de uma estimativa. */
    private static void conferirValoresDoItem(Item item, Map<String, Object> alimento) {
        Nutrientes nutrientes = new Nutrientes(item.alimentoId(), (BigDecimal) alimento.get("base_quantidade"),
                (String) alimento.get("base_unidade"), (BigDecimal) alimento.get("kcal"),
                (BigDecimal) alimento.get("proteina"), (BigDecimal) alimento.get("carboidrato"),
                (BigDecimal) alimento.get("gordura"), (BigDecimal) alimento.get("gramas_por_unidade"));
        iguais(item.kcal(), DietasPadrao.valorNaQuantidade(nutrientes.kcal(), nutrientes, item));
        iguais(item.proteina(), DietasPadrao.valorNaQuantidade(nutrientes.proteina(), nutrientes, item));
        iguais(item.carboidrato(), DietasPadrao.valorNaQuantidade(nutrientes.carboidrato(), nutrientes, item));
        iguais(item.gordura(), DietasPadrao.valorNaQuantidade(nutrientes.gordura(), nutrientes, item));
    }

    private UUID consultoriaNova() throws Exception {
        JsonNode treinador = new ApiDeTeste(mvc, json).novoTreinador();
        return jdbc.queryForObject("select consultoria_id from usuario where id = ?", UUID.class,
                UUID.fromString(treinador.path("usuario").path("id").asString()));
    }

    private long contarReceitas(UUID consultoria) {
        return contar("select count(*) from receita where consultoria_id = ?", consultoria);
    }

    private long contar(String sql, Object... args) {
        Long total = jdbc.queryForObject(sql, Long.class, args);
        return total == null ? 0 : total;
    }

    private BigDecimal kcalDe(UUID consultoria, String nome) {
        return jdbc.queryForObject("select kcal from alimento where consultoria_id = ? and nome = ?",
                BigDecimal.class, consultoria, nome);
    }

    private BigDecimal kcalDoCatalogo(String nome) {
        return jdbc.queryForObject("select kcal from catalogo_alimento where nome = ?", BigDecimal.class, nome);
    }

    private static void iguais(BigDecimal gravado, BigDecimal catalogo) {
        if (gravado == null || catalogo == null) {
            assertThat(gravado).isEqualTo(catalogo);
        } else {
            assertThat(gravado).isEqualByComparingTo(catalogo);
        }
    }
}
