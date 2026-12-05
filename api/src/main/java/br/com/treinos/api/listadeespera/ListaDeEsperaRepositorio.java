package br.com.treinos.api.listadeespera;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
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
     * Uma instrução só, sem corrida: grava ou atualiza o mesmo e-mail (a origem antiga fica quando o envio novo não traz a sua).
     * Quem está {@code REMOVIDO} fica intocado: sem prova de posse do e-mail, um terceiro não pode trocar os dados, refazer o
     * consentimento nem esticar a guarda de 12 meses (volta à lista só à mão). Nas outras situações o reenvio troca nome, WhatsApp
     * e alunos (decisão de 04/12/2026: "atualiza os dados"; o limite por e-mail e o Turnstile seguram o abuso). Devolve se a linha
     * é nova; a linha {@code REMOVIDO} não volta no {@code returning} e conta como repetida.
     */
    public boolean gravar(ListaDeEspera.Inscrito i, String versaoConsentimento) {
        List<Boolean> novo = jdbc.queryForList("insert into lista_de_espera(id, nome, email, whatsapp, alunos, utm_source, utm_medium, "
                        + "utm_campaign, utm_content, referrer, consentimento_em, consentimento_versao) "
                        + "values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, now(), ?) "
                        + "on conflict ((lower(email))) do update set nome = excluded.nome, whatsapp = excluded.whatsapp, "
                        + "alunos = excluded.alunos, utm_source = coalesce(excluded.utm_source, lista_de_espera.utm_source), "
                        + "utm_medium = coalesce(excluded.utm_medium, lista_de_espera.utm_medium), "
                        + "utm_campaign = coalesce(excluded.utm_campaign, lista_de_espera.utm_campaign), "
                        + "utm_content = coalesce(excluded.utm_content, lista_de_espera.utm_content), "
                        + "referrer = coalesce(excluded.referrer, lista_de_espera.referrer), "
                        + "consentimento_em = excluded.consentimento_em, consentimento_versao = excluded.consentimento_versao, "
                        + "atualizado_em = now() "
                        + "where lista_de_espera.situacao <> 'REMOVIDO' "
                        + "returning (xmax = 0)",
                Boolean.class, UUID.randomUUID(), i.nome(), i.email(), i.whatsapp(), i.alunos(), i.utmSource(), i.utmMedium(),
                i.utmCampaign(), i.utmContent(), i.referrer(), versaoConsentimento);
        return !novo.isEmpty() && Boolean.TRUE.equals(novo.get(0));
    }

    public int apagarParadosHaMaisDe12Meses() {
        return jdbc.update("delete from lista_de_espera where atualizado_em < now() - interval '12 months'");
    }
}
