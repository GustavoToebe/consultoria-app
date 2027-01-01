package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.fotos.ArquivosDeComprovante;
import br.com.treinos.api.pagamentos.ContaFinanceiraRepository.Movimento;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasDefinidas;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DadosCompletos;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DadosResumo;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DefinirContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ItensSemContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PadraoDoRecebimento;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PadraoRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.SemConta;
import br.com.treinos.api.pagamentos.RegraDosDadosDaConta.Informados;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * Contas e o saldo registrado: saldo inicial + entradas - saídas ± transferências, da data inicial até hoje. Entram as
 * cobranças pagas (o líquido quando informado, senão o bruto, menos a retenção; desfazer a baixa ou estornar as tira) e os lançamentos
 * realizados. Quem não tem conta fica fora. O nome e os dados da conta nunca vão a log nem a auditoria.
 */
@Service
public class ContaFinanceiraService {

    private final ContaFinanceiraRepository contas;
    private final ContaPadraoRepository padroes;
    private final ContasDaBaixa daBaixa;
    private final CobrancaAlunoRepository cobrancas;
    private final LancamentoFinanceiroRepository lancamentos;
    private final SerieDeLancamentoRepository series;
    private final ConsultoriaRepository consultorias;
    private final ArquivosDeComprovante comprovantes;
    private final Auditoria auditoria;
    private final CifraDaConta cifra;

    ContaFinanceiraService(ContaFinanceiraRepository contas, ContaPadraoRepository padroes, ContasDaBaixa daBaixa,
                 CobrancaAlunoRepository cobrancas, LancamentoFinanceiroRepository lancamentos,
                 SerieDeLancamentoRepository series, ConsultoriaRepository consultorias,
                 ArquivosDeComprovante comprovantes, Auditoria auditoria, CifraDaConta cifra) {
        this.contas = contas;
        this.padroes = padroes;
        this.daBaixa = daBaixa;
        this.cobrancas = cobrancas;
        this.lancamentos = lancamentos;
        this.series = series;
        this.consultorias = consultorias;
        this.comprovantes = comprovantes;
        this.auditoria = auditoria;
        this.cifra = cifra;
    }

    @Transactional(readOnly = true)
    public ContasResponse listar() {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Map<UUID, Long> movimento = new HashMap<>();
        somar(movimento, contas.recebidoPorConta(CobrancaAluno.Situacao.PAGA, hoje), 1);
        somar(movimento, contas.lancadoPorConta(TipoDeLancamento.ENTRADA, hoje), 1);
        somar(movimento, contas.transferidoPara(hoje), 1);
        somar(movimento, contas.transferidoDe(hoje), -1);
        Set<UUID> comMovimento = new HashSet<>(contas.comMovimentacao());
        List<ContaResponse> itens = contas.findAllByOrderByNomeAscIdAsc().stream()
                .map(k -> new ContaResponse(k.getId(), k.getNome(), k.getTipo(), k.getSaldoInicialCentavos(), k.getDataInicial(),
                        k.arquivada(), k.getSaldoInicialCentavos() + movimento.getOrDefault(k.getId(), 0L),
                        comMovimento.contains(k.getId()), k.getVersao(), k.getBancoCodigo(), resumo(k)))
                .toList();
        long somado = itens.stream().filter(k -> !k.arquivada()).mapToLong(ContaResponse::saldoCentavos).sum();
        return new ContasResponse(itens, somado,
                padroes.findAll().stream().map(p -> new PadraoDoRecebimento(p.getOrigem(), p.getContaId())).toList(),
                new SemConta(cobrancas.countByContaIdIsNullAndSituacao(CobrancaAluno.Situacao.PAGA),
                        lancamentos.realizadosSemConta(hoje)),
                comprovantes.disponivel());
    }

    /** Com {@code pedidoId}, a consultoria fica travada: o reenvio, mesmo simultâneo, devolve a conta já criada. */
    @Transactional
    public ContaResponse criar(ContaRequest r) {
        if (r.pedidoId() != null) {
            consultorias.travar(TenantContext.get());
            var repetida = contas.findByPedidoId(r.pedidoId());
            if (repetida.isPresent()) {
                if (!mesmoConteudo(repetida.get(), r)) {
                    throw new ConflictException("Este pedido já foi usado em outra conta.", "PEDIDO_JA_USADO");
                }
                return resposta(repetida.get().getId());
            }
        }
        ContaFinanceira conta = new ContaFinanceira(r.pedidoId());
        preencher(conta, r);
        contas.saveAndFlush(conta);
        auditoria.registrarEvento("CONTA_FINANCEIRA_CRIADA", "CONTA_FINANCEIRA", conta.getId(), "Criou uma conta do financeiro.");
        return resposta(conta.getId());
    }

    @Transactional
    public ContaResponse alterar(UUID id, ContaRequest r) {
        ContaFinanceira conta = paraAlterar(id);
        conferirVersao(conta, r.versao());
        preencher(conta, r);
        contas.saveAndFlush(conta);
        auditoria.registrarEvento("CONTA_FINANCEIRA_ALTERADA", "CONTA_FINANCEIRA", id, "Editou uma conta do financeiro.");
        return resposta(id);
    }

