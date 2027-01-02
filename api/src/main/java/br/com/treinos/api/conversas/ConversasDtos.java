package br.com.treinos.api.conversas;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

import java.time.Instant;

/** Corpos e respostas das conversas. O token de acesso só entra. */
public final class ConversasDtos {

    private ConversasDtos() {
    }

    /** {@code NAO_CONECTADA} (não há linha) e {@code SUSPENSA} (a consultoria) só existem na resposta; as outras são as gravadas. */
    public enum Situacao { NAO_CONECTADA, CONECTANDO, TRAZENDO, CONECTADA, ATENCAO, DESCONECTADA, ERRO, SUSPENSA }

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

    public enum Origem { CONTATO, APP, CELULAR, AVISO }

    public enum Tipo { TEXTO, IMAGEM, VIDEO, AUDIO, DOCUMENTO, FIGURINHA, LOCALIZACAO, CONTATO, REACAO, MODELO, NAO_SUPORTADA }

    public enum SituacaoDaMensagem { RECEBIDA, ENVIANDO, ENVIADA, ENTREGUE, LIDA, NAO_ENVIADA, CONFERIR }

    public enum Vinculo { ALUNO, INTERESSADO, SEM_CADASTRO }

    public enum Filtro { TODAS, NAO_LIDAS, ALUNOS, INTERESSADOS, SEM_CADASTRO }

    /** A última mensagem, para a lista. {@code daConsultoria}: saiu daqui (app, celular ou aviso). */
    public record Previa(Tipo tipo, String texto, boolean daConsultoria, boolean apagada) {
        @Override
        public String toString() {
            return "Previa[" + tipo + "]";
        }
    }

    /**
     * Inscrição com o telefone de uma conversa sem cadastro, para o dono ligar à mão. {@code jaEhAluno}: ligar leva ao aluno.
     */
    public record Sugestao(UUID inscricaoId, String nome, boolean jaEhAluno) {
        @Override
        public String toString() {
            return "Sugestao[" + inscricaoId + "]";
        }
    }

    /** {@code sugestoes}: só na resposta de uma conversa; na lista vem vazia. */
    public record ConversaResumo(UUID id, String nome, String telefone, Vinculo vinculo, UUID alunoId, UUID inscricaoId, Previa previa,
                                 Instant ultimaMensagemEm, int naoLidas, boolean arquivada, Instant respostaLivreAte,
                                 List<Sugestao> sugestoes) {
        @Override
        public String toString() {
            return "ConversaResumo[" + id + "]";
        }
    }

    public record ListaResponse(List<ConversaResumo> conversas, String proximoCursor) {
    }

    /** {@code naoLidas}: quantas conversas têm mensagem não lida. */
    public record ContadoresResponse(long naoLidas) {
    }

    public record UsoDoMes(long enviadas, int gratis, boolean estimativa) {
    }

    public record SituacaoResponse(Situacao situacao, UsoDoMes usoDoMes) {
    }

    public record MensagemResponse(UUID id, UUID idDoAparelho, Origem origem, Tipo tipo, SituacaoDaMensagem situacao, String motivo,
                                   String texto, UUID autorId, String autorNome, UUID respondeA, boolean importada,
                                   Instant enviadaEm, Instant editadaEm, Instant apagadaEm, AnexosDasMensagens.Midia midia) {
        @Override
        public String toString() {
            return "MensagemResponse[" + id + "]";
        }
    }

    /** {@code antes}: cursor da página anterior (nulo = acabou). {@code sincronizadoAte}: o próximo {@code depois}. */
    public record MensagensResponse(List<MensagemResponse> mensagens, String antes, Instant sincronizadoAte) {
    }

    public record EnviarRequest(@NotNull UUID idDoAparelho, @NotNull @Size(max = 4096) String texto, UUID respondeA) {
        @Override
        public String toString() {
            return "EnviarRequest[...]";
        }
    }

    public record BuscarRequest(@NotNull @Size(max = 100) String termo) {
        @Override
        public String toString() {
            return "BuscarRequest[...]";
        }
    }

    public record ArquivarRequest(@NotNull Boolean arquivada) {
    }

    public record VincularRequest(@NotNull UUID inscricaoId) {
    }

    public record MensagemDoWhatsAppExportada(String telefoneDoContato, boolean daConsultoria, Tipo tipo, String texto,
                                              Instant enviadaEm, Instant editadaEm, Instant apagadaEm) {
        @Override
        public String toString() {
            return "MensagemDoWhatsAppExportada[" + tipo + "]";
        }
    }
}
