package br.com.treinos.api.conversas;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Corpos e respostas das conversas. O token de acesso só entra. */
public final class ConversasDtos {

    private ConversasDtos() {
    }

    /** {@code NAO_CONECTADA} só existe na resposta (não há linha); as outras são as gravadas. */
    public enum Situacao { NAO_CONECTADA, CONECTANDO, TRAZENDO, CONECTADA, ATENCAO, DESCONECTADA, ERRO }

    public record ConexaoRequest(@NotNull @Size(max = 40) String phoneNumberId, @NotNull @Size(max = 40) String wabaId,
                                 @NotNull @Size(max = 1024) String accessToken, Long versao) {

        @Override
        public String toString() {
            return "ConexaoRequest[...]";
        }
    }

    /**
     * {@code motivo}: código curto do porquê da situação ({@code PELO_APP}, o evento ou o motivo da Meta), nunca texto dela.
     * {@code conexaoManual}: a conexão com token está liberada.
     */
    public record ConexaoResponse(Situacao situacao, String motivo, String numeroExibicao, Instant conectadaEm,
                                  Instant desconectadaEm, Long versao, boolean conexaoManual) {

        @Override
        public String toString() {
            return "ConexaoResponse[situacao=" + situacao + "]";
        }
    }
}
