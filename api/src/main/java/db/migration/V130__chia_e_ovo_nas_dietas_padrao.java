package db.migration;

import br.com.treinos.api.biblioteca.FatoresDeRendimento;
import br.com.treinos.api.biblioteca.GrupoDoAlimento;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.ConteudoDieta.Item;
import br.com.treinos.api.receitas.DietasPadrao;
import br.com.treinos.api.web.Buscas;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Chia e ovo com valor nos modelos prontos de dieta (decisão do Gustavo, 01/12; lista em
 * {@code docs/planos/modelos-de-dieta-itens-sem-valor-01-12.md}). Número provisório: renumerar no merge.
 * <ul>
 * <li>Catálogo: entra "Chia, semente", por 100 g, com os valores da USDA FoodData Central informados pelo Gustavo
 * (486 kcal; proteína 16,5 g; carboidrato 42,1 g; gordura 30,7 g; fibra 34,4 g). Os micronutrientes da fonte não entram:
 * o catálogo não tem coluna para eles. Os fatores de correção e cocção são a estimativa nativa
 * ({@link FatoresDeRendimento}), como em todo o catálogo desde a V060.</li>
 * <li>Catálogo: o "Ovo, de galinha, inteiro, cozido/10minutos" (TACO 488) ganha 50 g por unidade (decisão do
 * Gustavo: medida do ovo quando o modelo não diz outra). Só se ainda não tinha.</li>
 * <li>Biblioteca de cada consultoria: o ovo que veio do catálogo e está sem gramas por unidade ganha os 50 g; a chia
 * é copiada do catálogo se a consultoria não tem alimento com esse nome (mesmo inativo, como a V062).</li>
 * <li>Receitas {@code PADRAO} das dietas padrão: só o item de chia ou ovo do modelo (mesmo {@code uid}) que continua
 * sem kcal recebe o alimento e os valores na quantidade que está gravada (a conta de {@code DietasPadrao}). Valor que
 * já existe não muda; receita da {@code CONSULTORIA} não é lida. A versão da receita sobe para um editor aberto não
 * gravar por cima.</li>
 * </ul>
 * Idempotente: a segunda execução não acha nada para preencher. O {@code consultoria_id} vai explícito. Fica no pacote
 * {@code db.migration}, fora do {@code ArquiteturaTest}.
 */
public class V130__chia_e_ovo_nas_dietas_padrao extends BaseJavaMigration {

    public static final String CHIA = "Chia, semente";
    /** Nome do item manual antes desta migration (o JSON passou a usar {@link #CHIA}). */
    static final String CHIA_ANTES = "Semente de chia";
    public static final String OVO = "Ovo, de galinha, inteiro, cozido/10minutos";
    public static final BigDecimal GRAMAS_DO_OVO = new BigDecimal("50");
    private static final String FONTE_DA_CHIA =
            "USDA FoodData Central (informado pelo Gustavo em 01/12/2026), por 100 g";

    @Override
    public void migrate(Context context) throws Exception {
        Connection conexao = context.getConnection();
        catalogo(conexao);
        for (UUID consultoria : consultorias(conexao)) {
            aplicar(conexao, consultoria);
        }
    }

    static void catalogo(Connection conexao) throws SQLException {
        try (PreparedStatement ps = conexao.prepareStatement("update catalogo_alimento set gramas_por_unidade = ? "
                + "where nome = ? and fonte like 'TACO%' and gramas_por_unidade is null")) {
            ps.setBigDecimal(1, GRAMAS_DO_OVO);
            ps.setString(2, OVO);
            ps.executeUpdate();
        }
        BigDecimal kcal = new BigDecimal("486");
        var fatores = FatoresDeRendimento.estimar(CHIA, "Nozes e sementes", kcal, new BigDecimal("100"), "g");
        try (PreparedStatement ps = conexao.prepareStatement("""
                insert into catalogo_alimento (id, nome, base_quantidade, base_unidade, kcal, proteina, carboidrato,
                    gordura, fibra, gramas_por_unidade, fonte, grupo, codigo_fonte, tracos, nome_busca, fator_correcao,
                    fator_coccao)
                select md5('catalogo-alimento:usda:' || ?)::uuid, ?, 100, 'g', ?, 16.5, 42.1, 30.7, 34.4, null, ?,
                    'Nozes e sementes', null, null, ?, ?, ?
                where not exists (select 1 from catalogo_alimento where nome_busca = ?)
                """)) {
            ps.setString(1, CHIA);
            ps.setString(2, CHIA);
            ps.setBigDecimal(3, kcal);
            ps.setString(4, FONTE_DA_CHIA);
            ps.setString(5, Buscas.semAcento(CHIA));
            ps.setBigDecimal(6, fatores.fatorCorrecao());
            ps.setBigDecimal(7, fatores.fatorCoccao());
            ps.setString(8, Buscas.semAcento(CHIA));
            ps.executeUpdate();
        }
    }

