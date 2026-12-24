package br.com.treinos.api.agente;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Contrato HTTP do assistente. Nenhum campo fala em "token": o treinador vê só créditos. */
public final class AgenteDtos {

    private AgenteDtos() {
    }

    /** {@code alunoId} nulo = conversa geral; com ele, a conversa é só daquele aluno até o fim. */
    public record NovaConversa(UUID alunoId) {
    }

    public record ConversaCriada(UUID id) {
    }

    public record EnviarMensagem(@NotBlank @Size(max = 2000) String texto) {
    }

    /** {@code aPublicar}: o plano ainda tem rascunho não publicado (a conversa reaberta não oferece publicar de novo). */
    public record Alteracao(UUID id, String tipo, UUID planoId, UUID alunoId, List<String> descricoes, boolean desfeita,
                            boolean aPublicar) {
    }

    /** Cartão "Publicar" preparado pelo assistente; nada foi publicado. Quem publica é a rota comum, com o clique. */
    public record Publicacao(String tipo, UUID planoId, UUID alunoId, String titulo, long versao, boolean aPublicar) {
    }

    /**
     * Ação sensível à espera da pessoa (cartão). {@code alvo} e {@code efeito} saem do banco com a permissão de agora: sem ela, nulo e
     * vazio. {@code situacao}: as de {@link AgenteProposta.Situacao}.
     */
    public record AcaoProposta(UUID id, String acao, String area, UUID alunoId, String titulo, String alvo, List<String> efeito,
                               boolean exigeNome, String situacao, Instant expiraEm) {
        @Override
        public String toString() {
            return "AcaoProposta[...]";
        }
    }

    /** {@code etapa} 1 ou 2; {@code nomeDigitado} só na 2 e quando {@code exigeNome}. */
    public record ConfirmarProposta(@NotNull @Min(1) @Max(2) Integer etapa, @Size(max = 200) String nomeDigitado) {
        @Override
        public String toString() {
            return "ConfirmarProposta[...]";
        }
    }

    /** O que o app chama uma vez, com o cabeçalho {@link ExecucaoDaProposta#CABECALHO}. {@code corpo} nulo = sem corpo. */
    public record Requisicao(String metodo, String caminho, Map<String, Object> corpo) {
        @Override
        public String toString() {
            return "Requisicao[...]";
        }
    }

    public record PropostaLiberada(Requisicao requisicao) {
    }

    /** Uma conversa da própria pessoa, para reabrir. {@code oculta}: o acesso de hoje não a mostra (sem título e sem aluno). */
    public record ConversaResumo(UUID id, String titulo, UUID alunoContextoId, Instant criadoEm, Instant atualizadoEm,
                                 boolean oculta) {
    }

    public record PreferenciaGuardada(UUID id, String texto) {
    }

    public record Creditos(long consumidos, long disponivelTotal, long disponivelMensal, long saldoAvulso, int percentualDisponivel) {
    }

    /** Resposta do assistente a uma mensagem. {@code etapas}: o que ele fez (consultas e edições), em ordem. */
    public record RespostaDoAgente(UUID mensagemId, String resposta, List<String> etapas, List<Alteracao> alteracoes,
                                   List<Publicacao> publicacoes, List<AcaoProposta> acoes, PreferenciaGuardada preferenciaSalva, Creditos creditos) {
    }

    /** {@code oculta}: o acesso de hoje não mostra a conversa; {@code texto} vem vazio. */
    public record MensagemDaConversa(UUID id, String papel, String texto, Instant criadoEm, List<Alteracao> alteracoes,
                                     List<Publicacao> publicacoes, List<AcaoProposta> acoes, boolean oculta) {
    }

    public record ConversaDetalhe(UUID id, UUID alunoContextoId, List<MensagemDaConversa> mensagens) {
    }

    public record SaldoDeCreditos(long franquiaMensal, long usadosNoCiclo, long disponivelMensal, long saldoAvulso,
                                  long disponivelTotal, int percentualDisponivel, java.time.LocalDate renovaEm) {
    }
}
