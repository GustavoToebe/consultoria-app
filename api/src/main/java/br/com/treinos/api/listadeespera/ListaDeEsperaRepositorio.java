package br.com.treinos.api.listadeespera;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * SQL da lista de espera ({@code lista_de_espera}, V138, tabela global sem {@code @TenantId}: quem está aqui ainda não é cliente).
 * O e-mail chega normalizado; a unicidade é em {@code lower(email)}. Liberada no {@code ArquiteturaTest}.
 */
@Component
public class ListaDeEsperaRepositorio {

    private final JdbcTemplate jdbc;

    public ListaDeEsperaRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Uma instrução só, sem corrida: grava ou atualiza o mesmo e-mail (a origem antiga fica quando o envio novo não traz a sua;
     * quem tinha pedido para sair volta como {@code NOVO}, com o consentimento novo). Devolve se a linha é nova.
     */
    public boolean gravar(ListaDeEspera.Inscrito i, String versaoConsentimento) {
        Boolean novo = jdbc.queryForObject("insert into lista_de_espera(id, nome, email, whatsapp, alunos, utm_source, utm_medium, "
                        + "utm_campaign, utm_content, referrer, consentimento_em, consentimento_versao) "
                        + "values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), ?) "
                        + "on conflict ((lower(email))) do update set nome = excluded.nome, whatsapp = excluded.whatsapp, "
                        + "alunos = excluded.alunos, utm_source = coalesce(excluded.utm_source, lista_de_espera.utm_source), "
                        + "utm_medium = coalesce(excluded.utm_medium, lista_de_espera.utm_medium), "
                        + "utm_campaign = coalesce(excluded.utm_campaign, lista_de_espera.utm_campaign), "
                        + "utm_content = coalesce(excluded.utm_content, lista_de_espera.utm_content), "
                        + "referrer = coalesce(excluded.referrer, lista_de_espera.referrer), "
                        + "consentimento_em = excluded.consentimento_em, consentimento_versao = excluded.consentimento_versao, "
                        + "situacao = case when lista_de_espera.situacao = 'REMOVIDO' then 'NOVO' else lista_de_espera.situacao end, "
                        + "atualizado_em = now() "
                        + "returning (xmax = 0)",
                Boolean.class, UUID.randomUUID(), i.nome(), i.email(), i.whatsapp(), i.alunos(), i.utmSource(), i.utmMedium(),
                i.utmCampaign(), i.utmContent(), i.referrer(), versaoConsentimento);
        return Boolean.TRUE.equals(novo);
    }

    public int apagarParadosHaMaisDe12Meses() {
        return jdbc.update("delete from lista_de_espera where atualizado_em < now() - interval '12 months'");
    }
}
