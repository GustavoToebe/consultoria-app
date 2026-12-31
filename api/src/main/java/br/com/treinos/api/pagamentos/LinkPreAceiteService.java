package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.pagamentos.CalculadorDeSplitAsaas.ResultadoSplit;
import br.com.treinos.api.pagamentos.CobrancaPreAceite.Situacao;
import br.com.treinos.api.pagamentos.provedor.AsaasCliente;
import br.com.treinos.api.pagamentos.provedor.CobrancaGerada;
import br.com.treinos.api.pagamentos.provedor.CredencialDoProvedor;
import br.com.treinos.api.pagamentos.provedor.PedidoDeCobranca;
import br.com.treinos.api.pagamentos.provedor.ProvedorAsaas;
import br.com.treinos.api.pagamentos.provedor.ProvedorIndisponivelException;
import br.com.treinos.api.pagamentos.provedor.ProvedoresDePagamento;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O link de pagamento do interessado, antes do aceite: o lado dos provedores (InfinitePay e Overtraining Pay). As regras da
 * inscrição, o histórico e a ordem dos passos ficam em {@code inscricoes/}, que chama {@link #preparar} (transação curta),
 * {@link #gerar} (HTTP, fora de transação) e {@link #gravar} (com a inscrição travada). O valor é sempre o do servidor; o CPF do
 * pagador só passa para o Asaas e não é guardado. CPF, chaves e a URL do link nunca vão a log nem à auditoria.
 */
@Service
public class LinkPreAceiteService {

    private static final Logger LOG = LoggerFactory.getLogger(LinkPreAceiteService.class);
    private static final String INFINITEPAY = RecebimentoOnlineService.PROVEDOR;
    private static final String ASAAS = ProvedorAsaas.CODIGO;
    private static final int MAXIMO_DO_NOME_DO_PLANO = 100;

    /** O link da inscrição para a equipe. {@code urlPagamento} só com ele aberto; aberto e vencido sai como EXPIRADA. */
    public record CobrancaOnline(UUID id, String provedor, String urlPagamento, long valorCentavos, String situacao, LocalDate pagaEm,
                                 /** Algum pagamento dos links desta inscrição está em "para conferir" no Financeiro. */
                                 boolean paraConferir) {

        @Override
        public String toString() {
            return "CobrancaOnline[" + id + "]";
        }
    }

    public record Pedido(UUID inscricaoId, String nome, String email, UUID planoComercialId, long valorCentavos, String provedor,
                         String cpfPagador) {

        @Override
        public String toString() {
            return "Pedido[...]";
        }
    }

    /** Tudo o que a chamada ao provedor precisa, lido no passo 1, e a versão da credencial para conferir no passo 3. */
    public record Preparo(UUID id, UUID consultoriaId, Pedido pedido, String provedor, String descricao, LocalDate vencimento,
                          Instant validade, CredencialDoProvedor infinitePay, String tokenAviso, int parcelasSemJuros,
                          String chaveAsaas, String walletId, String cpf, ResultadoSplit split, UUID credencialId, Long versaoDaCredencial) {

        @Override
        public String toString() {
            return "Preparo[...]";
        }
    }

    public record Gerado(String referencia, String url, String slug) {

        @Override
        public String toString() {
            return "Gerado[...]";
        }
    }

    private final CobrancaPreAceiteRepository cobrancas;
    private final PlanoComercialRepository planos;
    private final CredencialPagamentoRepository credenciais;
    private final SubcontaAsaasRepository subcontas;
    private final FormasDeRecebimentoService formas;
    private final CobrancaAutomatica automatica;
    private final CifraDePagamento cifra;
    private final PagamentosProperties pagamentos;
    private final InfinitePayProperties infinitePay;
    private final AsaasProperties asaas;
    private final ProvedoresDePagamento provedores;
    private final AsaasCliente asaasCliente;
    private final ContaLocalRepositorio contasLocais;
    private final CalculadorDeSplitAsaas calculadorDeSplit;
    private final FilaDeCancelamentoAsaas fila;
    private final AvisoDePagamentoRepositorio avisos;
    private final TransactionTemplate escrita;

    LinkPreAceiteService(CobrancaPreAceiteRepository cobrancas, PlanoComercialRepository planos,
                         CredencialPagamentoRepository credenciais, SubcontaAsaasRepository subcontas,
                         FormasDeRecebimentoService formas, CobrancaAutomatica automatica, CifraDePagamento cifra,
                         PagamentosProperties pagamentos, InfinitePayProperties infinitePay, AsaasProperties asaas,
                         ProvedoresDePagamento provedores, AsaasCliente asaasCliente, ContaLocalRepositorio contasLocais,
                         CalculadorDeSplitAsaas calculadorDeSplit, FilaDeCancelamentoAsaas fila,
                         AvisoDePagamentoRepositorio avisos, PlatformTransactionManager transacoes) {
        this.cobrancas = cobrancas;
        this.planos = planos;
        this.credenciais = credenciais;
        this.subcontas = subcontas;
        this.formas = formas;
        this.automatica = automatica;
        this.cifra = cifra;
        this.pagamentos = pagamentos;
        this.infinitePay = infinitePay;
        this.asaas = asaas;
        this.provedores = provedores;
        this.asaasCliente = asaasCliente;
        this.contasLocais = contasLocais;
        this.calculadorDeSplit = calculadorDeSplit;
        this.fila = fila;
        this.avisos = avisos;
        this.escrita = new TransactionTemplate(transacoes);
    }

    /** Os provedores ligados e configurados, o preferido primeiro (Overtraining Pay, que tem baixa assinada e cancelamento). */
    @Transactional(readOnly = true)
    public List<String> disponiveis() {
        List<String> lista = new ArrayList<>();
        if (pagamentos.habilitado() && asaas.habilitado() && subcontaAtiva().isPresent() && formas.overtrainingPayLigado()) {
            lista.add(ASAAS);
        }
        if (pagamentos.habilitado() && infinitePay.habilitado() && credenciais.existsByProvedor(INFINITEPAY)) {
            lista.add(INFINITEPAY);
        }
        return lista;
    }

    /** O link mais recente da inscrição (nulo se nunca houve). */
    @Transactional(readOnly = true)
    public CobrancaOnline daInscricao(UUID inscricaoId) {
        return cobrancas.findFirstByInscricaoIdOrderByCriadaEmDescIdDesc(inscricaoId).map(c -> {
            Situacao situacao = c.venceu() ? Situacao.EXPIRADA : c.getSituacao();
            return new CobrancaOnline(c.getId(), c.getProvedor(), situacao == Situacao.ABERTA ? c.getUrlPagamento() : null,
                    c.getValorCentavos(), situacao.name(), c.getPagaEm(),
                    avisos.temConferenciaDaInscricao(consultoriaAtual(), inscricaoId));
        }).orElse(null);
    }

    /** Passo 1: confere provedor, plano e valor e decifra a credencial só em memória. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Preparo preparar(Pedido p) {
        List<String> disponiveis = disponiveis();
        if (disponiveis.isEmpty()) {
            throw new ConflictException("Configure o recebimento online para gerar o link.", "RECEBIMENTO_ONLINE_NAO_CONFIGURADO");
        }
        String provedor = p.provedor() == null ? disponiveis.getFirst() : p.provedor();
        if (!disponiveis.contains(provedor)) {
            throw new ConflictException("Este recebimento online não está ativo na consultoria.", "RECEBIMENTO_ONLINE_NAO_CONFIGURADO");
        }
        PlanoComercial plano = p.planoComercialId() == null ? null : planos.findById(p.planoComercialId()).orElse(null);
        if (plano != null && plano.isKiwifyAssinatura() && automatica.ativa()) {
            throw new ConflictException("Este plano é cobrado pela Kiwify: não tem link de pagamento.", "COBRANCA_AUTOMATICA");
        }
        UUID consultoria = consultoriaAtual();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (ASAAS.equals(provedor)) {
            if (p.valorCentavos() < AsaasCliente.VALOR_MINIMO_CENTAVOS) {
                throw new ValidacaoException("O valor mínimo para pagamento no Overtraining Pay é R$ 5,00.",
                        "VALOR_MINIMO_OVERTRAINING_PAY", List.of(new ApiError.FieldError("valorCentavos", "Valor mínimo de R$ 5,00.")));
            }
            String cpf = CheckoutTransparenteAsaasService.cpfDoPagador(p.cpfPagador());
            SubcontaAsaas subconta = subcontaAtiva().orElseThrow();
            return new Preparo(UUID.randomUUID(), consultoria, p, provedor, descricao(plano),
                    hoje.plusDays(LinkDePagamentoService.DIAS_DE_VALIDADE), null, null, null, 0,
                    cifra.decifrar(consultoria, subconta.getApiKeyCifrada()), subconta.getWalletId(), cpf,
                    calculadorDeSplit.calcular(p.valorCentavos(), subconta.getWalletId(), contasLocais.direitos(consultoria).orElse(null)),
                    subconta.getId(), null);
        }
        CredencialPagamento credencial = credenciais.findByProvedor(INFINITEPAY).orElseThrow();
        String segredo = credencial.getSegredoCifrado() == null ? null : cifra.decifrar(consultoria, credencial.getSegredoCifrado());
        // Sem chave o link não vence nem leva opção nenhuma (como no link da cobrança do aluno).
        Instant validade = segredo == null ? null
                : LinkDePagamentoService.validadeDoLink(hoje, Instant.now().truncatedTo(ChronoUnit.MICROS));
        return new Preparo(UUID.randomUUID(), consultoria, p, provedor, descricao(plano), hoje, validade,
                new CredencialDoProvedor(consultoria, credencial.getConta(), segredo), credencial.getTokenAviso(),
                segredo == null ? 0 : credencial.getJurosDoParcelamento().parcelasSemJuros(), null, null, null, null,
                credencial.getId(), credencial.getVersao());
    }

    /** Passo 2: cria a cobrança no provedor. Nunca dentro de uma transação. */
    public Gerado gerar(Preparo p) {
        if (INFINITEPAY.equals(p.provedor())) {
            // Sem endereço de retorno: o interessado não tem login no app.
            CobrancaGerada gerada = provedores.buscar(INFINITEPAY)
                    .orElseThrow(() -> new IllegalStateException("Provedor de pagamento não registrado."))
                    .gerarCobranca(p.infinitePay(), new PedidoDeCobranca(p.id(), p.pedido().valorCentavos(), p.vencimento(),
                            p.descricao(), Set.of(FormaDePagamento.PIX, FormaDePagamento.CARTAO), 1, null,
                            infinitePay.urlPublica() + LinkDePagamentoService.CAMINHO_DO_AVISO + p.tokenAviso(), p.validade(),
                            p.parcelasSemJuros()));
            return new Gerado(p.id().toString(), gerada.link(), gerada.slug());
        }
        // shortcut: cada link cria um cliente novo no Asaas; guardar o id por inscrição se os repetidos incomodarem lá.
        String cliente = asaasCliente.criarCliente(p.chaveAsaas(), p.pedido().nome(), p.cpf(), p.pedido().email(),
                p.pedido().inscricaoId());
        AsaasCliente.CobrancaPixCriada criada = asaasCliente.criarCobrancaDoAluno(p.chaveAsaas(), new AsaasCliente.PedidoPixAsaas(
                cliente, p.pedido().valorCentavos(), p.vencimento(), p.descricao(), p.id().toString(), p.walletId(),
                p.split().splits()));
        Gerado gerado = new Gerado(criada.paymentId(), criada.invoiceUrl(), null);
        if (!CheckoutTransparenteAsaasService.urlDaFatura(criada.invoiceUrl())) {
            LOG.warn("Overtraining Pay: o Asaas devolveu uma fatura fora dos endereços conhecidos.");
            descartar(p, gerado);
            throw new ProvedorIndisponivelException();
        }
        return gerado;
    }

    /**
     * Passo 3, com a inscrição travada e já conferida por quem chama: grava o link aberto. O vencido sai como EXPIRADA; outro
     * aberto ou a credencial trocada no meio é 409, e quem chama descarta o que foi criado.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void gravar(Preparo p, Gerado g, UUID usuarioId) {
        // A credencial trava antes do link vencido, na ordem de quem a troca (credencial, depois os links): sem isso, deadlock.
        boolean mesma = ASAAS.equals(p.provedor())
                ? ativa(subcontas.daConsultoriaParaAlterar()).filter(s -> s.getId().equals(p.credencialId())).isPresent()
                : credenciais.buscarParaAlterar(INFINITEPAY).filter(c -> c.getId().equals(p.credencialId())
                        && Objects.equals(c.getVersao(), p.versaoDaCredencial())).isPresent();
        exigirSemLinkAberto(p.pedido().inscricaoId());
        if (!mesma) {
            throw new ConflictException("O recebimento online mudou enquanto o link era gerado. Tente de novo.", "CONFLITO_EDICAO");
        }
        CobrancaPreAceite link = new CobrancaPreAceite(p.id(), p.pedido().inscricaoId(), p.pedido().planoComercialId(),
                p.provedor(), g.referencia(), g.url(), g.slug(), p.pedido().valorCentavos(), p.validade(), usuarioId);
        link.reter(p.split() == null ? null : p.split().retencaoTotalCentavos());
        cobrancas.saveAndFlush(link);
        if (INFINITEPAY.equals(p.provedor())) {
            avisos.registrarContaDoLink(p.consultoriaId(), p.id(), p.infinitePay().conta());
        }
    }

    /** 409 {@code LINK_ABERTO} se a inscrição tem um link que ainda pode ser pago; o vencido é fechado como EXPIRADA. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void exigirSemLinkAberto(UUID inscricaoId) {
        cobrancas.daInscricaoParaAlterar(inscricaoId, Situacao.ABERTA).ifPresent(aberta -> {
            if (!aberta.venceu()) {
                throw new ConflictException("Já existe um link em aberto. Cancele-o antes de gerar outro.", "LINK_ABERTO");
            }
            aberta.expirar();
            cobrancas.flush();
        });
    }

    /** O link criado no provedor que não foi gravado: no Asaas é apagado (ou vai para a fila). O da InfinitePay ninguém recebeu. */
    public void descartar(Preparo p, Gerado g) {
        if (!ASAAS.equals(p.provedor())) {
            return;
        }
        boolean apagada = false;
        try {
            apagada = asaasCliente.excluirCobranca(p.chaveAsaas(), g.referencia());
        } catch (ProvedorIndisponivelException e) {
            LOG.warn("Overtraining Pay: não deu para apagar um link não usado agora; ficou na fila.");
        }
        if (!apagada) {
            escrita.executeWithoutResult(st -> fila.enfileirar(p.consultoriaId(), p.id(), g.referencia()));
        }
    }

    /** As inscrições com pagamento de link em "para conferir": a limpeza das encerradas não as apaga. */
    @Transactional(readOnly = true)
    public List<UUID> inscricoesEmConferencia() {
        return avisos.inscricoesEmConferencia(consultoriaAtual());
    }

    /** Cancela este link; 404 se não é desta inscrição, 409 se já foi pago. Já cancelado ou vencido: {@code false}, nada muda. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean cancelar(UUID inscricaoId, UUID cobrancaId) {
        CobrancaPreAceite c = cobrancas.buscarParaAlterar(cobrancaId).filter(x -> x.getInscricaoId().equals(inscricaoId))
                .orElseThrow(() -> new NaoEncontradoException("Link de pagamento não encontrado."));
        if (c.getSituacao() == Situacao.PAGA) {
            throw new ConflictException("Este link já foi pago.", "LINK_JA_PAGO");
        }
        return cancelar(c);
    }

    /** O link aberto da inscrição, se houver (encerrar, aceitar de outro jeito ou confirmar o pagamento à mão). */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean cancelarAberto(UUID inscricaoId) {
        return cobrancas.daInscricaoParaAlterar(inscricaoId, Situacao.ABERTA).map(this::cancelar).orElse(false);
    }

    /** O link aberto da inscrição, só se ele cobra outro plano ou outro valor. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean cancelarAbertoDiferente(UUID inscricaoId, UUID planoComercialId, Long valorCentavos) {
        return cobrancas.daInscricaoParaAlterar(inscricaoId, Situacao.ABERTA)
                .filter(c -> !Objects.equals(c.getPlanoComercialId(), planoComercialId)
                        || !Objects.equals(c.getValorCentavos(), valorCentavos))
                .map(this::cancelar).orElse(false);
    }

    /**
     * No Asaas a cobrança é apagada pela fila. A InfinitePay não cancela link pela API: se a pessoa pagar o antigo, o pagamento
     * vai para a conferência ({@code COBRANCA_CANCELADA}), nunca para a inscrição, mesmo com a conta trocada (a consulta usa a
     * conta que gerou o link, {@code link_infinitepay}). Com o recebimento online removido o aviso dá 404: o dinheiro só aparece na
     * InfinitePay, e por isso a tela avisa antes quantos links seguem pagáveis ({@link RecebimentoOnlineService#obter}).
     */
    private boolean cancelar(CobrancaPreAceite c) {
        if (c.getSituacao() != Situacao.ABERTA) {
            return false;
        }
        c.cancelar();
        cobrancas.flush();
        if (ASAAS.equals(c.getProvedor())) {
            fila.enfileirar(c.getConsultoriaId(), c.getId(), c.getReferenciaExterna());
        }
        return true;
    }

    private Optional<SubcontaAsaas> subcontaAtiva() {
        return ativa(subcontas.daConsultoria());
    }

    private static Optional<SubcontaAsaas> ativa(Optional<SubcontaAsaas> subconta) {
        return subconta.filter(s -> s.getSituacao() == SubcontaAsaas.Situacao.ATIVA && s.getApiKeyCifrada() != null);
    }

    /** Só o nome do plano do Financeiro: o texto livre da proposta e o nome da pessoa nunca entram na descrição. */
    private static String descricao(PlanoComercial plano) {
        String nome = plano == null ? "" : plano.getNome().strip();
        if (nome.isEmpty()) {
            return "Acompanhamento";
        }
        return "Acompanhamento: " + (nome.length() > MAXIMO_DO_NOME_DO_PLANO ? nome.substring(0, MAXIMO_DO_NOME_DO_PLANO) : nome);
    }

    private static UUID consultoriaAtual() {
        return Objects.requireNonNull(TenantContext.get());
    }
}
