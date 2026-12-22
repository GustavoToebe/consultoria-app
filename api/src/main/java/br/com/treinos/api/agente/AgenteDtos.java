package br.com.treinos.api.agente;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Contrato HTTP do assistente. Nenhum campo fala em "token": o treinador vê só créditos. */
public final class AgenteDtos {

    private AgenteDtos() {
    }

    public record NovaConversa(UUID alunoContextoId) {
    }

    public record ConversaCriada(UUID id) {
    }

    public record EnviarMensagem(@NotBlank @Size(max = 2000) String texto, UUID alunoContextoId) {
    }

    /** {@code aPublicar}: o plano ainda tem rascunho não publicado (a conversa reaberta não oferece publicar de novo). */
    public record Alteracao(UUID id, String tipo, UUID planoId, UUID alunoId, List<String> descricoes, boolean desfeita,
                            boolean aPublicar) {
    }

    /** Cartão "Publicar" preparado pelo assistente; nada foi publicado. Quem publica é a rota comum, com o clique. */
    public record Publicacao(String tipo, UUID planoId, UUID alunoId, String titulo, long versao, boolean aPublicar) {
    }

    /** Uma conversa da própria pessoa, para reabrir. */
    public record ConversaResumo(UUID id, String titulo, UUID alunoContextoId, Instant criadoEm, Instant atualizadoEm) {
    }

    public record PreferenciaGuardada(UUID id, String texto) {
    }

    public record Creditos(long consumidos, long disponivelTotal, long disponivelMensal, long saldoAvulso, int percentualDisponivel) {
    }

    /** Resposta do assistente a uma mensagem. {@code etapas}: o que ele fez (consultas e edições), em ordem. */
    public record RespostaDoAgente(UUID mensagemId, String resposta, List<String> etapas, List<Alteracao> alteracoes,
                                   List<Publicacao> publicacoes, PreferenciaGuardada preferenciaSalva, Creditos creditos) {
    }

    public record MensagemDaConversa(UUID id, String papel, String texto, Instant criadoEm, List<Alteracao> alteracoes,
                                     List<Publicacao> publicacoes) {
    }

    public record ConversaDetalhe(UUID id, UUID alunoContextoId, List<MensagemDaConversa> mensagens) {
    }

    public record SaldoDeCreditos(long franquiaMensal, long usadosNoCiclo, long disponivelMensal, long saldoAvulso,
                                  long disponivelTotal, int percentualDisponivel, java.time.LocalDate renovaEm) {
    }
}
