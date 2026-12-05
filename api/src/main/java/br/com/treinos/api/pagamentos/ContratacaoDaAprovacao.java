package br.com.treinos.api.pagamentos;

import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratarRequest;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.UUID;

/**
 * A contratação do "Aprovar aluno" (inscrições). Fora de {@code pagamentos/} ninguém lê contratação nem cobrança
 * (ArquiteturaTest), então a aprovação entra por aqui: contrata pelo mesmo {@link ContratacaoService#contratar} do Financeiro
 * (mesma regra de valor e de motivo; o valor vem do plano, ou do corpo com motivo) e, com o primeiro período pago, grava na
 * auditoria o pagamento da primeira cobrança, que o contratar não audita. Roda dentro da transação de quem chama.
 */
@Service
public class ContratacaoDaAprovacao {

    private final ContratacaoService contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final Auditoria auditoria;

    ContratacaoDaAprovacao(ContratacaoService contratacoes, CobrancaAlunoRepository cobrancas, Auditoria auditoria) {
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.auditoria = auditoria;
    }

    /**
     * Contrata hoje (Brasília), vencimento no dia de hoje do mês, sem meses anteriores. {@code valorCentavos} nulo = o do plano.
     * Devolve o id da contratação.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public UUID contratar(UUID alunoId, UUID planoComercialId, Long valorCentavos, String motivoValor,
                          boolean primeiroPeriodoPago, UUID usuarioId) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        UUID contratacaoId = contratacoes.contratar(alunoId, new ContratarRequest(planoComercialId, valorCentavos,
                motivoValor, hoje, hoje.getDayOfMonth(), primeiroPeriodoPago, false, null, null, null, null),
                usuarioId).id();
        if (primeiroPeriodoPago) {
            // O aluno acabou de nascer: só a primeira mensalidade pode estar paga.
            for (CobrancaAluno paga : cobrancas.findByAlunoIdAndSituacao(alunoId, CobrancaAluno.Situacao.PAGA)) {
                auditoria.registrarEvento("PAGAMENTO_MANUAL_REGISTRADO", "COBRANCA", paga.getId(),
                        "Registrou o pagamento de uma cobrança.");
            }
        }
        return contratacaoId;
    }
}
