package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.pagamentos.provedor.ProvedoresDePagamento;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Todas as mudanças de situação de uma cobrança, para qualquer provedor: a baixa manual do treinador passa por aqui e a
 * baixa que o provedor confirmou usa as mesmas regras. Cada operação trava aluno, contratação e
 * cobrança nessa ordem ({@link Travas}) e é idempotente: repetir devolve o estado atual com {@code mudou = false}, e só
 * quem mudou de verdade gera auditoria. Pagar ou cancelar nunca gera cobrança: a mensalidade nasce todo mês, paga ou não, pela
 * {@link RotinaDeGeracaoDeCobrancas}. A cobrança avulsa não tem contratação (nula em {@link Resultado}): as regras da parcela
 * única e do encerramento só valem quando há. Roda dentro da transação de quem chama.
 */
@Service
public class BaixaDeCobranca {

    /**
     * O pagamento a registrar. {@code versaoEsperada} só a baixa do treinador traz (o provedor não tem versão a conferir) e
     * {@code idExterno} só a do provedor (a transação dele). {@code contaId} é a conta que o treinador escolheu; nula = a padrão
     * da forma ({@link ContasDaBaixa}).
     */
    public record Baixa(String provedor, FormaDePagamento forma, LocalDate pagoEm, UUID baixaPor, String observacao,
                        Long versaoEsperada, String idExterno, UUID contaId) {

        public Baixa(String provedor, FormaDePagamento forma, LocalDate pagoEm, UUID baixaPor, String observacao,
                     Long versaoEsperada, String idExterno) {
            this(provedor, forma, pagoEm, baixaPor, observacao, versaoEsperada, idExterno, null);
        }

        public Baixa(String provedor, FormaDePagamento forma, LocalDate pagoEm, UUID baixaPor, String observacao,
                     Long versaoEsperada) {
            this(provedor, forma, pagoEm, baixaPor, observacao, versaoEsperada, null);
        }
    }

    /** A cobrança depois da operação, o nome do aluno e a contratação (para a resposta) e se algo mudou. */
    public record Resultado(CobrancaAluno cobranca, String alunoNome, ContratacaoAluno contratacao, boolean mudou) {
    }

    private final Travas travas;
    private final ProvedoresDePagamento provedores;
    private final CobrancaAlunoRepository cobrancas;
    private final PagamentosDoAluno pagamentos;
    private final ContasDaBaixa contas;

    BaixaDeCobranca(Travas travas, ProvedoresDePagamento provedores, CobrancaAlunoRepository cobrancas,
                    PagamentosDoAluno pagamentos, ContasDaBaixa contas) {
        this.contas = contas;
        this.travas = travas;
        this.provedores = provedores;
        this.cobrancas = cobrancas;
        this.pagamentos = pagamentos;
    }

    /** ABERTA vira PAGA; parcela única encerra a contratação (a avulsa não tem). */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado baixar(UUID cobrancaId, Baixa baixa) {
        return baixar(baixa, () -> travas.daCobrancaDeAlunoQueSaiu(cobrancaId));
    }

    /** A baixa que o provedor confirmou: a mesma regra, sem recusar aluno que saiu (ver {@link Travas#daCobrancaDoProvedor}). */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado baixarDoProvedor(UUID cobrancaId, Baixa baixa) {
        return baixar(baixa, () -> travas.daCobrancaDoProvedor(cobrancaId));
    }

