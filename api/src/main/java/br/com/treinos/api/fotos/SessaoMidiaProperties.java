package br.com.treinos.api.fotos;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Limites da mídia do treino (V199). A chave que liga é a das fotos ({@code TREINOS_FOTOS_HABILITADO}); aqui só o teto diário.
 *
 * @param porDia fotos e vídeos novos por aluno em 24 h ({@code TREINOS_SESSAO_MIDIA_POR_DIA}, padrão 40)
 */
@ConfigurationProperties("treinos.sessao-midia")
public record SessaoMidiaProperties(Integer porDia) {

    public static final int POR_DIA_PADRAO = 40;

    public SessaoMidiaProperties {
        porDia = porDia == null || porDia < 1 ? POR_DIA_PADRAO : porDia;
    }
}
