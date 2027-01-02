package br.com.treinos.api.profissionais;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.inscricoes.CodigoDeInscricao;
import br.com.treinos.api.profissionais.ProfissionaisDtos.CartaoDoProfissional;
import br.com.treinos.api.web.Buscas;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Leituras públicas entre consultorias, sem login nem {@code TenantContext}, em SQL nativo (permitido no {@code ArquiteturaTest}
 * por isso). Só existe para o visitante o perfil publicado, de membro ativo e de consultoria não suspensa; toda junção amarra
 * {@code consultoria_id}. Projeção fechada: nada de e-mail, telefone nem id de usuário.
 */
@Component
class ProfissionaisBusca {

    private static final String DE = " from perfil_profissional p "
            + "join usuario u on u.consultoria_id = p.consultoria_id and u.id = p.usuario_id ";
    private static final String VISIVEL = "p.publicado and u.ativo and not " + ContaLocalRepositorio.suspensaSql("p.consultoria_id");

    /** Filtros já prontos para o banco; nulo = não filtra. */
    record Filtro(Boolean online, Boolean presencial, String uf, String cidade, String especialidade, boolean comPreco, Long precoAte,
                  String texto) {
    }

    record Alvo(UUID consultoriaId, UUID perfilId) {
    }

    record Resultado(List<CartaoDoProfissional> profissionais, long total) {
    }

    private final JdbcTemplate jdbc;

    ProfissionaisBusca(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Alvo> visivel(String codigo) {
        if (!CodigoDeInscricao.valido(codigo)) {
            return Optional.empty();
        }
        return jdbc.query("select p.consultoria_id, p.id" + DE + "where p.codigo_publico = ? and " + VISIVEL,
                (rs, n) -> new Alvo(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), codigo).stream().findFirst();
    }

    /** O perfil visível de um link com nome, novo ou antigo (V625). Fora do ar, suspensa ou inexistente: vazio. */
    Optional<Alvo> porEndereco(String nome) {
        if (EnderecoDoPerfil.erro(nome) != null) {
            return Optional.empty();
        }
        return jdbc.query("select p.consultoria_id, p.id" + DE + "join endereco_do_perfil e on e.consultoria_id = p.consultoria_id "
                        + "and e.usuario_id = p.usuario_id where e.chave = ? and " + VISIVEL,
                (rs, n) -> new Alvo(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class)), EnderecoDoPerfil.chave(nome))
                .stream().findFirst();
    }

    Resultado buscar(Filtro f, LocalDate hoje, int pagina, int tamanho) {
        StringBuilder onde = new StringBuilder("where " + VISIVEL);
        List<Object> valores = new ArrayList<>();
        if (Boolean.TRUE.equals(f.online())) {
            onde.append(" and p.atende_online");
        }
        if (Boolean.TRUE.equals(f.presencial())) {
            onde.append(" and p.atende_presencial");
        }
        if (f.uf() != null) {
            onde.append(" and p.uf = ?");
            valores.add(f.uf());
        }
        if (f.cidade() != null) {
            onde.append(" and p.cidade_busca like ? escape '\\'");
            valores.add(Buscas.padraoSemAcento(f.cidade()));
        }
        if (f.especialidade() != null) {
            onde.append(" and p.especialidades_busca like ? escape '\\'");
            valores.add(Buscas.padraoSemAcento(f.especialidade()));
        }
        if (f.comPreco()) {
            onde.append(" and p.preco_mensal_centavos is not null");
        }
        if (f.precoAte() != null) {
            onde.append(" and p.preco_mensal_centavos <= ?");
            valores.add(f.precoAte());
        }
        // Cada palavra precisa aparecer na cidade, na especialidade ou no nome: "corrida toledo" acha quem tem as duas coisas.
        for (String palavra : Buscas.palavras(f.texto())) {
            onde.append(" and (p.cidade_busca like ? escape '\\' or p.especialidades_busca like ? escape '\\'"
                    + " or lower(translate(p.nome_publico, ?, ?)) like ? escape '\\')");
            String padrao = Buscas.padraoSemAcento(palavra);
            valores.addAll(List.of(padrao, padrao, Buscas.DE, Buscas.PARA, padrao));
        }
        long total = jdbc.queryForObject("select count(*)" + DE + onde, Long.class, valores.toArray());
        valores.add(tamanho);
        valores.add((long) pagina * tamanho);
        List<CartaoDoProfissional> linhas = jdbc.query("select p.codigo_publico, p.nome_publico, p.especialidades, p.atende_online, "
                + "p.atende_presencial, p.cidade, p.uf, p.preco_mensal_centavos, p.registro_profissional, p.registro_verificado_em, "
                + "p.registro_verificado_ate, f.atualizada_em, co.nome" + DE
                + "join consultoria co on co.id = p.consultoria_id "
                + "left join perfil_profissional_foto f on f.consultoria_id = p.consultoria_id and f.perfil_id = p.id "
                + onde + " order by lower(p.nome_publico), p.id limit ? offset ?", (rs, n) -> {
            long preco = rs.getLong(8);
            Long precoMensal = rs.wasNull() ? null : preco;
            Date em = rs.getDate(10);
            Date ate = rs.getDate(11);
            boolean selo = rs.getString(9) != null && ate != null && !ate.toLocalDate().isBefore(hoje);
            Timestamp foto = rs.getTimestamp(12);
            return new CartaoDoProfissional(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBoolean(4), rs.getBoolean(5),
                    rs.getString(6), rs.getString(7), precoMensal, selo ? em.toLocalDate() : null, foto != null,
                    foto == null ? null : foto.toInstant(), rs.getString(13));
        }, valores.toArray());
        return new Resultado(linhas, total);
    }
}