    /** "Copiar dados": a única leitura que devolve titular, agência e número, e por isso fica na auditoria. */
    @Transactional
    public DadosCompletos dados(UUID id) {
        ContaFinanceira k = contas.findById(id).orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
        DadosCompletos dados = new DadosCompletos(decifrar(k.getTitularCifrado()), decifrar(k.getAgenciaCifrada()),
                decifrar(k.getNumeroCifrado()), k.getModalidade());
        auditoria.registrarEvento("CONTA_FINANCEIRA_DADOS_COPIADOS", "CONTA_FINANCEIRA", id,
                "Copiou os dados de uma conta do financeiro.");
        return dados;
    }

    /**
     * Arquivar tira a conta dos padrões, das repetições ativas e do que está a pagar: nada novo cai nela. O histórico e o saldo
     * ficam.
     */
    @Transactional
    public ContaResponse arquivar(UUID id, boolean arquivar) {
        consultorias.travar(TenantContext.get());
        ContaFinanceira conta = paraAlterar(id);
        if (conta.arquivada() != arquivar) {
            conta.arquivar(arquivar);
            if (arquivar) {
                padroes.deleteAll(padroes.findByContaId(id));
            }
            contas.saveAndFlush(conta);
            if (arquivar) {
                // Séries antes: a ocorrência que a rotina estiver criando nasce antes do update dos lançamentos.
                series.tirarConta(TenantContext.get(), id);
                lancamentos.tirarContaDosAPagar(TenantContext.get(), id);
            }
            auditoria.registrarEvento("CONTA_FINANCEIRA_ALTERADA", "CONTA_FINANCEIRA", id,
                    arquivar ? "Arquivou uma conta do financeiro." : "Desarquivou uma conta do financeiro.");
        }
        return resposta(id);
    }

    @Transactional
    public void excluir(UUID id, Long versao) {
        ContaFinanceira conta = paraAlterar(id);
        conferirVersao(conta, versao);
        if (contas.comMovimentacao().contains(id)) {
            throw new ConflictException("Esta conta tem movimentação. Arquive em vez de excluir.", "CONTA_COM_MOVIMENTACAO");
        }
        padroes.deleteAll(padroes.findByContaId(id));
        padroes.flush();
        contas.delete(conta);
        contas.flush();
        auditoria.registrarEvento("CONTA_FINANCEIRA_EXCLUIDA", "CONTA_FINANCEIRA", id, "Excluiu uma conta do financeiro.");
    }

    /** Mudar o padrão não toca no passado: a conta já está gravada em cada pagamento. */
    @Transactional
    public void definirPadrao(PadraoRequest r) {
        consultorias.travar(TenantContext.get());
        var atual = padroes.findByOrigem(r.origem());
        if (r.contaId() == null) {
            atual.ifPresent(padroes::delete);
        } else {
            UUID conta = daBaixa.usar(r.contaId(), null);
            ContaPadraoDoRecebimento padrao = atual.orElseGet(() -> new ContaPadraoDoRecebimento(r.origem()));
            padrao.usar(conta);
            padroes.saveAndFlush(padrao);
        }
        auditoria.registrarEvento("CONTA_FINANCEIRA_ALTERADA", "CONTA_FINANCEIRA", r.contaId(),
                "Definiu onde cai uma forma de recebimento.");
    }

