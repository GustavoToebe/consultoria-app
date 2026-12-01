package db.migration;

import br.com.treinos.api.biblioteca.CardiosPadrao;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Cardios padrão na biblioteca (R1128-C12, 01/12): toda consultoria que já existe recebe Bike, Caminhada e Corrida
 * ({@link CardiosPadrao}) que ainda não tem pelo nome, comparando sem caixa e contando também os excluídos (o índice único
 * {@code ux_exercicio_nome} é só dos ativos; o excluído não volta). Modalidade CARDIO, tipo da lista, origem MANUAL (como os
 * suplementos padrão), medidas no DEFAULT da V113. Não altera nenhum exercício gravado. Consultoria nova recebe a mesma
 * lista em {@code ReceitaService.garantirPadrao}. Idempotente.
 */
public class V128__cardios_padrao_na_biblioteca extends BaseJavaMigration {

    @Override
    public void migrate(Context context) throws Exception {
        Connection conexao = context.getConnection();
        List<UUID> consultorias = new ArrayList<>();
        try (Statement st = conexao.createStatement(); ResultSet rs = st.executeQuery("select id from consultoria")) {
            while (rs.next()) consultorias.add(rs.getObject(1, UUID.class));
        }
        for (UUID consultoria : consultorias) {
            gravarFaltantes(conexao, consultoria);
        }
    }

    /** Insere só o nome que a consultoria ainda não tem (ativo ou não). Devolve quantos criou. */
    public static int gravarFaltantes(Connection conexao, UUID consultoria) throws SQLException {
        Set<String> nomes = new HashSet<>();
        try (PreparedStatement consulta = conexao.prepareStatement("select lower(nome) from exercicio where consultoria_id = ?")) {
            consulta.setObject(1, consultoria);
            try (ResultSet rs = consulta.executeQuery()) {
                while (rs.next()) nomes.add(rs.getString(1));
            }
        }
        int criados = 0;
        String sql = "insert into exercicio (id, consultoria_id, nome, modalidade, origem, tipo_de_cardio) "
                + "values (?, ?, ?, 'CARDIO', 'MANUAL', ?)";
        try (PreparedStatement insere = conexao.prepareStatement(sql)) {
            for (CardiosPadrao.Item item : CardiosPadrao.ITENS) {
                if (!nomes.add(item.nome().toLowerCase(Locale.ROOT))) continue;
                insere.setObject(1, UUID.randomUUID());
                insere.setObject(2, consultoria);
                insere.setString(3, item.nome());
                insere.setString(4, item.tipo().name());
                insere.executeUpdate();
                criados++;
            }
        }
        return criados;
    }
}
