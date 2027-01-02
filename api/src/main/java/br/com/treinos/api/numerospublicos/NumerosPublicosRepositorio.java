package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.alunos.PoliticaDeAcesso;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Date;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * A única contagem que atravessa consultorias para fora, por isso SQL nativo (lista do {@code ArquiteturaTest}) e só dois totais.
 * Conta só consultoria com plano liberado e {@code ATIVA} ou {@code INADIMPLENTE}: teste grátis, bloqueada, cancelada e sem linha
 * de direitos ficam de fora. Também ficam as do seed de demonstração e as da lista {@code TREINOS_NUMEROS_PUBLICOS_EXCLUIR}
 * (contas internas, que o banco não distingue). Treinador é o usuário da equipe ativo, sem o técnico do suporte, uma vez por
 * e-mail; aluno é o ativo, não anonimizado com o acesso ao app não desativado e sem prazo de teste vencido.
 */
@Component
public class NumerosPublicosRepositorio {

    public record Numeros(int treinadores, int alunos) {
    }

    private static final String CONTAGEM = """
            with contadas as (
                select d.consultoria_id from direitos_locais d
                where d.acesso_liberado and d.situacao in ('ATIVA', 'INADIMPLENTE')
                  and d.consultoria_id <> all (string_to_array(?, ',')::uuid[])
                  and not exists (select 1 from usuario x where x.consultoria_id = d.consultoria_id and x.email like '%@demo.local')
            )
            select
                (select count(distinct lower(u.email)) from usuario u join contadas c on c.consultoria_id = u.consultoria_id
                  where u.papel = 'TREINADOR' and u.ativo and not u.tecnico) as treinadores,
                (select count(*) from aluno a join contadas c on c.consultoria_id = a.consultoria_id
                  where a.ativo and a.anonimizado_em is null and a.acesso_desativado_em is null
                    and not (a.acesso_ate < ? and (""" + PoliticaDeAcesso.PRAZO_VALE + """
            ))) as alunos
            """;

    private final JdbcTemplate jdbc;

    public NumerosPublicosRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Numeros contar(List<UUID> excluidas) {
        return jdbc.queryForObject(CONTAGEM, (rs, n) -> new Numeros(rs.getInt("treinadores"), rs.getInt("alunos")),
                excluidas.stream().map(UUID::toString).collect(Collectors.joining(",")), Date.valueOf(PoliticaDeAcesso.hoje()));
    }
}
