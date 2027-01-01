package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.UsoDaCategoria;
import br.com.treinos.api.web.Buscas;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import java.sql.Date;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * O extrato é uma união, no banco, das cobranças pagas, das taxas delas, dos lançamentos realizados e das transferências:
 * nada é copiado de uma tabela para outra, e a ordem, a página e os totais saem do mesmo recorte. SQL nativo: o
 * {@code @TenantId} não vale aqui, então cada ramo e cada junção filtram a consultoria.
 *
 * <p>O que entra numa cobrança paga é o líquido (quando informado, senão o bruto) menos a retenção, a mesma conta do saldo;
 * o que o aluno pagou a mais que isso sai numa linha de taxa. Assim entrada - taxa = o que caiu na conta.
 */
@Repository
class ExtratoConsulta {

    /** Recorte do extrato. {@code conta} e {@code semConta} não vêm juntos; os nulos não filtram. */
    record Filtro(LocalDate de, LocalDate ate, UUID conta, boolean semConta, UUID categoria, TipoNoExtrato tipo,
                  String busca) { }

    record Linha(OrigemDoExtrato origem, UUID id, LocalDate data, TipoDeLancamento tipo, long valorCentavos, UUID contaId,
                 UUID destinoId, String categoria, GrupoDeCategoria grupo, String descricao) { }

    record Totais(long quantidade, long entrouCentavos, long saiuCentavos) { }

    record Soma(GrupoDeCategoria grupo, UUID categoriaId, String categoria, long valorCentavos) { }

    private static final String CONTRIBUICAO =
            "(coalesce(c.valor_liquido_centavos, c.valor_centavos) - coalesce(c.retencao_centavos, 0))";

    private static final String ROTULO_DA_COBRANCA = "case c.tipo when 'MENSALIDADE' then 'Mensalidade' "
            + "when 'SAIDA' then 'Saída antes do prazo' else coalesce(c.descricao, 'Cobrança avulsa') end";

    private final JdbcClient jdbc;

