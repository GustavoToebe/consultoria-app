package br.com.treinos.api.pagamentos;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Reajuste em lote de um plano e repasse por membro (item 24 parte 4). Dinheiro sempre em centavos. */
public final class ReajusteERepasseDtos {

    private ReajusteERepasseDtos() {
    }

    /** Uma contratação ou cobrança como a prévia a mostrou. */
    public record Visto(UUID id, Long versao) { }

    /** A confirmação: o valor visto e tudo o que a prévia disse que mudaria. */
    public record ReajusteRequest(Long valorCentavos, List<Visto> contratacoes, List<Visto> cobrancas) { }

    public enum MantidaNoReajuste {
        OUTRO_VALOR, COM_DESCONTO, PAGA_EM_PARTE, PAGAMENTO_EM_ANDAMENTO, CANCELAMENTO_FALHOU
    }

    public enum ForaDoReajuste { VALOR_COMBINADO, PAUSADA, PERIODICIDADE_DIFERENTE, CONTRATO_FECHADO, DESCONTO_MAIOR }

    public record CobrancaNoReajuste(UUID cobrancaId, Long versao, LocalDate vencimento, long valorAntesCentavos,
                                     long valorDepoisCentavos, MantidaNoReajuste mantida, boolean pagamentoGeradoDeixaDeValer) { }

    public record ContratacaoNoReajuste(UUID contratacaoId, Long versao, String alunoNome, long valorAntesCentavos,
                                        long valorDepoisCentavos, List<CobrancaNoReajuste> cobrancas) { }

    public record DeFora(UUID contratacaoId, String alunoNome, long valorCentavos, ForaDoReajuste motivo) { }

    /** {@code jaNoValor}: quem já paga o preço do plano. Os totais somam o valor por período de quem muda. */
    public record ReajusteResponse(long valorNovoCentavos, List<ContratacaoNoReajuste> contratacoes, List<DeFora> fora,
                                   int jaNoValor, long totalAntesCentavos, long totalDepoisCentavos, boolean repetido) { }

    /** {@code usuarioId} nulo é a linha "Sem responsável"; sem porcentagem, o repasse é nulo (nunca zero). */
    public record LinhaDoRepasse(UUID usuarioId, String nome, boolean ativo, BigDecimal percentual, long alunos,
                                 long recebidoCentavos, Long repasseCentavos) { }

    /** Um mês de onde a primeira porcentagem pode valer; sem nada recebido nele, o repasse é nulo. */
    public record MesDoRepasse(String mes, long recebidoCentavos, Long repasseCentavos) { }

    /** A {@link LinhaDoRepasse} com a porcentagem pedida e, só na primeira definição, os {@code meses} (o atual primeiro). */
    public record PreviaDoRepasse(UUID usuarioId, String nome, boolean ativo, BigDecimal percentual, long alunos,
                                  long recebidoCentavos, Long repasseCentavos, List<MesDoRepasse> meses) { }

    public record RepasseResponse(String mes, boolean parcial, long recebidoCentavos, long repasseCentavos,
                                  List<LinhaDoRepasse> linhas) { }
}
