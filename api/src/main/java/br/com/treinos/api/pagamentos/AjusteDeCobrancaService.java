package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.DescontoRequest;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.NovoVencimentoRequest;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.PreviaDoDesconto;
import br.com.treinos.api.pagamentos.AjusteDeCobrancaDtos.PreviaDoDescontoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Mudar o vencimento e dar desconto numa cobrança ABERTA, sem montar acordo (D4 da inadimplência). Travas na ordem aluno →
 * contratação → cobrança, aceitando aluno inativo como o cancelar ({@link Travas#daCobrancaDeAlunoQueSaiu}); {@code versao}
 * conferida (409 {@code CONFLITO_EDICAO}). O valor final sai sempre da conta do servidor (o corpo traz só o desconto). Auditoria com
 * resumo fixo, sem valor, data nem motivo; o motivo do treinador fica em {@code cobranca_aluno.motivo}, como o da renegociação.
 */
@Service
public class AjusteDeCobrancaService {

    static final String NAO_ABERTA = "Só uma cobrança em aberto pode ser ajustada.";
    static final String DA_KIWIFY = "Esta cobrança é cobrada automaticamente pela Kiwify e não pode ser ajustada.";
    static final String NO_OVERTRAINING_PAY = "Há um pagamento em andamento no Overtraining Pay para esta cobrança; espere ele "
            + "terminar ou ser cancelado.";
    static final String DESCONTO_NO_CONTRATO = "Parcela de contrato fechado ou de acordo de renegociação não aceita desconto: "
            + "o total combinado mudaria. Mude só o vencimento.";
    private static final BigDecimal CEM = BigDecimal.valueOf(100);
    private static final BigDecimal MENOR_PERCENTUAL = new BigDecimal("0.01");

    private final Travas travas;
    private final CobrancaAlunoRepository cobrancas;
    private final CobrancaAutomatica automatica;
    private final LembretesRepositorio lembretes;
    private final CobrancaService respostas;
    private final Auditoria auditoria;
    private final PagamentosDoAluno pagamentos;
    private final FilaDeCancelamentoAsaas fila;

    AjusteDeCobrancaService(Travas travas, CobrancaAlunoRepository cobrancas, CobrancaAutomatica automatica,
                            LembretesRepositorio lembretes, CobrancaService respostas, Auditoria auditoria,
                            PagamentosDoAluno pagamentos, FilaDeCancelamentoAsaas fila) {
        this.travas = travas;
        this.cobrancas = cobrancas;
        this.automatica = automatica;
        this.lembretes = lembretes;
        this.respostas = respostas;
        this.auditoria = auditoria;
        this.pagamentos = pagamentos;
        this.fila = fila;
    }

    /**
     * Por que a cobrança não pode ser ajustada agora, ou nulo se pode. Não aberta; mensalidade cobrada pela Kiwify (a mesma noção do
     * {@code COBRANCA_AUTOMATICA}); cobrança já criada no Overtraining Pay (o valor e a data de lá ficariam desatualizados).
     */
    static String motivoSemAjuste(CobrancaAluno c, boolean automatica) {
        if (c.getSituacao() != CobrancaAluno.Situacao.ABERTA) {
            return NAO_ABERTA;
        }
        if (automatica) {
            return DA_KIWIFY;
        }
        return c.getAsaasCobrancaId() != null ? NO_OVERTRAINING_PAY : null;
    }

    /**
     * Por que o DESCONTO não vale agora, ou nulo se vale: os motivos de {@link #motivoSemAjuste} e, além deles, a parcela de acordo
     * (RENEGOCIACAO) e a entrada ou parcela de contrato fechado (o saldo do contrato é total − pago e o acordo fecha um total; o
     * desconto deixaria uma dívida falsa). A multa de saída do contrato fica fora da conta dele e aceita. Vai em
     * {@code ajuste.descontoPermitido}/{@code descontoMotivo} da resposta e no 409 da prévia e do desconto.
     */
    static String motivoSemDesconto(CobrancaAluno c, boolean automatica) {
        String motivo = motivoSemAjuste(c, automatica);
        if (motivo != null) {
            return motivo;
        }
        return c.getTipo() == CobrancaAluno.Tipo.RENEGOCIACAO || Respostas.doContrato(c) ? DESCONTO_NO_CONTRATO : null;
    }

    /**
     * Novo vencimento: de hoje (Brasília) a um ano, diferente do atual. A competência não muda; o link de pagamento sai e os
     * lembretes pendentes da cobrança são apagados para a rotina recriá-los pela data nova (o ENVIADO fica). Sem outra vencida, a
     * pausa por ATRASO sai, como ao pagar ou cancelar ({@link PagamentosDoAluno#reativarSeQuitou}).
     */
    @Transactional
    public CobrancaResponse mudarVencimento(UUID id, NovoVencimentoRequest r) {
        Travas.DaCobranca travada = travarAjustavel(id, r.versao(), false);
        CobrancaAluno c = travada.cobranca();
        LocalDate novo = r.vencimento();
        exigirNaFaixa(novo, LocalDate.now(Fuso.BRASILIA));
        if (novo.equals(c.getVencimento())) {
            throw invalido("vencimento", "Escolha uma data diferente do vencimento atual.");
        }
        c.mudarVencimento(novo, Buscas.opcional(r.motivo()));
        cobrancas.flush();
        lembretes.apagarPendentes(c.getConsultoriaId(), c.getId());
        auditoria.registrarEvento("COBRANCA_VENCIMENTO_ALTERADO", "COBRANCA", id, "Mudou o vencimento de uma cobrança.");
        pagamentos.reativarSeQuitou(travada.aluno(), false);
        return respostas.resposta(id);
    }

    static void exigirNaFaixa(LocalDate novo, LocalDate hoje) {
        if (novo.isBefore(hoje)) {
            throw invalido("vencimento", "O novo vencimento não pode ser anterior a hoje.");
        }
        if (novo.isAfter(hoje.plusYears(1))) {
            throw invalido("vencimento", "O novo vencimento pode ser no máximo daqui a um ano.");
        }
    }

    /** A conta do desconto, sem gravar nada. Sem permissão de ajuste = 409 {@code AJUSTE_INDISPONIVEL}. */
    @Transactional(readOnly = true)
    public PreviaDoDesconto previaDoDesconto(UUID id, PreviaDoDescontoRequest r) {
        CobrancaAluno c = cobrancas.findById(id).orElseThrow(Travas::cobrancaNaoEncontrada);
        exigirAjustavel(c, true);
        return conta(c.getValorCentavos(), r.valorCentavos(), r.percentual());
    }

    /**
     * Desconto sobre o valor atual; vale para mensalidade, avulsa e saída (nunca parcela de acordo nem de contrato fechado:
     * {@link #motivoSemDesconto}). O link sai.
     */
    @Transactional
    public CobrancaResponse darDesconto(UUID id, DescontoRequest r) {
        CobrancaAluno c = travarAjustavel(id, r.versao(), true).cobranca();
        PreviaDoDesconto conta = conta(c.getValorCentavos(), r.valorCentavos(), r.percentual());
        c.darDesconto(conta.valorFinalCentavos(), Buscas.opcional(r.motivo()));
        cobrancas.flush();
        auditoria.registrarEvento("COBRANCA_DESCONTO_DADO", "COBRANCA", id, "Deu desconto em uma cobrança.");
        return respostas.resposta(id);
    }

    /**
     * Exatamente um de {@code valorCentavos} ou {@code percentual} (0,01 a 100, até 2 casas, HALF_UP em centavos sobre o valor
     * atual); o desconto é maior que zero e o valor final de pelo menos 1 centavo. Fora disso, 422 {@code AJUSTE_INVALIDO}.
     */
    static PreviaDoDesconto conta(long valorAtual, Long valorCentavos, BigDecimal percentual) {
        if ((valorCentavos == null) == (percentual == null)) {
            throw invalido("valorCentavos", "Informe o desconto em reais ou em percentual (só um dos dois).");
        }
        long desconto;
        String campo;
        if (valorCentavos != null) {
            campo = "valorCentavos";
            desconto = valorCentavos;
        } else {
            campo = "percentual";
            if (percentual.compareTo(MENOR_PERCENTUAL) < 0 || percentual.compareTo(CEM) > 0
                    || percentual.stripTrailingZeros().scale() > 2) {
                throw invalido(campo, "O percentual vai de 0,01 a 100, com até duas casas.");
            }
            desconto = BigDecimal.valueOf(valorAtual).multiply(percentual)
                    .divide(CEM, 0, RoundingMode.HALF_UP).longValueExact();
        }
        if (desconto <= 0) {
            throw invalido(campo, "O desconto precisa ser maior que zero.");
        }
        if (valorAtual - desconto < 1) {
            throw invalido(campo, "O valor final da cobrança precisa ser de pelo menos R$ 0,01.");
        }
        return new PreviaDoDesconto(valorAtual, desconto, valorAtual - desconto);
    }

    private Travas.DaCobranca travarAjustavel(UUID id, Long versao, boolean desconto) {
        Travas.DaCobranca travada = travas.daCobrancaDeAlunoQueSaiu(id);
        CobrancaAluno c = travada.cobranca();
        exigirAjustavel(c, desconto);
        if (!versao.equals(c.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta cobrança. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        return travada;
    }

    private void exigirAjustavel(CobrancaAluno c, boolean desconto) {
        // A Kiwify só é consultada para a aberta (motivoSemAjuste olha a situação antes).
        boolean daKiwify = c.getSituacao() == CobrancaAluno.Situacao.ABERTA && automatica.eh(c);
        String motivo = desconto ? motivoSemDesconto(c, daKiwify) : motivoSemAjuste(c, daKiwify);
        // Cobrança anterior ainda por resolver no Asaas. Só aqui, na ação: a listagem não consulta a fila linha a linha.
        if (motivo == null && fila.temDaCobranca(c.getConsultoriaId(), c.getId())) {
            motivo = NO_OVERTRAINING_PAY;
        }
        if (motivo != null) {
            throw new ConflictException(motivo, "AJUSTE_INDISPONIVEL");
        }
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira o ajuste da cobrança.", "AJUSTE_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