    ExtratoConsulta(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Linha> pagina(UUID consultoria, Filtro f, int quantidade, long aPartirDe) {
        Map<String, Object> parametros = new HashMap<>();
        String sql = "select origem, ref_id, data, tipo, valor, conta_id, destino_id, categoria, grupo, descricao "
                + recorte(consultoria, f, parametros)
                // A taxa vem logo depois do pagamento dela.
                + " order by data desc, criado desc, ref_id desc, ordem limit " + quantidade + " offset " + aPartirDe;
        return jdbc.sql(sql).params(parametros).query((rs, n) -> {
            String tipo = rs.getString("tipo");
            String grupo = rs.getString("grupo");
            return new Linha(OrigemDoExtrato.valueOf(rs.getString("origem")), rs.getObject("ref_id", UUID.class),
                    rs.getObject("data", LocalDate.class), tipo == null ? null : TipoDeLancamento.valueOf(tipo),
                    rs.getLong("valor"), rs.getObject("conta_id", UUID.class), rs.getObject("destino_id", UUID.class),
                    rs.getString("categoria"), grupo == null ? null : GrupoDeCategoria.valueOf(grupo),
                    rs.getString("descricao"));
        }).list();
    }

    /** Do filtro inteiro, não só da página. A transferência sem conta filtrada não tem tipo e fica fora. */
    Totais totais(UUID consultoria, Filtro f) {
        Map<String, Object> parametros = new HashMap<>();
        String sql = "select count(*) as quantidade, "
                + "coalesce(sum(valor) filter (where tipo = 'ENTRADA'), 0) as entrou, "
                + "coalesce(sum(valor) filter (where tipo = 'SAIDA'), 0) as saiu " + recorte(consultoria, f, parametros);
        return jdbc.sql(sql).params(parametros)
                .query((rs, n) -> new Totais(rs.getLong("quantidade"), rs.getLong("entrou"), rs.getLong("saiu")))
                .single();
    }

    /**
     * Uma linha por categoria com algo no recorte; quantidade e valor contam só a partir de {@code inicio}. Mesmo recorte do
     * extrato, então cada uma bate com ele filtrado pela categoria.
     */
    List<UsoDaCategoria> porCategoria(UUID consultoria, Filtro f, LocalDate inicio) {
        Map<String, Object> parametros = new HashMap<>();
        parametros.put("inicio", Date.valueOf(inicio));
        String sql = "select categoria_id, count(*) filter (where data >= :inicio) as quantidade, "
                + "coalesce(sum(valor) filter (where data >= :inicio), 0) as valor " + recorte(consultoria, f, parametros)
                + " and categoria_id is not null group by categoria_id";
        return jdbc.sql(sql).params(parametros).query((rs, n) -> new UsoDaCategoria(rs.getObject("categoria_id", UUID.class),
                rs.getLong("quantidade"), rs.getLong("valor"))).list();
    }

    /**
     * O resultado é o mesmo recorte do extrato somado por categoria, por isso os dois fecham. A transferência (sem tipo) fica
     * fora; o lançamento sem categoria cadastrada entra no grupo do tipo dele.
     */
    List<Soma> somasPorCategoria(UUID consultoria, LocalDate de, LocalDate ate) {
        Map<String, Object> parametros = new HashMap<>();
        String sql = "select coalesce(grupo, case tipo when 'ENTRADA' then 'RECEITA' else 'DESPESA' end) as do_resultado, "
                + "categoria_id, categoria, sum(valor) as total "
                + recorte(consultoria, new Filtro(de, ate, null, false, null, null, null), parametros)
                + " and tipo is not null group by 1, 2, 3";
        return jdbc.sql(sql).params(parametros)
                .query((rs, n) -> new Soma(GrupoDeCategoria.valueOf(rs.getString("do_resultado")),
                        rs.getObject("categoria_id", UUID.class), rs.getString("categoria"), rs.getLong("total")))
                .list();
    }

    private static String recorte(UUID consultoria, Filtro f, Map<String, Object> p) {
        p.put("consultoria", consultoria);
        p.put("de", Date.valueOf(f.de()));
        p.put("ate", Date.valueOf(f.ate()));
        String transferencia = "null";
        if (f.conta() != null) {
            p.put("conta", f.conta());
            transferencia = "case when t.destino_id = :conta then 'ENTRADA' else 'SAIDA' end";
        }
        String nome = " || ' ' || a.nome";
        StringBuilder sql = new StringBuilder("from (")
                .append(cobrancas("'COBRANCA'", 0, "'ENTRADA'", "greatest(c.valor_centavos, " + CONTRIBUICAO + ")",
                        "case when c.tipo = 'AVULSA' and c.contratacao_id is null then 'AVULSOS' else 'CONSULTORIA' end",
                        "case when c.tipo = 'AVULSA' and c.contratacao_id is null then 'Avulsos' else 'Consultoria' end",
                        "RECEITA", ROTULO_DA_COBRANCA, ROTULO_DA_COBRANCA + nome))
                .append(" union all ")
                .append(cobrancas("'TAXA'", 1, "'SAIDA'", "c.valor_centavos - " + CONTRIBUICAO, "'TAXAS'", "'Taxas'",
                        "DESPESA", "'Taxa do recebimento'", "'Taxa do recebimento'" + nome))
                .append(" and c.valor_centavos > ").append(CONTRIBUICAO);
        sql.append(" union all select 'LANCAMENTO', l.id, l.data, l.criado_em, 0, l.tipo, l.valor_centavos, l.conta_id, null::uuid, ")
                .append("k.id, coalesce(k.nome, l.categoria), k.grupo, l.descricao, l.descricao || ' ' || coalesce(l.para_quem, '') ")
                .append("from lancamento_financeiro l ")
                .append("left join categoria_financeira k on k.consultoria_id = l.consultoria_id and k.id = l.categoria_id ")
                .append("where l.consultoria_id = :consultoria and (l.situacao is null or l.situacao = 'PAGO') ")
                .append("and l.data between :de and :ate")
                .append(" union all select 'TRANSFERENCIA', t.id, t.data, t.criado_em, 0, ").append(transferencia)
                .append(", t.valor_centavos, t.origem_id, t.destino_id, null::uuid, null, null, t.descricao, ")
                .append("'Transferência ' || coalesce(t.descricao, '') from transferencia_financeira t ")
                .append("where t.consultoria_id = :consultoria and t.data between :de and :ate")
                .append(") as m(origem, ref_id, data, criado, ordem, tipo, valor, conta_id, destino_id, categoria_id, ")
                .append("categoria, grupo, descricao, texto) where true");
        if (f.conta() != null) {
            sql.append(" and (conta_id = :conta or destino_id = :conta)");
        }
        if (f.semConta()) {
            sql.append(" and conta_id is null");
        }
        if (f.categoria() != null) {
            p.put("categoria", f.categoria());
            sql.append(" and categoria_id = :categoria");
        }
        if (f.tipo() == TipoNoExtrato.TRANSFERENCIA) {
            sql.append(" and origem = 'TRANSFERENCIA'");
        } else if (f.tipo() != null) {
            p.put("tipo", f.tipo().name());
            sql.append(" and tipo = :tipo");
        }
        if (f.busca() != null) {
            p.put("busca", Buscas.padraoSemAcento(f.busca()));
            p.put("comAcento", Buscas.DE);
            p.put("semAcento", Buscas.PARA);
            sql.append(" and lower(regexp_replace(trim(translate(texto, :comAcento, :semAcento)), '\\s+', ' ', 'g')) ")
                    .append("like :busca escape '\\'");
        }
        return sql.toString();
    }

    private static String cobrancas(String origem, int ordem, String tipo, String valor, String codigo, String nomeReserva,
                                    String grupo, String descricao, String texto) {
        return "select " + origem + ", c.id, c.pago_em, c.criado_em, " + ordem + ", " + tipo + ", " + valor
                + ", c.conta_id, null::uuid, k.id, coalesce(k.nome, " + nomeReserva + "), '" + grupo + "', " + descricao
                + ", " + texto + " from cobranca_aluno c "
                + "join aluno a on a.consultoria_id = c.consultoria_id and a.id = c.aluno_id "
                + "left join categoria_financeira k on k.consultoria_id = c.consultoria_id and k.codigo = " + codigo + " "
                + "where c.consultoria_id = :consultoria and c.situacao = 'PAGA' and c.pago_em between :de and :ate";
    }
}
