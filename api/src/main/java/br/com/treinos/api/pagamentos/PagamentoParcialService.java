package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.PagamentosDtos.ParcialRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.ParcialResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.PreviaDoParcial;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

/**
 * Registrar que entrou só parte de uma cobrança (item 24 parte 3). A cobrança segue ABERTA, com o mesmo vencimento e o resto do
 * valor; o que entrou vira uma linha PAGA à parte ({@link CobrancaAluno#parcialDe}), que é o que os totais somam. Nada vai ao
 * provedor: o link sai, e um link antigo pago depois cai em "Para conferir" porque o valor não bate. Idempotente pelo
 * {@code pedidoId}. Desfazer é o {@link BaixaDeCobranca#desfazerBaixa} da linha paga.
 */
@Service
public class PagamentoParcialService {

    static final String SO_MENSALIDADE_OU_AVULSA = "Pagamento parcial vale para mensalidade e cobrança avulsa: saída, acordo de "
            + "renegociação e contrato fechado não aceitam.";
    private static final DateTimeFormatter MES = DateTimeFormatter.ofPattern("MM/yyyy");

    private final Travas travas;
    private final CobrancaAlunoRepository cobrancas;
    private final CobrancaAutomatica automatica;
    private final FilaDeCancelamentoAsaas fila;
    private final ContasDaBaixa contas;
    private final CobrancaService respostas;
    private final Auditoria auditoria;

    PagamentoParcialService(Travas travas, CobrancaAlunoRepository cobrancas, CobrancaAutomatica automatica,
                            FilaDeCancelamentoAsaas fila, ContasDaBaixa contas, CobrancaService respostas, Auditoria auditoria) {
        this.travas = travas;
        this.cobrancas = cobrancas;
        this.automatica = automatica;
        this.fila = fila;
        this.contas = contas;
        this.respostas = respostas;
        this.auditoria = auditoria;
    }

    /** Por que a cobrança não aceita pagamento parcial, ou nulo se aceita (vai em {@code ajuste.parcialMotivo}). */
    static String motivoSemParcial(CobrancaAluno c, boolean automatica) {
        String motivo = AjusteDeCobrancaService.motivoSemAjuste(c, automatica);
        if (motivo != null) {
            return motivo;
        }
        boolean aceita = c.getTipo() == CobrancaAluno.Tipo.MENSALIDADE
                || (c.getTipo() == CobrancaAluno.Tipo.AVULSA && !Respostas.doContrato(c));
        return aceita ? null : SO_MENSALIDADE_OU_AVULSA;
    }

    /** {@code repetido}: o mesmo pedido já tinha sido lançado. */
    public record Feito(ParcialResponse resposta, boolean repetido) { }

    @Transactional(readOnly = true)
    public PreviaDoParcial previa(UUID id, Long valorCentavos) {
        CobrancaAluno c = cobrancas.findById(id).orElseThrow(Travas::cobrancaNaoEncontrada);
        exigirElegivel(c);
        long parte = exigirValor(c, valorCentavos);
        return new PreviaDoParcial(c.getValorCentavos(), parte, c.getValorCentavos() - parte, c.getVencimento(),
                c.getRecebidoEmParteCentavos() == null ? 0 : c.getRecebidoEmParteCentavos(), c.getLinkUrl() != null);
    }

    @Transactional
    public Feito registrar(UUID id, ParcialRequest r, UUID usuarioId) {
        CobrancaService.exigirDadosDaBaixa(r.data(), r.forma(), LocalDate.now(Fuso.BRASILIA));
        // Quem saiu ainda pode pagar parte do que deve, como na baixa.
        CobrancaAluno c = travas.daCobrancaDeAlunoQueSaiu(id).cobranca();
        // Antes da situação e da versão: o segundo toque chega com a versão velha.
        var feita = cobrancas.findFirstByPedidoId(r.pedidoId()).orElse(null);
        if (feita != null) {
            if (!id.equals(feita.getParcialDeId()) || feita.getValorCentavos() != r.valorCentavos()
                    || !r.data().equals(feita.getPagoEm()) || feita.getForma() != r.forma()) {
                throw new ConflictException("Este pedido já foi usado em outro lançamento.", "PEDIDO_JA_USADO");
            }
            return new Feito(resposta(id, feita.getId()), true);
        }
        exigirElegivel(c);
        if (!r.versao().equals(c.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta cobrança. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        long valor = exigirValor(c, r.valorCentavos());
        UUID conta = contas.resolver(r.contaId(), CobrancaAluno.MANUAL, r.forma());
        LocalDate mes = c.getCompetencia() != null ? c.getCompetencia() : c.getVencimento();
        CobrancaAluno parte = CobrancaAluno.parcialDe(c, r.pedidoId(), "Pagamento parcial (" + MES.format(mes) + ")", valor);
        parte.pagar(CobrancaAluno.MANUAL, r.forma(), r.data(), usuarioId, Buscas.opcional(r.observacao()), null);
        parte.entrouNaConta(conta);
        c.receberParte(valor);
        parte = cobrancas.save(parte);
        cobrancas.flush();
        auditoria.registrarEvento("COBRANCA_PAGA_EM_PARTE", "COBRANCA", id, "Registrou o pagamento de parte de uma cobrança.");
        return new Feito(resposta(id, parte.getId()), false);
    }

    private ParcialResponse resposta(UUID id, UUID parteId) {
        return new ParcialResponse(respostas.resposta(id), respostas.resposta(parteId));
    }

    private void exigirElegivel(CobrancaAluno c) {
        boolean daKiwify = c.getSituacao() == CobrancaAluno.Situacao.ABERTA && automatica.eh(c);
        String motivo = motivoSemParcial(c, daKiwify);
        if (motivo == null && fila.temDaCobranca(c.getConsultoriaId(), c.getId())) {
            motivo = AjusteDeCobrancaService.NO_OVERTRAINING_PAY;
        }
        if (motivo != null) {
            throw new ConflictException(motivo, "AJUSTE_INDISPONIVEL");
        }
    }

    private static long exigirValor(CobrancaAluno c, Long valor) {
        if (valor == null || valor < 1 || valor >= c.getValorCentavos()) {
            throw new ValidacaoException("Confira o pagamento parcial.", "PARCIAL_INVALIDO", List.of(new ApiError.FieldError(
                    "valorCentavos", "Informe um valor menor que o da cobrança. Para quitar, use Registrar pagamento.")));
        }
        return valor;
    }
}
