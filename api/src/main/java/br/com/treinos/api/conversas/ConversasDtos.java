package br.com.treinos.api.conversas;

import br.com.treinos.api.agenda.TipoDeCompromisso;
import br.com.treinos.api.inscricoes.SituacaoInscricao;
import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

import java.time.Instant;
import java.time.LocalDate;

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
                                  Instant desconectadaEm, Long versao, boolean conexaoManual, boolean cadastroDisponivel) {

        @Override
        public String toString() {
            return "ConexaoResponse[situacao=" + situacao + "]";
        }
    }

    /** O que a janela da Meta precisa; {@code state} é de uso único. */
    public record InicioDoCadastro(String state, String appId, String configId) {
        @Override
        public String toString() {
            return "InicioDoCadastro[...]";
        }
    }

    /** {@code phoneNumberId} pode faltar (a Meta não o manda na coexistência): o servidor acha o número da conta. */
    public record CadastroRequest(@NotNull @Size(max = 2048) String codigo, @NotNull @Size(max = 100) String state,
                                  @NotNull @Size(max = 40) String wabaId, @Size(max = 40) String phoneNumberId) {
        @Override
        public String toString() {
            return "CadastroRequest[...]";
        }
    }

    public enum SituacaoDoHistorico { NENHUMA, PEDIDA, TRAZENDO, CONCLUIDA, RECUSADA, FALHOU }

    /** {@code progresso}: de 0 a 100, como a Meta informa. {@code conversas}: criadas pelo histórico. */
    public record HistoricoResponse(SituacaoDoHistorico situacao, int progresso, int fase, int contatos, int conversas) {
    }

    public enum Origem { CONTATO, APP, CELULAR, AVISO }

    public enum Tipo { TEXTO, IMAGEM, VIDEO, AUDIO, DOCUMENTO, FIGURINHA, LOCALIZACAO, CONTATO, REACAO, MODELO, NAO_SUPORTADA }

    public enum SituacaoDaMensagem { RECEBIDA, ENVIANDO, ENVIADA, ENTREGUE, LIDA, NAO_ENVIADA, CONFERIR }

    public enum Vinculo { ALUNO, INTERESSADO, SEM_CADASTRO }

    public enum Filtro { TODAS, NAO_LIDAS, ALUNOS, INTERESSADOS, SEM_CADASTRO, ESCONDIDAS }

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

    /** Um dos dois liga; os dois vazios desfazem o vínculo. */
    public record VincularRequest(UUID alunoId, UUID inscricaoId) {
    }

    /** Exatamente um dos dois. */
    public record PorCadastroRequest(UUID alunoId, UUID inscricaoId) {
    }

    /** Nulo: não há conversa que quem pede veja. */
    public record PorCadastroResponse(UUID conversaId) {
    }

    public record CriarInteressadoRequest(@NotBlank @Size(max = 120) String nome) {
        @Override
        public String toString() {
            return "CriarInteressadoRequest[...]";
        }
    }

    /**
     * "Sobre o aluno". Cada bloco só vem para quem tem a permissão da rota de origem: sem ela, o campo não existe na resposta
     * (bloco presente e vazio = pode ver e não há o quê). {@code candidatos}: alunos com o telefone de uma conversa sem cadastro.
     */
    public record SobreResponse(Vinculo vinculo, UUID alunoId, UUID inscricaoId, boolean podeDesfazer, boolean podeApagar, List<Candidato> candidatos,
                                @JsonInclude(JsonInclude.Include.NON_NULL) SobreAluno aluno,
                                @JsonInclude(JsonInclude.Include.NON_NULL) SobreInteressado interessado,
                                @JsonInclude(JsonInclude.Include.NON_NULL) UltimoTreino ultimoTreino,
                                @JsonInclude(JsonInclude.Include.NON_NULL) UltimaAtualizacao atualizacao,
                                @JsonInclude(JsonInclude.Include.NON_NULL) PlanoDoAluno plano,
                                @JsonInclude(JsonInclude.Include.NON_NULL) ProximoCompromisso compromisso,
                                @JsonInclude(JsonInclude.Include.NON_NULL) Observacoes observacoes) {
        @Override
        public String toString() {
            return "SobreResponse[" + vinculo + "]";
        }
    }

    public record Candidato(UUID alunoId, String nome) {
        @Override
        public String toString() {
            return "Candidato[" + alunoId + "]";
        }
    }

    public record SobreAluno(String nome, LocalDate desde) {
        @Override
        public String toString() {
            return "SobreAluno[...]";
        }
    }

    public record SobreInteressado(String nome, SituacaoInscricao situacao) {
        @Override
        public String toString() {
            return "SobreInteressado[...]";
        }
    }

    /** {@code data} nula: nenhum treino concluído nos últimos 90 dias. */
    public record UltimoTreino(LocalDate data, String sessao, Long series) {
    }

    /** {@code data} nula: o aluno ainda não enviou nenhuma. */
    public record UltimaAtualizacao(UUID id, LocalDate data, boolean esperandoRevisao) {
    }

    /** {@code nome} nulo: sem plano ativo. {@code diasDeAtraso} nulo: em dia. */
    public record PlanoDoAluno(String nome, LocalDate proximoVencimento, Long diasDeAtraso) {
    }

    /** {@code inicio} nulo: nada marcado. */
    public record ProximoCompromisso(Instant inicio, TipoDeCompromisso tipo) {
    }

    /** As observações da ficha (dado sensível). */
    public record Observacoes(String texto) {
        @Override
        public String toString() {
            return "Observacoes[...]";
        }
    }

    public record MensagemDoWhatsAppExportada(String telefoneDoContato, boolean daConsultoria, Tipo tipo, String texto,
                                              Instant enviadaEm, Instant editadaEm, Instant apagadaEm) {
        @Override
        public String toString() {
            return "MensagemDoWhatsAppExportada[" + tipo + "]";
        }
    }
}