    /** A ação em lote do que ficou "Sem conta": só o que o filtro pede, sem adivinhar nada. */
    @Transactional
    public ContasDefinidas definirSemConta(UUID contaId, DefinirContaRequest r) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate de = r.de() == null ? LocalDate.of(1900, 1, 1) : r.de();
        LocalDate ate = r.ate() == null || r.ate().isAfter(hoje) ? hoje : r.ate();
        if (ate.isBefore(de)) {
            throw new BadRequestException("Período inválido.");
        }
        UUID conta = daBaixa.usar(contaId, null);
        OrigemDoRecebimento origem = r.origem();
        int pagamentos = cobrancas.definirContaNasSemConta(TenantContext.get(), conta, CobrancaAluno.Situacao.PAGA, de, ate,
                origem == null ? null : origem.provedor(), origem == null ? null : origem.forma());
        int semOrigem = origem == null ? lancamentos.definirContaNosSemConta(TenantContext.get(), conta, de, ate) : 0;
        auditoria.registrarEvento("CONTA_FINANCEIRA_ALTERADA", "CONTA_FINANCEIRA", contaId,
                "Definiu a conta de movimentações que estavam sem conta.");
        return new ContasDefinidas(pagamentos, semOrigem);
    }

    /**
     * O "Sem conta" item a item: só as escolhidas, e só as que seguem sem conta (repetir não muda nada). Id que não é desta
     * consultoria = 404, sem gravar nenhuma.
     */
    @Transactional
    public ContasDefinidas definirSemContaNosItens(UUID contaId, ItensSemContaRequest r) {
        Set<UUID> pagas = r.cobrancaIds() == null ? Set.of() : new HashSet<>(r.cobrancaIds());
        Set<UUID> lancados = r.lancamentoIds() == null ? Set.of() : new HashSet<>(r.lancamentoIds());
        if (pagas.isEmpty() && lancados.isEmpty()) {
            throw new BadRequestException("Escolha ao menos um item.");
        }
        UUID conta = daBaixa.usar(contaId, null);
        if ((!pagas.isEmpty() && cobrancas.countByIdIn(pagas) != pagas.size())
                || (!lancados.isEmpty() && lancamentos.countByIdIn(lancados) != lancados.size())) {
            throw new NaoEncontradoException("Item não encontrado.");
        }
        int pagamentos = pagas.isEmpty() ? 0 : cobrancas.definirContaNasEscolhidas(TenantContext.get(), conta,
                CobrancaAluno.Situacao.PAGA, pagas);
        int quantos = lancados.isEmpty() ? 0 : lancamentos.definirContaNosItens(TenantContext.get(), conta, lancados,
                LocalDate.now(Fuso.BRASILIA));
        auditoria.registrarEvento("CONTA_FINANCEIRA_ALTERADA", "CONTA_FINANCEIRA", contaId,
                "Definiu a conta de movimentações que estavam sem conta.");
        return new ContasDefinidas(pagamentos, quantos);
    }

    private ContaResponse resposta(UUID id) {
        return listar().contas().stream().filter(k -> k.id().equals(id)).findFirst().orElseThrow();
    }

    private static void somar(Map<UUID, Long> saldos, List<Movimento> linhas, int sinal) {
        linhas.forEach(l -> saldos.merge(l.getContaId(), sinal * l.getTotal(), Long::sum));
    }

    private void preencher(ContaFinanceira conta, ContaRequest r) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (r.dataInicial().isAfter(hoje) || r.dataInicial().isBefore(hoje.minusYears(10))) {
            throw new ValidacaoException("Confira os dados da conta.", "CONTA_INVALIDA",
                    List.of(new ApiError.FieldError("dataInicial", "A data precisa estar entre os últimos 10 anos e hoje.")));
        }
        conta.preencher(r.nome().strip(), r.tipo(), r.saldoInicialCentavos(), r.dataInicial());
        Informados novo = RegraDosDadosDaConta.conferir(r);
        UnaryOperator<String> cifrar = v -> cifra.cifrar(TenantContext.get(), v);
        conta.guardarDados(aplicar(novo.bancoCodigo(), conta.getBancoCodigo(), UnaryOperator.identity()),
                aplicar(novo.modalidade(), conta.getModalidade(), UnaryOperator.identity()),
                aplicar(novo.titular(), conta.getTitularCifrado(), cifrar),
                aplicar(novo.agencia(), conta.getAgenciaCifrada(), cifrar),
                aplicar(novo.numero(), conta.getNumeroCifrado(), cifrar));
    }

    private static String aplicar(String novo, String gravado, UnaryOperator<String> guardar) {
        if (novo == null) {
            return gravado;
        }
        return novo.isEmpty() ? null : guardar.apply(novo);
    }

    /** O cifrado muda a cada gravação: a comparação é sobre o texto decifrado. */
    private boolean mesmoConteudo(ContaFinanceira ja, ContaRequest r) {
        Informados novo = RegraDosDadosDaConta.conferir(r);
        UnaryOperator<String> nulo = v -> aplicar(v, null, UnaryOperator.identity());
        return ja.getNome().equals(r.nome().strip()) && ja.getTipo() == r.tipo()
                && ja.getSaldoInicialCentavos() == r.saldoInicialCentavos() && ja.getDataInicial().equals(r.dataInicial())
                && Objects.equals(ja.getBancoCodigo(), nulo.apply(novo.bancoCodigo()))
                && Objects.equals(ja.getModalidade(), nulo.apply(novo.modalidade()))
                && Objects.equals(decifrar(ja.getTitularCifrado()), nulo.apply(novo.titular()))
                && Objects.equals(decifrar(ja.getAgenciaCifrada()), nulo.apply(novo.agencia()))
                && Objects.equals(decifrar(ja.getNumeroCifrado()), nulo.apply(novo.numero()));
    }

    private String decifrar(String gravado) {
        return gravado == null ? null : cifra.decifrar(TenantContext.get(), gravado);
    }

    /** A listagem não cai por dado que não decifra (chave tirada): só fica sem o final. */
    private DadosResumo resumo(ContaFinanceira k) {
        String fim = null;
        try {
            String numero = decifrar(k.getNumeroCifrado());
            fim = numero == null ? null : RegraDosDadosDaConta.finalDaConta(numero);
        } catch (CifraIndisponivelException e) {
            // O erro aparece em "Copiar dados".
        }
        return new DadosResumo(k.getTitularCifrado() != null, k.getAgenciaCifrada() != null, fim, k.getModalidade());
    }

    private ContaFinanceira paraAlterar(UUID id) {
        return contas.travarParaAlterar(id).orElseThrow(() -> new NaoEncontradoException("Conta não encontrada."));
    }

    private static void conferirVersao(ContaFinanceira conta, Long versao) {
        if (versao == null || !versao.equals(conta.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta conta. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }
}
