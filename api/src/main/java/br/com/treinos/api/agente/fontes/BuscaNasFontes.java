package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.web.Buscas;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Busca textual do PostgreSQL em português sobre o texto sem acento (índice da V361). SQL nativo, sempre com {@code consultoria_id};
 * trecho bloqueado, fonte desligada ou fora do "Usar em" nunca saem. Cada palavra é um grupo com o singular e o plural; o trecho soma,
 * por grupo que casou, o peso da raridade da palavra (a comum pesa pouco).
 */
@Component
class BuscaNasFontes {

    private static final int PALAVRAS_MAXIMAS = 30;
    /** Palavras de pergunta e de ligação, sem acento (a lista do PostgreSQL é acentuada e não as tiraria). */
    private static final Set<String> VAZIAS = Set.of(("as os um uma uns umas de do da dos das em no na nos nas ao aos para pra por "
            + "pelo pela com sem sobre entre ate ou que se mas como qual quais quando quanto quanta quantos quantas onde porque pq "
            + "eu ele ela eles elas voce voces meu minha meus minhas seu sua seus suas esse essa esses essas este esta estes estas "
            + "isso isto aquilo ser sao foi era estao estou ter tem tenho ha vai vou devo deve devem posso pode podem preciso "
            + "precisa fazer faco faz feito usar uso usa dar dou quero quer acho melhor mais menos muito muita pouco ja ainda "
            + "tambem so nao sim entao aqui ali la nele nela dele dela num numa lhe me te").split(" "));

    private final JdbcTemplate jdbc;

    BuscaNasFontes(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Ids dos trechos, do mais ao menos relevante. {@code treinos}/{@code dietas}/{@code posts}: em que "Usar em" a fonte precisa estar. */
    List<UUID> buscar(UUID consultoriaId, Collection<String> termos, boolean treinos, boolean dietas, boolean posts, int limite) {
        List<String> grupos = grupos(termos);
        if (grupos.isEmpty()) return List.of();
        return jdbc.queryForList("""
                select id from (
                    select c.id, c.ordem, ln(1 + cast(c.total as float8) / count(*) over (partition by g.grupo)) as peso,
                           ts_rank(c.v, to_tsquery('portuguese', g.grupo), 1) as posicao
                    from (select t.id, t.ordem, to_tsvector('portuguese', t.busca) as v,
                                 (select count(*) from agente_fonte_trecho n where n.consultoria_id = ?) as total
                          from agente_fonte_trecho t
                          join agente_fonte f on f.consultoria_id = t.consultoria_id and f.id = t.fonte_id
                          where t.consultoria_id = ? and f.consultoria_id = ? and f.ligada and f.situacao = 'PRONTA' and not t.bloqueado
                            and ((? and f.usar_em_treinos) or (? and f.usar_em_dietas) or (? and f.usar_em_posts))
                            and to_tsvector('portuguese', t.busca) @@ to_tsquery('portuguese', ?)) c
                    join unnest(string_to_array(?, ';')) as g(grupo) on c.v @@ to_tsquery('portuguese', g.grupo)
                ) achado
                group by id, ordem
                order by sum(peso * (1 + posicao)) desc, ordem, id
                limit ?""",
                UUID.class, consultoriaId, consultoriaId, consultoriaId, treinos, dietas, posts, String.join("|", grupos),
                String.join(";", grupos), limite);
    }

    /** {@code "séries por músculo"} vira {@code ["series|serie", "musculo|musculos"]}. Só letras e números chegam ao tsquery. */
    static List<String> grupos(Collection<String> termos) {
        Set<String> palavras = new LinkedHashSet<>();
        for (String termo : termos) {
            Arrays.stream(Buscas.semAcento(termo).split("[^a-z0-9]+")).filter(p -> p.length() > 1 && !VAZIAS.contains(p))
                    .forEach(palavras::add);
        }
        List<String> grupos = new ArrayList<>();
        palavras.stream().limit(PALAVRAS_MAXIMAS).forEach(p -> grupos.add(String.join("|", formas(p))));
        return grupos;
    }

    /** A palavra, o singular e o plural: sem acento, o radical do PostgreSQL não junta "repetições" e "repetição". */
    private static Set<String> formas(String p) {
        Set<String> formas = new LinkedHashSet<>();
        formas.add(p);
        String base = p;
        if (p.endsWith("oes") || p.endsWith("aes")) base = p.substring(0, p.length() - 3) + "ao";
        else if (p.endsWith("ais") || p.endsWith("eis") || p.endsWith("ois")) base = p.substring(0, p.length() - 2) + "l";
        else if (p.endsWith("ns")) base = p.substring(0, p.length() - 2) + "m";
        else if (p.length() > 4 && (p.endsWith("res") || p.endsWith("zes"))) base = p.substring(0, p.length() - 2);
        else if (p.length() > 2 && p.endsWith("s")) base = p.substring(0, p.length() - 1);
        formas.add(base);
        if (base.endsWith("ao")) formas.add(base.substring(0, base.length() - 2) + "oes");
        else if (base.endsWith("al") || base.endsWith("el") || base.endsWith("ol")) formas.add(base.substring(0, base.length() - 1) + "is");
        else if (base.endsWith("m")) formas.add(base.substring(0, base.length() - 1) + "ns");
        else if (base.endsWith("r") || base.endsWith("z")) formas.add(base + "es");
        else formas.add(base + "s");
        return formas;
    }
}
