package br.com.treinos.api.pagamentos;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** {@code GET /financeiro/pendencias-de-cobranca}: só id, nome do aluno e dias; nunca valor, e-mail nem telefone. */
public final class PendenciasDeCobrancaDtos {

    private PendenciasDeCobrancaDtos() {
    }

    public enum TipoDePendencia { ATRASO, SEM_PAGAMENTO_APOS_LEMBRETE }

    /** {@code ultimoLembreteEm}: o envio do lembrete DEPOIS; nulo no {@code ATRASO}. */
    public record PendenciaDeCobranca(TipoDePendencia tipo, UUID alunoId, String alunoNome, UUID cobrancaId,
                                      long diasDeAtraso, Instant ultimoLembreteEm) { }

    /** Até 50 itens, um por aluno; {@code total} conta todos os alunos com pendência. */
    public record PendenciasDeCobranca(List<PendenciaDeCobranca> itens, long total) { }
}
