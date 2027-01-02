package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaDoAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.PlanoResponse;

import br.com.treinos.api.web.Fuso;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** Entidade para resposta HTTP. Nada aqui lê o banco: quem chama já tem os nomes. */
final class Respostas {

    private Respostas() {
    }

    static PlanoResponse plano(PlanoComercial p) {
        return new PlanoResponse(p.getId(), p.getNome(), p.getValorCentavos(), p.getPeriodicidade(),
                p.isArquivado(), p.getCriadoEm(), p.getVersao(), p.getTempoMinimoMeses(), p.getRegraDeSaida(),
                p.getLinkDePagamento(), p.isIncluiTreino(), p.isIncluiDieta(), p.isKiwifyAssinatura(), p.getKiwifyProdutoId(),
                p.isMostrarNaInscricao());
    }

    /** Sem o bloco {@code contrato} nem o desconto pendente: a resposta do aluno (que nunca vê o saldo). */
    static ContratacaoResponse contratacao(ContratacaoAluno c, String planoNome) {
        return montar(c, planoNome, null, null);
    }

    /** {@code contrato} é o bloco do contrato fechado, lido por quem chama ({@code CobrancaAlunoRepository.contratoDe}). */
    static ContratacaoResponse contratacao(ContratacaoAluno c, String planoNome, PagamentosDtos.ContratoDaContratacao contrato) {
        // O motivo do desconto fica fora: o pendente é só da equipe.
        var desconto = c.isVigente() && c.temDescontoPendente() ? new PagamentosDtos.DescontoPendente(c.getDescontoPedidoId(),
                c.getDescontoValorCentavos(), c.getDescontoPercentual(), c.getDescontoQuantidade(), c.getDescontoRestantes()) : null;
        return montar(c, planoNome, contrato, desconto);
    }

    private static ContratacaoResponse montar(ContratacaoAluno c, String planoNome, PagamentosDtos.ContratoDaContratacao contrato,
                                              PagamentosDtos.DescontoPendente desconto) {
        VigenciaDoPlano v = VigenciaDoPlano.de(c, LocalDate.now(Fuso.BRASILIA));
        return new ContratacaoResponse(c.getId(), c.getAlunoId(), c.getPlanoComercialId(), planoNome, c.getPeriodicidade(),
                c.getValorCentavos(), c.getMotivoValor(), c.getInicio(), c.getDiaVencimento(), c.getSituacao(),
                c.getEncerradaEm(), c.getCriadoEm(), c.getVersao(), v.termino(), v.diasRestantes(), v.alerta(),
                c.getMinimoAte(), contrato, desconto);
    }

    /** {@code alunoCpf}: o do aluno, já decidido por quem chama (nulo sem {@code ALUNO_SENSIVEL_LER}). */
    static CobrancaResponse cobranca(LinhaDeCobranca l, LocalDate hoje, String alunoCpf, boolean automatica) {
        CobrancaAluno c = l.cobranca();
        boolean vencida = c.vencida(hoje);
        return new CobrancaResponse(c.getId(), c.getContratacaoId(), c.getAlunoId(), l.alunoNome(), l.planoNome(),
                c.getCompetencia(), c.getVencimento(), c.getValorCentavos(), c.getSituacao(), vencida,
                vencida ? diasDeAtraso(c, hoje) : null, c.getForma(), c.getProvedor(), c.getPagoEm(), c.getBaixaPor(),
                l.baixaPorNome(), c.getObservacao(), c.getMotivo(), c.getVersao(), c.getCriadoEm(), c.getIdExterno(),
                alunoCpf, c.getTipo(), c.getDescricao(), c.getAcordoId(), automatica ? CobrancaAutomatica.KIWIFY : null,
                valorOriginal(c), c.getVencimentoOriginal(), ajuste(c, automatica), c.getParcialDeId(),
                c.getRecebidoEmParteCentavos(), l.parcialDeSituacao());
    }

    /** O valor de antes do desconto e das partes já recebidas: a coluna guarda só a diferença sobre o que falta. */
    private static Long valorOriginal(CobrancaAluno c) {
        return c.getValorOriginalCentavos() == null || c.getRecebidoEmParteCentavos() == null ? c.getValorOriginalCentavos()
                : Long.valueOf(c.getValorOriginalCentavos() + c.getRecebidoEmParteCentavos());
    }

    private static AjusteDeCobrancaDtos.Ajuste ajuste(CobrancaAluno c, boolean automatica) {
        String motivo = AjusteDeCobrancaService.motivoSemAjuste(c, automatica);
        String semDesconto = AjusteDeCobrancaService.motivoSemDesconto(c, automatica);
        String semParcial = PagamentoParcialService.motivoSemParcial(c, automatica);
        return new AjusteDeCobrancaDtos.Ajuste(motivo == null, motivo, semDesconto == null, semDesconto, semParcial == null,
                semParcial);
    }

    /** Só o que o aluno pode ver: sem observação, motivo, quem deu a baixa nem o provedor. */
    static CobrancaDoAluno cobrancaDoAluno(CobrancaAluno c, LocalDate hoje, boolean automatica, boolean aceitaLinkProprio) {
        return new CobrancaDoAluno(c.getId(), c.getCompetencia(), c.getVencimento(), c.getValorCentavos(),
                c.getSituacao(), c.vencida(hoje), c.getForma(), c.getPagoEm(), c.getTipo(), c.getDescricao(),
                automatica ? CobrancaAutomatica.KIWIFY : null, doContrato(c), aceitaLinkProprio);
    }

    /** Entrada, parcela e pagamento do saldo de um contrato fechado: AVULSA ou RENEGOCIACAO só têm contratação nele (V098) ou no parcial. */
    static boolean doContrato(CobrancaAluno c) {
        return c.getContratacaoId() != null && c.getParcialDeId() == null && CobrancaAluno.DO_CONTRATO.contains(c.getTipo());
    }

    /** {@code serie} nula: não se repete. {@code hoje} resolve a situação da linha anterior a esta frente. */
    static LancamentoResponse lancamento(LancamentoFinanceiro l, SerieDeLancamento serie, LocalDate hoje) {
        return new LancamentoResponse(l.getId(), l.getData(), l.getDescricao(), l.getValorCentavos(), l.getTipo(),
                l.getCategoria(), l.getCriadoEm(), l.getVersao(), l.getCategoriaId(), l.getContaId(), l.situacaoEm(hoje),
                l.getVencimento(), l.getParaQuem(), l.getForma(), l.getObservacao(), l.getComprovanteId() != null,
                serie == null ? null : serie.getRepeticao(), serie == null ? null : l.getSerieNumero(),
                serie == null ? null : serie.getParcelas());
    }

    static long diasDeAtraso(CobrancaAluno c, LocalDate hoje) {
        return ChronoUnit.DAYS.between(c.getVencimento(), hoje);
    }
}
