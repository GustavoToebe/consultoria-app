package br.com.treinos.api.conversas;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Os tipos de arquivo na fila de envio ({@link EnvioPorTipo}). */
@Configuration
class EnvioDeMidiaConfiguracao {

    @Bean
    EnvioPorTipo envioDeImagem(MidiaDasConversas midia) {
        return midia.envio(ConversasDtos.Tipo.IMAGEM);
    }

    @Bean
    EnvioPorTipo envioDeVideo(MidiaDasConversas midia) {
        return midia.envio(ConversasDtos.Tipo.VIDEO);
    }

    @Bean
    EnvioPorTipo envioDeAudio(MidiaDasConversas midia) {
        return midia.envio(ConversasDtos.Tipo.AUDIO);
    }

    @Bean
    EnvioPorTipo envioDeDocumento(MidiaDasConversas midia) {
        return midia.envio(ConversasDtos.Tipo.DOCUMENTO);
    }
}