    /** O provedor é conferido antes de travar nada: provedor desconhecido não toma lock. */
    private Resultado baixar(Baixa baixa, Supplier<Travas.DaCobranca> trava) {
        if (!provedores.conhece(baixa.provedor())) {
            throw new IllegalArgumentException("Provedor de pagamento desconhecido.");
        }
        Travas.DaCobranca t = trava.get();
        CobrancaAluno c = t.cobranca();
        if (c.getSituacao() == CobrancaAluno.Situacao.PAGA) {
            return resultado(t, false);
        }
        exigirAberta(c);
        conferirVersao(c, baixa.versaoEsperada());
        // Resolvida antes de pagar: conta recusada (404/409) não deixa a cobrança pela metade.
        UUID conta = contas.resolver(baixa.contaId(), baixa.provedor(), baixa.forma());
        c.pagar(baixa.provedor(), baixa.forma(), baixa.pagoEm(), baixa.baixaPor(), baixa.observacao(), baixa.idExterno());
        c.entrouNaConta(conta);
        encerrarSeParcelaUnica(c, t.contratacao());
        Resultado res = resultado(t, true);
        pagamentos.reativarSeQuitou(t.aluno(), baixa.baixaPor() == null);
        return res;
    }

    /**
     * Volta a baixa manual: PAGA vira ABERTA. Baixa de provedor não se desfaz aqui (409), nem a da parcela única de uma
     * contratação já encerrada (409 PARCELA_UNICA_ENCERRADA: reabrir cobraria de novo sem contratação). Já ABERTA: nada muda.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado desfazerBaixa(UUID cobrancaId, String motivo, Long versaoEsperada) {
        Travas.DaCobranca t = travas.daCobrancaDeAlunoQueSaiu(cobrancaId);
        CobrancaAluno c = t.cobranca();
        if (c.getParcialDeId() != null) {
            return desfazerParcial(t, motivo, versaoEsperada);
        }
        if (c.getSituacao() == CobrancaAluno.Situacao.ABERTA) {
            return resultado(t, false);
        }
        if (c.getSituacao() != CobrancaAluno.Situacao.PAGA) {
            throw new ConflictException("Só uma cobrança paga pode ter a baixa desfeita.", "COBRANCA_NAO_PAGA");
        }
        if (!CobrancaAluno.MANUAL.equals(c.getProvedor())) {
            throw new ConflictException("Só a baixa manual pode ser desfeita.", "BAIXA_NAO_MANUAL");
        }
        if (ehParcelaUnica(c, t.contratacao()) && t.contratacao().getSituacao() == ContratacaoAluno.Situacao.ENCERRADA) {
            throw new ConflictException("Esta cobrança era a parcela única de um plano já encerrado; para cobrar de novo, "
                    + "contrate o plano outra vez.", "PARCELA_UNICA_ENCERRADA");
        }
        conferirVersao(c, versaoEsperada);
        c.reabrir(motivo);
        return resultado(t, true);
    }

    /**
     * Desfazer um pagamento parcial (V631): o valor volta para a cobrança aberta e a linha paga vira CANCELADA (reabri-la criaria
     * uma segunda dívida). Só com a original aberta e sem pagamento em andamento no provedor. Já desfeito: nada muda.
     */
    private Resultado desfazerParcial(Travas.DaCobranca t, String motivo, Long versaoEsperada) {
        CobrancaAluno parte = t.cobranca();
        if (parte.getSituacao() == CobrancaAluno.Situacao.CANCELADA) {
            return resultado(t, false);
        }
        if (parte.getSituacao() != CobrancaAluno.Situacao.PAGA) {
            throw new ConflictException(parte.getSituacao() == CobrancaAluno.Situacao.CONTESTADA
                    ? "Este pagamento está contestado: use Manter paga e depois desfaça a baixa."
                    : "Só uma cobrança paga pode ter a baixa desfeita.", "COBRANCA_NAO_PAGA");
        }
        CobrancaAluno original = cobrancas.buscarParaAlterar(parte.getParcialDeId()).orElseThrow(Travas::cobrancaNaoEncontrada);
        if (original.getSituacao() != CobrancaAluno.Situacao.ABERTA) {
            throw new ConflictException(original.getSituacao() == CobrancaAluno.Situacao.PAGA
                    && CobrancaAluno.MANUAL.equals(original.getProvedor())
                    ? "A cobrança deste pagamento parcial já foi paga: desfaça antes a baixa dela. Se o dinheiro voltou ao aluno, use "
                    + "Marcar estorno."
                    : "A cobrança deste pagamento parcial já não está em aberto. Se o dinheiro voltou ao aluno, use Marcar estorno.",
                    "PARCIAL_NAO_DESFAZIVEL");
        }
        if (original.getAsaasCobrancaId() != null) {
            throw new ConflictException("A cobrança deste pagamento parcial tem um pagamento em andamento: tente de novo quando ele "
                    + "terminar.", "PARCIAL_NAO_DESFAZIVEL");
        }
        conferirVersao(parte, versaoEsperada);
        original.devolverParte(parte.getValorCentavos());
        parte.reabrir(motivo);
        parte.cancelar(motivo);
        return resultado(t, true);
    }

