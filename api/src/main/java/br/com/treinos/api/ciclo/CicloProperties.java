package br.com.treinos.api.ciclo;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Acompanhamento do ciclo menstrual ({@code TREINOS_CICLO_HABILITADO}). Ligado por padrão (leva 1, 27/11; em produção vale o `consultoria.env`; antes era desligado por decisão de 27/10).
 * Com a chave desligada, as rotas da aluna e do treinador respondem 503
 * {@code CICLO_INDISPONIVEL_NO_APP} (menos baixar e apagar os próprios dados, da titular) e o app esconde tudo ({@code cicloHabilitado} no {@code GET /eu}). Apagar na
 * anonimização e desligar quando o sexo deixa de ser feminino rodam sempre; o arquivo de dados que a equipe baixa sai sem a seção.
 */
@ConfigurationProperties("treinos.ciclo")
public record CicloProperties(boolean habilitado) {
}
