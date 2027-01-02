package br.com.treinos.api.conversas;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Conversas pelo WhatsApp dentro do app ({@code TREINOS_WHATSAPP_CONVERSAS_HABILITADO}), desligado por padrão e independente dos
 * avisos ({@code TREINOS_WHATSAPP_HABILITADO}). O app secret, o verify token e a URL da Meta são os de {@code treinos.whatsapp}
 * (é o mesmo aplicativo, com um webhook só). Ligado, a subida exige também as chaves de cifra próprias.
 *
 * @param chaves      chaves AES-256 das conversas ({@code id:base64 de 32 bytes})
 * @param chaveAtiva  id da chave de {@code chaves} que cifra o que é gravado agora
 * @param tokenManual libera a conexão com token colado à mão (número de teste da Meta, antes do Embedded Signup)
 * @param appId       id do aplicativo da Meta, para o cadastro pela Meta (Embedded Signup)
 * @param configId    id da configuração do Login do Facebook para Empresas usada no cadastro
 */
@ConfigurationProperties("treinos.whatsapp-conversas")
public record ConversasProperties(boolean habilitado, String chaves, String chaveAtiva, boolean tokenManual, String appId,
                                  String configId) {

    public ConversasProperties {
        appId = appId == null ? "" : appId.strip();
        configId = configId == null ? "" : configId.strip();
        chaves = chaves == null ? "" : chaves.strip();
        chaveAtiva = chaveAtiva == null ? "" : chaveAtiva.strip();
        if (habilitado && (chaves.isBlank() || chaveAtiva.isBlank())) {
            throw new IllegalStateException("As conversas do WhatsApp estão ligadas, mas faltam TREINOS_WHATSAPP_CONVERSAS_CHAVES e "
                    + "TREINOS_WHATSAPP_CONVERSAS_CHAVE_ATIVA.");
        }
    }

    /** Sem os dois ids, o app não oferece o cadastro pela Meta. */
    public boolean cadastroDisponivel() {
        return !appId.isEmpty() && !configId.isEmpty();
    }

    @Override
    public String toString() {
        return "ConversasProperties[habilitado=" + habilitado + "]";
    }
}