    /** A original da linha de um parcial, travada. Ainda aberta, a parte se desfaz (o valor volta para ela); estornar sumiria com a dívida. */
    private Optional<CobrancaAluno> originalForaDeAberto(CobrancaAluno c) {
        Optional<CobrancaAluno> original = Optional.ofNullable(c.getParcialDeId()).flatMap(cobrancas::buscarParaAlterar);
        if (original.filter(o -> o.getSituacao() == CobrancaAluno.Situacao.ABERTA).isPresent()) {
            String saida = c.getSituacao() == CobrancaAluno.Situacao.CONTESTADA
                    ? "use Manter paga e depois Desfazer a baixa." : "use Desfazer a baixa.";
            throw new ConflictException("Este é um pagamento parcial de uma cobrança em aberto: " + saida, "PAGAMENTO_PARCIAL");
        }
        return original;
    }

    /**
     * ABERTA vira CANCELADA e vale como "pular o período" (a competência fica ocupada, a rotina segue para a próxima); na
     * parcela única encerra a contratação. Já cancelada: nada muda.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado cancelar(UUID cobrancaId, String motivo, Long versaoEsperada) {
        Travas.DaCobranca t = travas.daCobrancaDeAlunoQueSaiu(cobrancaId);
        CobrancaAluno c = t.cobranca();
        if (c.getSituacao() == CobrancaAluno.Situacao.CANCELADA) {
            return resultado(t, false);
        }
        exigirAberta(c);
        conferirVersao(c, versaoEsperada);
        c.cancelar(motivo);
        // Parcela única cancelada: não há mais o que cobrar, e a contratação vigente bloquearia uma nova.
        encerrarSeParcelaUnica(c, t.contratacao());
        Resultado res = resultado(t, true);
        pagamentos.reativarSeQuitou(t.aluno(), false);
        return res;
    }

    /**
     * O dinheiro voltou ao pagador (estorno feito pelo treinador na InfinitePay ou no banco, ou contestação perdida): PAGA ou
     * CONTESTADA vira ESTORNADA. O registro da baixa (data, forma, quem deu) fica, e a cobrança deixa de cobrir o período. Não
     * tem volta: ESTORNADA não muda mais. Só pelo treinador ({@code POST /cobrancas/{id}/estornar}); o provedor nunca estorna
     * sozinho (um estorno informado só vai para a conferência). A mesma situação de novo é idempotente.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado estornar(UUID cobrancaId, String motivo, Long versaoEsperada) {
        Travas.DaCobranca t = travas.daCobranca(cobrancaId);
        CobrancaAluno c = t.cobranca();
        if (c.getSituacao() == CobrancaAluno.Situacao.ESTORNADA) {
            return resultado(t, false);
        }
        if (c.getSituacao() != CobrancaAluno.Situacao.PAGA && c.getSituacao() != CobrancaAluno.Situacao.CONTESTADA) {
            throw new ConflictException("Só uma cobrança paga ou contestada pode ser marcada como estornada.",
                    "COBRANCA_NAO_PAGA");
        }
        Optional<CobrancaAluno> original = originalForaDeAberto(c);
        conferirVersao(c, versaoEsperada);
        c.estornar(motivo);
        original.ifPresent(o -> o.estornarParte(c.getValorCentavos()));
        return resultado(t, true);
    }

    /**
     * O pagador contestou o pagamento no banco ou no cartão: PAGA vira CONTESTADA e continua cobrindo o período até o banco
     * decidir. A InfinitePay não avisa contestação pela API, então só o treinador marca
     * ({@code POST /cobrancas/{id}/contestar}). A mesma situação de novo é idempotente.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado contestar(UUID cobrancaId, String motivo, Long versaoEsperada) {
        Travas.DaCobranca t = travas.daCobranca(cobrancaId);
        CobrancaAluno c = t.cobranca();
        if (c.getSituacao() == CobrancaAluno.Situacao.CONTESTADA) {
            return resultado(t, false);
        }
        exigirPaga(c);
        originalForaDeAberto(c);
        conferirVersao(c, versaoEsperada);
        c.contestar(motivo);
        return resultado(t, true);
    }

    /**
     * A contestação terminou a favor do treinador: CONTESTADA volta a PAGA, com a mesma baixa (data, forma, quem deu). PAGA de
     * novo é idempotente; qualquer outra situação é 409 (estornada não volta).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Resultado manterPaga(UUID cobrancaId, String motivo, Long versaoEsperada) {
        Travas.DaCobranca t = travas.daCobranca(cobrancaId);
        CobrancaAluno c = t.cobranca();
        if (c.getSituacao() == CobrancaAluno.Situacao.PAGA) {
            return resultado(t, false);
        }
        if (c.getSituacao() != CobrancaAluno.Situacao.CONTESTADA) {
            throw new ConflictException("Só uma cobrança contestada pode voltar a ficar paga.", "COBRANCA_NAO_CONTESTADA");
        }
        conferirVersao(c, versaoEsperada);
        c.manterPaga(motivo);
        return resultado(t, true);
    }

    /**
     * Só a mensalidade da parcela única (a única cobrança dela) encerra a contratação. A entrada, as parcelas e os pagamentos do
     * saldo de um contrato fechado (V098) também têm contratação, e quitar um contrato não o encerra (D6).
     */
    private static boolean ehParcelaUnica(CobrancaAluno cobranca, ContratacaoAluno contratacao) {
        return contratacao != null && cobranca.getTipo() == CobrancaAluno.Tipo.MENSALIDADE
                && !contratacao.getPeriodicidade().recorrente();
    }