    /** Uma consultoria (o catálogo já tem a chia e o ovo com gramas por unidade). */
    public static void aplicar(Connection conexao, UUID consultoria) throws SQLException {
        try (PreparedStatement ps = conexao.prepareStatement("update alimento set gramas_por_unidade = ? "
                + "where consultoria_id = ? and origem = 'CATALOGO' and tipo = 'ALIMENTO' and gramas_por_unidade is null "
                + "and lower(btrim(nome)) = lower(?)")) {
            ps.setBigDecimal(1, GRAMAS_DO_OVO);
            ps.setObject(2, consultoria);
            ps.setString(3, OVO);
            ps.executeUpdate();
        }
        Map<String, DietasPadrao.Nutrientes> nutrientes = alimentos(conexao, consultoria);
        String buscaChia = Buscas.semAcento(CHIA);
        if (!nutrientes.containsKey(buscaChia)) {
            DietasPadrao.Nutrientes chia = copiarChia(conexao, consultoria);
            if (chia != null) {
                nutrientes.put(buscaChia, chia);
            }
        }
        preencherReceitas(conexao, consultoria, nutrientes);
    }

    private static void preencherReceitas(Connection conexao, UUID consultoria,
                                          Map<String, DietasPadrao.Nutrientes> nutrientes) throws SQLException {
        JsonMapper json = JsonMapper.builder().build();
        Map<String, Set<UUID>> alvosPorReceita = new HashMap<>();
        for (DietasPadrao.Modelo modelo : DietasPadrao.modelos()) {
            Set<UUID> alvos = new HashSet<>();
            DietasPadrao.cadaItem(modelo.conteudo(), item -> {
                if (CHIA.equals(item.nome()) || OVO.equals(item.nome())) {
                    alvos.add(item.uid());
                }
            });
            alvosPorReceita.put(modelo.nome(), alvos);
        }
        List<Object[]> trocas = new ArrayList<>();
        try (PreparedStatement ps = conexao.prepareStatement("select id, nome, conteudo from receita "
                + "where consultoria_id = ? and tipo = 'PLANO_DIETA' and origem = 'PADRAO'")) {
            ps.setObject(1, consultoria);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Set<UUID> alvos = alvosPorReceita.get(rs.getString("nome"));
                    if (alvos == null) {
                        continue;
                    }
                    ConteudoDieta antes = json.readValue(rs.getString("conteudo"), ConteudoDieta.class);
                    boolean[] mudou = {false};
                    ConteudoDieta depois = antes.comItens(item -> {
                        Item novo = preenchido(item, alvos, nutrientes);
                        mudou[0] |= !novo.equals(item);
                        return novo;
                    });
                    if (mudou[0]) {
                        trocas.add(new Object[] {rs.getObject("id", UUID.class), json.writeValueAsString(depois)});
                    }
                }
            }
        }
        try (PreparedStatement ps = conexao.prepareStatement("update receita set conteudo = cast(? as jsonb), "
                + "versao = versao + 1 where id = ? and consultoria_id = ?")) {
            for (Object[] troca : trocas) {
                ps.setString(1, (String) troca[1]);
                ps.setObject(2, troca[0]);
                ps.setObject(3, consultoria);
                ps.addBatch();
            }
            if (!trocas.isEmpty()) {
                ps.executeBatch();
            }
        }
    }

    /** O mesmo item quando não é alvo, já tem kcal, mudou de nome ou a unidade não converte. */
    static Item preenchido(Item item, Set<UUID> alvos, Map<String, DietasPadrao.Nutrientes> nutrientes) {
        if (!alvos.contains(item.uid()) || item.kcal() != null) {
            return item;
        }
        String nome;
        if (OVO.equals(item.nome())) {
            nome = OVO;
        } else if (CHIA.equals(item.nome()) || CHIA_ANTES.equals(item.nome())) {
            nome = CHIA;
        } else {
            return item;
        }
        DietasPadrao.Nutrientes alimento = nutrientes.get(Buscas.semAcento(nome));
        if (alimento == null) {
            return item;
        }
        BigDecimal kcal = DietasPadrao.valorNaQuantidade(alimento.kcal(), alimento, item);
        if (kcal == null) {
            return item;
        }
        return new Item(item.uid(), alimento.id(), nome, item.quantidade(), item.unidade(), kcal,
                DietasPadrao.valorNaQuantidade(alimento.proteina(), alimento, item),
                DietasPadrao.valorNaQuantidade(alimento.carboidrato(), alimento, item),
                DietasPadrao.valorNaQuantidade(alimento.gordura(), alimento, item),
                false, item.fatorCorrecao(), item.fatorCoccao(), item.grupo(),
                DietasPadrao.valorNaQuantidade(alimento.fibra(), alimento, item), item.observacao());
    }

    private static List<UUID> consultorias(Connection conexao) throws SQLException {
        List<UUID> ids = new ArrayList<>();
        try (Statement st = conexao.createStatement(); ResultSet rs = st.executeQuery("select id from consultoria")) {
            while (rs.next()) {
                ids.add(rs.getObject("id", UUID.class));
            }
        }
        return ids;
    }

    /** Só o ovo e a chia, pelo nome sem acento; ativo ganha de inativo, como na V062. */
    private static Map<String, DietasPadrao.Nutrientes> alimentos(Connection conexao, UUID consultoria)
            throws SQLException {
        Set<String> buscas = Set.of(Buscas.semAcento(OVO), Buscas.semAcento(CHIA));
        Map<String, DietasPadrao.Nutrientes> nutrientes = new HashMap<>();
        Map<String, Boolean> ativo = new HashMap<>();
        try (PreparedStatement ps = conexao.prepareStatement(
                "select id, nome, ativo, base_quantidade, base_unidade, kcal, proteina, carboidrato, gordura, fibra, "
                        + "gramas_por_unidade from alimento where consultoria_id = ?")) {
            ps.setObject(1, consultoria);
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String busca = Buscas.semAcento(rs.getString("nome"));
                    if (!buscas.contains(busca)) {
                        continue;
                    }
                    boolean esteAtivo = rs.getBoolean("ativo");
                    Boolean jaAtivo = ativo.get(busca);
                    if (jaAtivo == null || (!jaAtivo && esteAtivo)) {
                        nutrientes.put(busca, new DietasPadrao.Nutrientes(rs.getObject("id", UUID.class),
                                rs.getBigDecimal("base_quantidade"), rs.getString("base_unidade"),
                                rs.getBigDecimal("kcal"), rs.getBigDecimal("proteina"),
                                rs.getBigDecimal("carboidrato"), rs.getBigDecimal("gordura"),
                                rs.getBigDecimal("fibra"), rs.getBigDecimal("gramas_por_unidade")));
                        ativo.put(busca, esteAtivo);
                    }
                }
            }
        }
        return nutrientes;
    }

    /** Copia a linha da chia do catálogo para a biblioteca, como a V062 copia (com a fibra, que já existe). */
    private static DietasPadrao.Nutrientes copiarChia(Connection conexao, UUID consultoria) throws SQLException {
        UUID id = UUID.randomUUID();
        try (PreparedStatement ps = conexao.prepareStatement("""
                insert into alimento (id, consultoria_id, nome, base_quantidade, base_unidade, kcal, proteina,
                    carboidrato, gordura, fibra, gramas_por_unidade, fonte, fator_correcao, fator_coccao, grupo, tipo,
                    origem)
                select ?, ?, nome, base_quantidade, base_unidade, kcal, proteina, carboidrato, gordura, fibra,
                    gramas_por_unidade, fonte, fator_correcao, fator_coccao, ?, 'ALIMENTO', 'CATALOGO'
                from catalogo_alimento where nome_busca = ?
                """)) {
            ps.setObject(1, id);
            ps.setObject(2, consultoria);
            ps.setString(3, GrupoDoAlimento.doCatalogo("Nozes e sementes"));
            ps.setString(4, Buscas.semAcento(CHIA));
            if (ps.executeUpdate() != 1) {
                return null;
            }
        }
        try (PreparedStatement ps = conexao.prepareStatement("select base_quantidade, base_unidade, kcal, proteina, "
                + "carboidrato, gordura, fibra, gramas_por_unidade from alimento where id = ? and consultoria_id = ?")) {
            ps.setObject(1, id);
            ps.setObject(2, consultoria);
            try (ResultSet rs = ps.executeQuery()) {
                rs.next();
                return new DietasPadrao.Nutrientes(id, rs.getBigDecimal(1), rs.getString(2), rs.getBigDecimal(3),
                        rs.getBigDecimal(4), rs.getBigDecimal(5), rs.getBigDecimal(6), rs.getBigDecimal(7),
                        rs.getBigDecimal(8));
            }
        }
    }
}
