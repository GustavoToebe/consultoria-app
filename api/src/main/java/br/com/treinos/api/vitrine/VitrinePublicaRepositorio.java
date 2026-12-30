package br.com.treinos.api.vitrine;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.inscricoes.CodigoDeInscricao;
import br.com.treinos.api.web.Buscas;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Leituras públicas de {@code vitrine_configuracao}, {@code vitrine_item} e da lista de consultorias fora de uma consultoria, em SQL nativo (permitido no
 * {@code ArquiteturaTest} por isso). Sem login e sem {@code TenantContext}: toda consulta filtra {@code consultoria_id} e as
 * condições de exposição de forma explícita, porque {@code @TenantId} não protege SQL nativo.
 * <ul>
 *   <li>{@link #consultoriaDaPaginaLigada}: o link da loja é público, então primeiro é preciso descobrir de qual consultoria ele é
 *       (pelo código, como {@code InscricaoBusca}); devolve só o id, com o código no formato; a leitura dos itens roda depois,
 *       dentro dela, com {@code @TenantId}.</li>
 *   <li>{@link #marketplace}: a lista entre consultorias (D15). Projeção fechada: marca (nome, cor, fonte, tema, logo por tipo e
 *       versão, nunca os bytes), código da loja e, por item, nome, descrição, tipo, preços e a data da foto (nunca os bytes). Nada
 *       de equipe, aluno, e-mail, telefone, cupom, link ou id de usuário. Só entra consultoria com opt-in, página ligada, <b>não
 *       suspensa</b> e com ao menos um item ativo, DIGITAL, na página pública e com opt-in; só entra o item que cumpre tudo isso.</li>
 *   <li>{@link #consultoriaPublicada} e {@link #consultorias}: a página da consultoria e a lista delas, só de quem publicou a
 *       página ({@code consultoria_publicada}, uma chave à parte da loja). Projeção fechada: marca, o que a consultoria escreveu,
 *       a média das notas publicadas, o total de alunos (só se ela mostra) e a data da capa. Nada de telefone nem e-mail.</li>
 *   <li>{@code link_de_retirada}: o hash do link de retirada é procurado sem consultoria; o resto filtra {@code consultoria_id}.</li>
 * </ul>
 * Consultoria suspensa ({@link ContaLocalRepositorio#suspensaSql}, D15) some das duas: da lista e do link direto (decisão do Gustavo,
 * 22/12/2026), com o mesmo 404 da página desligada; reativada, volta sozinha com o mesmo link.
 */
@Component
class VitrinePublicaRepositorio {

    /** Um item do marketplace como o banco o tem; o preço vigente é decidido depois, pelo servidor ({@link PrecoDaVitrine}). */
    record ItemDoBanco(UUID id, String nome, String descricao, String tipo, Long precoCentavos, Long precoEspecialCentavos,
                       LocalDate especialAte, Instant fotoAtualizadaEm) { }

    /** Uma loja do marketplace como o banco a tem; {@code consultoriaId} só serve para montar a URL pública da logo. */
    record LojaDoBanco(UUID consultoriaId, String nome, String corPrimaria, String fonteTitulo, String temaPadrao, String logoTipo,
                       int logoVersao, String codigo, List<ItemDoBanco> itens) { }

    record PaginaDoBanco(List<LojaDoBanco> lojas, long total) { }

    private static String itemElegivel(String a) {
        return a + ".ativo and " + a + ".no_marketplace and " + a + ".na_pagina_publica and " + a + ".tipo = 'DIGITAL'";
    }

    /** Com {@code vc} = {@code vitrine_configuracao}: opt-in, página ligada, não suspensa e ao menos um item elegível. */
    private static final String LOJA_ELEGIVEL = "vc.no_marketplace and vc.pagina_ligada "
            + "and not " + ContaLocalRepositorio.suspensaSql("vc.consultoria_id") + " "
            + "and exists (select 1 from vitrine_item ie where ie.consultoria_id = vc.consultoria_id and " + itemElegivel("ie") + ")";

    private static final String CONSULTORIA_VISIVEL = "vc.consultoria_publicada and not "
            + ContaLocalRepositorio.suspensaSql("vc.consultoria_id");

    /** Há plano mensal à mostra na inscrição, e a consultoria mostra o preço: o mesmo recorte do "a partir de" da página. */
    private static final String COM_PRECO = " and vc.mostrar_preco and exists (select 1 from plano_comercial pc "
            + "where pc.consultoria_id = vc.consultoria_id and pc.arquivado_em is null and pc.mostrar_na_inscricao "
            + "and pc.periodicidade = 'MENSAL'";

    /** Filtros já prontos para o banco; nulo = não filtra. Os mesmos da busca de profissionais. */
    record Filtro(boolean online, boolean presencial, String uf, String cidade, String especialidade, boolean comPreco, Long precoAte,
                  String texto) {
    }

    /** {@code alunos} nulo se a consultoria não mostra; {@code media} nula sem nota publicada. */
    record ConsultoriaDoBanco(UUID consultoriaId, String nome, String corPrimaria, String fonteTitulo, String temaPadrao,
                              String logoTipo, int logoVersao, String codigo, boolean atendeOnline, boolean atendePresencial,
                              String cidade, String uf, String especialidades, Double media, long notas, Long alunos,
                              Instant capaAtualizadaEm) {
    }

    record ConsultoriasDoBanco(List<ConsultoriaDoBanco> consultorias, long total) { }

    private final JdbcTemplate jdbc;

    VitrinePublicaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<UUID> consultoriaDaPaginaLigada(String codigo) {
        if (!CodigoDeInscricao.valido(codigo)) {
            return Optional.empty();
        }
        return jdbc.query("select vc.consultoria_id from vitrine_configuracao vc where vc.codigo_publico = ? and vc.pagina_ligada and not "
                        + ContaLocalRepositorio.suspensaSql("vc.consultoria_id"),
                (rs, n) -> rs.getObject(1, UUID.class), codigo).stream().findFirst();
    }

    /**
     * A página {@code pagina} (base 0) de lojas elegíveis, por nome e id, cada uma com todos os seus itens elegíveis (no máximo 30, o
     * teto da vitrine), na ordem da vitrine. Página além do fim dá lista vazia com o {@code total} real. Os itens são lidos de novo
     * com as mesmas condições (não só pelo id da loja): quem for desligado entre as duas leituras some.
     */
    PaginaDoBanco marketplace(long pagina, int tamanho) {
        Long total = jdbc.queryForObject("select count(*) from vitrine_configuracao vc where " + LOJA_ELEGIVEL, Long.class);
        long offset = pagina * tamanho;
        if (total == null || offset >= total) {
            return new PaginaDoBanco(List.of(), total == null ? 0 : total);
        }
        Map<UUID, LojaDoBanco> lojas = new LinkedHashMap<>();
        jdbc.query("select vc.consultoria_id, co.nome, co.cor_primaria, co.fonte_titulo, co.tema_padrao, co.logo_tipo, "
                        + "co.logo_versao, vc.codigo_publico "
                        + "from vitrine_configuracao vc join consultoria co on co.id = vc.consultoria_id "
                        + "where " + LOJA_ELEGIVEL + " order by lower(co.nome), vc.consultoria_id limit ? offset ?",
                rs -> {
                    UUID id = rs.getObject(1, UUID.class);
                    lojas.put(id, new LojaDoBanco(id, rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5),
                            rs.getString(6), rs.getInt(7), rs.getString(8), new ArrayList<>()));
                }, tamanho, offset);
        if (lojas.isEmpty()) {
            return new PaginaDoBanco(List.of(), total);
        }
        String marcadores = String.join(", ", Collections.nCopies(lojas.size(), "?"));
        jdbc.query("select i.consultoria_id, i.id, i.nome, i.descricao, i.tipo, i.preco_centavos, i.preco_especial_centavos, "
                        + "i.especial_ate, f.atualizada_em "
                        + "from vitrine_configuracao vc join vitrine_item i on i.consultoria_id = vc.consultoria_id "
                        + "left join vitrine_item_foto f on f.item_id = i.id and f.consultoria_id = i.consultoria_id "
                        + "where vc.consultoria_id in (" + marcadores + ") and " + LOJA_ELEGIVEL + " and " + itemElegivel("i")
                        + " order by i.consultoria_id, i.ordem, i.nome, i.id",
                rs -> {
                    long preco = rs.getLong(6);
                    Long precoCentavos = rs.wasNull() ? null : preco;
                    long especial = rs.getLong(7);
                    Long precoEspecial = rs.wasNull() ? null : especial;
                    Date ate = rs.getDate(8);
                    Timestamp foto = rs.getTimestamp(9);
                    lojas.get(rs.getObject(1, UUID.class)).itens().add(new ItemDoBanco(rs.getObject(2, UUID.class), rs.getString(3),
                            rs.getString(4), rs.getString(5), precoCentavos, precoEspecial, ate == null ? null : ate.toLocalDate(),
                            foto == null ? null : foto.toInstant()));
                }, lojas.keySet().toArray());
        // A loja sem item elegível na segunda leitura (corrida) não vai à resposta.
        return new PaginaDoBanco(lojas.values().stream().filter(l -> !l.itens().isEmpty()).toList(), total);
    }

    Optional<UUID> consultoriaPublicada(String codigo) {
        if (!CodigoDeInscricao.valido(codigo)) {
            return Optional.empty();
        }
        return jdbc.query("select vc.consultoria_id from vitrine_configuracao vc where vc.codigo_publico = ? and " + CONSULTORIA_VISIVEL,
                (rs, n) -> rs.getObject(1, UUID.class), codigo).stream().findFirst();
    }

    /** Mais bem avaliadas primeiro (média, depois quantas), e por nome. {@code precos} falso (pagamentos desligados) = ninguém tem preço. */
    ConsultoriasDoBanco consultorias(Filtro f, boolean precos, int pagina, int tamanho) {
        StringBuilder onde = new StringBuilder("where " + CONSULTORIA_VISIVEL);
        List<Object> valores = new ArrayList<>();
        if (f.online()) {
            onde.append(" and vc.atende_online");
        }
        if (f.presencial()) {
            onde.append(" and vc.atende_presencial");
        }
        if (f.uf() != null) {
            onde.append(" and vc.uf = ?");
            valores.add(f.uf());
        }
        if (f.cidade() != null) {
            onde.append(" and vc.cidade_busca like ? escape '\\'");
            valores.add(Buscas.padraoSemAcento(f.cidade()));
        }
        if (f.especialidade() != null) {
            onde.append(" and vc.especialidades_busca like ? escape '\\'");
            valores.add(Buscas.padraoSemAcento(f.especialidade()));
        }
        if (f.comPreco() || f.precoAte() != null) {
            if (!precos) {
                return new ConsultoriasDoBanco(List.of(), 0);
            }
            onde.append(COM_PRECO);
            if (f.precoAte() != null) {
                onde.append(" and pc.valor_centavos <= ?");
                valores.add(f.precoAte());
            }
            onde.append(")");
        }
        for (String palavra : Buscas.palavras(f.texto())) {
            onde.append(" and (vc.cidade_busca like ? escape '\\' or vc.especialidades_busca like ? escape '\\'"
                    + " or lower(translate(co.nome, ?, ?)) like ? escape '\\')");
            String padrao = Buscas.padraoSemAcento(palavra);
            valores.addAll(List.of(padrao, padrao, Buscas.DE, Buscas.PARA, padrao));
        }
        String de = " from vitrine_configuracao vc join consultoria co on co.id = vc.consultoria_id ";
        long total = jdbc.queryForObject("select count(*)" + de + onde, Long.class, valores.toArray());
        valores.add(tamanho);
        valores.add((long) pagina * tamanho);
        List<ConsultoriaDoBanco> linhas = jdbc.query("select vc.consultoria_id, co.nome, co.cor_primaria, co.fonte_titulo, "
                + "co.tema_padrao, co.logo_tipo, co.logo_versao, vc.codigo_publico, vc.atende_online, vc.atende_presencial, vc.cidade, "
                + "vc.uf, vc.especialidades, n.media, n.total, "
                + "case when vc.mostrar_alunos then (select count(*) from aluno al where al.consultoria_id = vc.consultoria_id "
                + "and al.ativo and al.anonimizado_em is null) end, ca.atualizada_em" + de
                + "left join lateral (select avg(a.nota)::float8 as media, count(*) as total from avaliacao_da_consultoria a "
                + "where a.consultoria_id = vc.consultoria_id and a.publicar) n on true "
                + "left join vitrine_capa ca on ca.consultoria_id = vc.consultoria_id "
                + onde + " order by n.media desc nulls last, n.total desc, lower(co.nome), vc.consultoria_id limit ? offset ?",
                (rs, num) -> {
                    double media = rs.getDouble(14);
                    Double nota = rs.wasNull() ? null : media;
                    long quantos = rs.getLong(16);
                    Long alunos = rs.wasNull() ? null : quantos;
                    Timestamp capa = rs.getTimestamp(17);
                    return new ConsultoriaDoBanco(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4),
                            rs.getString(5), rs.getString(6), rs.getInt(7), rs.getString(8), rs.getBoolean(9), rs.getBoolean(10),
                            rs.getString(11), rs.getString(12), rs.getString(13), nota, rs.getLong(15), alunos,
                            capa == null ? null : capa.toInstant());
                }, valores.toArray());
        return new ConsultoriasDoBanco(linhas, total);
    }

    /** O link de retirada é público: primeiro se descobre a consultoria, pelo hash. Suspensa também vale: retirar vale sempre. */
    Optional<UUID> consultoriaDaRetirada(String hash) {
        return jdbc.query("select consultoria_id from link_de_retirada where hash = ?",
                (rs, n) -> rs.getObject(1, UUID.class), hash).stream().findFirst();
    }

    /** Um por aluno: o link novo invalida o anterior. */
    void guardarLink(UUID consultoriaId, UUID alunoId, String hash, Instant expiraEm) {
        jdbc.update("insert into link_de_retirada (consultoria_id, aluno_id, hash, expira_em) values (?, ?, ?, ?) "
                + "on conflict (consultoria_id, aluno_id) do update set hash = excluded.hash, expira_em = excluded.expira_em",
                consultoriaId, alunoId, hash, Timestamp.from(expiraEm));
    }

    Optional<UUID> alunoDoLink(UUID consultoriaId, String hash, Instant agora) {
        return jdbc.query("select aluno_id from link_de_retirada where consultoria_id = ? and hash = ? and expira_em > ?",
                (rs, n) -> rs.getObject(1, UUID.class), consultoriaId, hash, Timestamp.from(agora)).stream().findFirst();
    }

    /** Uso único: 0 = já gasto, trocado ou vencido. Em paralelo, o segundo espera o primeiro e não acha mais a linha. */
    int gastarLink(UUID consultoriaId, String hash, Instant agora) {
        return jdbc.update("delete from link_de_retirada where consultoria_id = ? and hash = ? and expira_em > ?",
                consultoriaId, hash, Timestamp.from(agora));
    }

    void revogarLink(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from link_de_retirada where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }
}