    private static void encerrarSeParcelaUnica(CobrancaAluno cobranca, ContratacaoAluno contratacao) {
        if (ehParcelaUnica(cobranca, contratacao) && contratacao.isVigente()) {
            contratacao.encerrar(Instant.now());
        }
    }

    /** Grava já, para a resposta levar a versão nova e uma violação de unicidade aparecer aqui, não no commit. */
    private Resultado resultado(Travas.DaCobranca t, boolean mudou) {
        if (mudou) {
            cobrancas.flush();
        }
        return new Resultado(t.cobranca(), t.aluno().getNome(), t.contratacao(), mudou);
    }

    private static void exigirAberta(CobrancaAluno c) {
        if (c.getSituacao() != CobrancaAluno.Situacao.ABERTA) {
            throw new ConflictException("Esta cobrança não está em aberto.", "COBRANCA_NAO_ABERTA");
        }
    }

    private static void exigirPaga(CobrancaAluno c) {
        if (c.getSituacao() != CobrancaAluno.Situacao.PAGA) {
            throw new ConflictException("Só uma cobrança paga pode mudar para esta situação.", "COBRANCA_NAO_PAGA");
        }
    }

    private static void conferirVersao(CobrancaAluno c, Long esperada) {
        if (esperada != null && !esperada.equals(c.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta cobrança. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }
}
