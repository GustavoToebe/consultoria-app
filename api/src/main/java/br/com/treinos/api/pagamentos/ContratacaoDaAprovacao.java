package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.BaixaDeCobranca.Baixa;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratarRequest;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * A contratação do "Aprovar aluno" (inscrições). Fora de {@code pagamentos/} ninguém lê contratação nem cobrança
 * (ArquiteturaTest), então a aprovação entra por aqui: contrata pelo mesmo {@link ContratacaoService#contratar} do Financeiro
 * (mesma regra de valor e de motivo; o valor vem do plano, ou do corpo com motivo) e, com o primeiro período pago, grava na
 * auditoria o pagamento da primeira cobrança, que o contratar não audita. Com o link pré-aceite pago, a primeira cobrança recebe
 * a baixa daquele pagamento ({@link #contratarComPagamentoOnline}). Roda dentro da transação de quem chama.
 */
@Service
public class ContratacaoDaAprovacao {

    private static final String MOTIVO_DO_LINK = "Valor pago no link de pagamento";

    private final ContratacaoService contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final CobrancaPreAceiteRepository preAceite;
    private final BaixaDeCobranca baixa;
    private final AvisoDePagamentoRepositorio avisos;
    private final Auditoria auditoria;

    ContratacaoDaAprovacao(ContratacaoService contratacoes, CobrancaAlunoRepository cobrancas,
                           CobrancaPreAceiteRepository preAceite, BaixaDeCobranca baixa,
                           AvisoDePagamentoRepositorio avisos, Auditoria auditoria) {
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.preAceite = preAceite;
        this.baixa = baixa;
        this.avisos = avisos;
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

    /**
     * O mesmo, para a inscrição paga pelo link: o contrato sai pelo valor que foi pago (outro valor no corpo é 422) e a primeira
     * cobrança é baixada com aquele pagamento (provedor, forma, dia, transação e líquido), pela regra de baixa do provedor. O link
     * guarda a cobrança que virou: nada fica para cobrar de novo. A inscrição já está travada por quem chama. Pagamento com
     * estorno ou contestação informados (conferidos ou não) é 409 {@code PAGAMENTO_ESTORNADO}: não vira mensalidade paga.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public UUID contratarComPagamentoOnline(UUID inscricaoId, UUID alunoId, UUID planoComercialId, Long valorCentavos,
                                            String motivoValor, UUID usuarioId) {
        CobrancaPreAceite paga = preAceite.daInscricaoParaAlterar(inscricaoId, CobrancaPreAceite.Situacao.PAGA)
                .orElseThrow(() -> new IllegalStateException("Inscrição paga online sem o pagamento."));
        if (avisos.estornoInformado(paga.getConsultoriaId(), paga.getProvedor(), paga.getTransacao())) {
            throw new ConflictException("O provedor avisou estorno ou contestação neste pagamento, então não dá para aprovar com ele. "
                    + "Confira no provedor. Se o dinheiro voltou para a pessoa, encerre esta inscrição, cadastre de novo e cobre. "
                    + "Se ficou com você, encerre, cadastre de novo e aprove com Pagamento confirmado.", "PAGAMENTO_ESTORNADO");
        }
        if (valorCentavos != null && valorCentavos != paga.getValorCentavos()) {
            throw new ValidacaoException("Confira os dados da aprovação.", "APROVACAO_INVALIDA",
                    List.of(new FieldError("valorCentavos", "O valor é o que foi pago no link.")));
        }
        String motivo = Buscas.opcional(motivoValor);
        // Com outro plano que não o do link, o motivo automático não vale: valor diferente do plano exige o motivo de quem aprova.
        boolean outroPlano = paga.getPlanoComercialId() != null && !paga.getPlanoComercialId().equals(planoComercialId);
        UUID contratacaoId = contratar(alunoId, planoComercialId, paga.getValorCentavos(), motivo != null || outroPlano ? motivo : MOTIVO_DO_LINK,
                false, usuarioId);
        // O aluno acabou de nascer: a primeira mensalidade é a única (ou a mais antiga) em aberto.
        CobrancaAluno primeira = cobrancas.findByAlunoIdAndSituacaoOrderByVencimentoAscIdAsc(alunoId,
                CobrancaAluno.Situacao.ABERTA).getFirst();
        CobrancaAluno baixada = baixa.baixarDoProvedor(primeira.getId(), new Baixa(paga.getProvedor(), paga.getForma(),
                paga.getPagaEm(), null, null, null, paga.getTransacao())).cobranca();
        if (ProvedorAsaas.CODIGO.equals(paga.getProvedor())) {
            baixada.registrarAsaasCobranca(paga.getTransacao());
        }
        baixada.registrarValorLiquido(paga.getValorLiquidoCentavos());
        baixada.reter(paga.getRetencaoCentavos());
        paga.vincular(baixada.getId());
        cobrancas.flush();
        auditoria.registrarEvento("PAGAMENTO_ONLINE_VINCULADO", "COBRANCA", baixada.getId(),
                "Vinculou o pagamento online do interessado à primeira cobrança do aluno.");
        return contratacaoId;
    }
}
