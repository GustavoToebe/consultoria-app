package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.fotos.ArquivosDeComprovante;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PagarRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaLancamentos;
import br.com.treinos.api.pagamentos.PagamentosDtos.VersaoRequest;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Entradas e saídas avulsas da consultoria (aluguel, equipamento, um recebimento fora das cobranças...). Não têm aluno,
 * não entram na exportação do aluno, e descrição, fornecedor, observação e comprovante nunca vão a log nem a auditoria.
 * Recebimento de cobrança não vira lançamento: o painel soma as duas fontes, cada uma com o seu rótulo. Regime de caixa:
 * {@code data} é quando o dinheiro saiu ou entrou (a pagar, o vencimento). O que se repete está em {@link SeriesDeLancamento}.
 */
@Service
public class LancamentoService {

    public static final int TAMANHO_PAGINA = 50;
    private static final int MAXIMO_DE_PARCELAS = 24;
    private static final LocalDate PRIMEIRO_DIA = LocalDate.of(1900, 1, 1);
    private static final LocalDate ULTIMO_DIA = LocalDate.of(2999, 12, 31);
    /** As formas que o treinador escolhe para uma saída ou entrada. */
    private static final List<FormaDePagamento> FORMAS = List.of(FormaDePagamento.DINHEIRO, FormaDePagamento.PIX,
            FormaDePagamento.BOLETO, FormaDePagamento.CARTAO, FormaDePagamento.TRANSFERENCIA, FormaDePagamento.OUTRO);

    private final LancamentoFinanceiroRepository lancamentos;
    private final SerieDeLancamentoRepository series;
    private final SeriesDeLancamento repeticoes;
    private final CategoriaService categorias;
    private final ContasDaBaixa contas;
    private final ConsultoriaRepository consultorias;
    private final ArquivosDeComprovante comprovantes;
    private final Auditoria auditoria;

    LancamentoService(LancamentoFinanceiroRepository lancamentos, SerieDeLancamentoRepository series,
                      SeriesDeLancamento repeticoes, CategoriaService categorias, ContasDaBaixa contas,
                      ConsultoriaRepository consultorias, ArquivosDeComprovante comprovantes, Auditoria auditoria) {
        this.lancamentos = lancamentos;
        this.series = series;
        this.repeticoes = repeticoes;
        this.categorias = categorias;
        this.contas = contas;
        this.consultorias = consultorias;
        this.comprovantes = comprovantes;
        this.auditoria = auditoria;
    }

    /**
     * Lista paginada (mais recentes primeiro) com os filtros, todos opcionais e combinados com E: período pela data,
     * {@code tipo} ({@code ENTRADA} ou {@code SAIDA}), {@code categoria} repetível (sem diferença de caixa; OU entre elas)
     * e {@code busca} na descrição. Valor desconhecido = 400 {@code FILTRO_INVALIDO}; período invertido = 400.
     */
    @Transactional(readOnly = true)
    public PaginaLancamentos listar(LocalDate de, LocalDate ate, String tipo, List<String> categoria, String busca, int pagina) {
        LocalDate inicio = de == null ? PRIMEIRO_DIA : de;
        LocalDate fim = ate == null ? ULTIMO_DIA : ate;
        if (fim.isBefore(inicio)) {
            throw new BadRequestException("Período inválido.");
        }
        TipoDeLancamento filtroTipo = FiltrosDeLista.umEnum(TipoDeLancamento.class, tipo, "tipo");
        List<String> categorias = FiltrosDeLista.valores(categoria, "categoria").stream()
                .map(c -> c.toLowerCase(java.util.Locale.ROOT)).distinct().toList();
        boolean temBusca = busca != null && !busca.isBlank();
        var page = lancamentos.filtrar(inicio, fim, filtroTipo, !categorias.isEmpty(),
                categorias.isEmpty() ? List.of("") : categorias, temBusca, Buscas.padraoSemAcento(busca),
                PageRequest.of(Math.max(0, pagina), TAMANHO_PAGINA));
        var repetidos = series.findAllById(page.getContent().stream().map(LancamentoFinanceiro::getSerieId)
                        .filter(Objects::nonNull).distinct().toList()).stream()
                .collect(Collectors.toMap(SerieDeLancamento::getId, x -> x));
        LocalDate hoje = hoje();
        return new PaginaLancamentos(page.getContent().stream()
                .map(l -> Respostas.lancamento(l, l.getSerieId() == null ? null : repetidos.get(l.getSerieId()), hoje)).toList(),
                page.getTotalElements(), Math.max(0, pagina));
    }

    /** Categorias já usadas nos lançamentos da consultoria, para o filtro (até 200, em ordem alfabética). */
    @Transactional(readOnly = true)
    public List<String> categorias() {
        return lancamentos.categorias(PageRequest.of(0, 200));
    }

    /**
     * O mesmo {@code pedidoId} de novo devolve o que já foi gravado, sem gravar nem auditar; com outro conteúdo é 409. Sem
     * {@code pedidoId} (app instalado), grava sempre.
     */
    @Transactional
    public LancamentoResponse criar(LancamentoRequest r, UUID usuarioId) {
        // Trava a consultoria antes de olhar o pedido: o segundo clique espera o primeiro e o enxerga.
        consultorias.travar(TenantContext.get());
        LocalDate hoje = hoje();
        var repetido = r.pedidoId() == null ? Optional.<LancamentoFinanceiro>empty()
                : lancamentos.findFirstByPedidoId(r.pedidoId());
        if (repetido.isPresent()) {
            conferirMesmoPedido(repetido.get(), r);
            return resposta(repetido.get(), hoje);
        }
        SituacaoDeLancamento situacao = r.situacao() != null ? r.situacao()
                : r.tipo() == TipoDeLancamento.SAIDA && r.data().isAfter(hoje) ? SituacaoDeLancamento.A_PAGAR
                : SituacaoDeLancamento.PAGO;
        conferir(r, situacao, hoje, true, false);
        conferirRepeticaoNova(r);
        var conteudo = conteudo(r, null);
        LancamentoFinanceiro l = new LancamentoFinanceiro(usuarioId);
        l.preencher(conteudo);
        l.pedido(r.pedidoId());
        datar(l, situacao, r.data());
        SerieDeLancamento serie = null;
        if (r.repeticao() != null) {
            serie = new SerieDeLancamento(r.repeticao(), r.parcelas(), r.data(), usuarioId);
            serie.modelo(conteudo);
            series.saveAndFlush(serie);
            l.naSerie(serie.getId(), 1);
        }
        lancamentos.saveAndFlush(l);
        if (serie != null) {
            repeticoes.garantirProxima(serie, hoje);
        }
        auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_CRIADO", "LANCAMENTO_FINANCEIRO", l.getId(),
                "Registrou um lançamento financeiro.");
        return Respostas.lancamento(l, serie, hoje);
    }

    /**
     * Substitui o lançamento. Com {@code escopo} "esta e as próximas", muda também o modelo da série e as que estão a pagar
     * daqui em diante; o que já foi pago não muda, nem este. Sem {@code situacao} (app instalado), conta, para quem, forma e
     * observação omitidos ficam como estão.
     */
    @Transactional
    public LancamentoResponse alterar(UUID id, LancamentoRequest r) {
        LocalDate hoje = hoje();
        // Antes da série e da conta, na mesma ordem de quem cria e de quem arquiva a conta.
        consultorias.travar(TenantContext.get());
        LancamentoFinanceiro l = buscar(id);
        conferirVersao(l, r.versao());
        SerieDeLancamento serie = serieTravada(l);
        SituacaoDeLancamento antes = l.situacaoEm(hoje);
        SituacaoDeLancamento situacao = r.situacao() != null ? r.situacao() : antes;
        // A entrada antiga com data futura foi convertida em "a pagar": pode continuar assim.
        conferir(r, situacao, hoje, !r.data().equals(l.getData()),
                antes == SituacaoDeLancamento.A_PAGAR && l.getTipo() == TipoDeLancamento.ENTRADA);
        if (serie != null && r.tipo() != TipoDeLancamento.SAIDA) {
            throw invalido("tipo", "Um lançamento que se repete é sempre uma saída.");
        }
        if (r.repeticao() != null && (serie == null || serie.getRepeticao() != r.repeticao())) {
            throw invalido("repeticao", "A repetição é definida ao criar o lançamento.");
        }
        boolean asProximas = serie != null && r.escopo() == EscopoDoLancamento.ESTA_E_PROXIMAS;
        var conteudo = conteudo(r, l);
        // O que ainda falta pagar (este, o modelo e as próximas) não fica com conta arquivada.
        var porPagar = contas.arquivada(conteudo.contaId()) ? conteudo.semConta() : conteudo;
        boolean novoVencimento = false;
        if (!asProximas || antes == SituacaoDeLancamento.A_PAGAR) {
            novoVencimento = asProximas && situacao == SituacaoDeLancamento.A_PAGAR && !r.data().equals(l.getData());
            l.preencher(situacao == SituacaoDeLancamento.A_PAGAR ? porPagar : conteudo);
            datar(l, situacao, r.data());
        }
        if (asProximas) {
            serie.modelo(porPagar);
            if (novoVencimento) {
                serie.reancorar(r.data(), l.getSerieNumero());
            }
            for (LancamentoFinanceiro proxima : lancamentos.findBySerieIdAndSerieNumeroGreaterThanEqualAndSituacao(
                    serie.getId(), l.getSerieNumero() + 1, SituacaoDeLancamento.A_PAGAR)) {
                proxima.preencher(porPagar);
                if (novoVencimento) {
                    proxima.aPagar(serie.data(proxima.getSerieNumero()));
                }
            }
        }
        lancamentos.flush();
        if (serie != null) {
            repeticoes.garantirProxima(serie, hoje);
            lancamentos.flush();
        }
        auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_ALTERADO", "LANCAMENTO_FINANCEIRO", id,
                "Editou um lançamento financeiro.");
        return Respostas.lancamento(l, serie, hoje);
    }

    /**
     * Só este, ou este e as próximas: aí saem as que estão a pagar daqui em diante e a repetição acaba; o que já foi pago
     * fica. Pedir "esta e as próximas" a partir de um pago é 409: ele não sairia. O comprovante sai junto.
     */
    @Transactional
    public void excluir(UUID id, Long versao, EscopoDoLancamento escopo) {
        LancamentoFinanceiro l = buscar(id);
        conferirVersao(l, versao);
        SerieDeLancamento serie = serieTravada(l);
        List<LancamentoFinanceiro> saem = List.of(l);
        if (serie != null && escopo == EscopoDoLancamento.ESTA_E_PROXIMAS) {
            if (l.situacaoEm(hoje()) == SituacaoDeLancamento.PAGO) {
                throw new ConflictException("O que já foi pago não é excluído junto com as próximas. Para encerrar a repetição, "
                        + "exclua a partir da próxima a pagar: abra-a em Movimentações › A pagar, toque em Excluir e "
                        + "escolha “Esta e as próximas”.", "LANCAMENTO_PAGO");
            }
            saem = lancamentos.findBySerieIdAndSerieNumeroGreaterThanEqualAndSituacao(serie.getId(), l.getSerieNumero(),
                    SituacaoDeLancamento.A_PAGAR);
            serie.encerrar();
        }
        lancamentos.deleteAll(saem);
        lancamentos.flush();
        comprovantes.enfileirarRemocao(TenantContext.get(),
                saem.stream().map(LancamentoFinanceiro::getComprovanteId).filter(Objects::nonNull).toList());
        auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_EXCLUIDO", "LANCAMENTO_FINANCEIRO", id,
                "Excluiu um lançamento financeiro.");
    }

    /**
     * "Marcar como paga": confirma data, valor e conta desta ocorrência (o modelo da repetição não muda) e traz a próxima. O
     * mesmo pedido de novo devolve o que ficou gravado, sem gravar nem auditar; pago com outros dados é 409.
     */
    @Transactional
    public LancamentoResponse pagar(UUID id, PagarRequest r) {
        LocalDate hoje = hoje();
        consultorias.travar(TenantContext.get());
        LancamentoFinanceiro l = buscar(id);
        if (l.situacaoEm(hoje) == SituacaoDeLancamento.PAGO) {
            if (!r.data().equals(l.getData()) || r.valorCentavos() != l.getValorCentavos()
                    || !Objects.equals(r.contaId(), l.getContaId())) {
                throw new ConflictException("Este lançamento já foi pago. Recarregue para ver a versão atual.",
                        "LANCAMENTO_PAGO");
            }
            return resposta(l, hoje);
        }
        conferirVersao(l, r.versao());
        if (r.data().isAfter(hoje) || r.data().isBefore(hoje.minusYears(10))) {
            throw invalido("data", "A data precisa estar entre os últimos 10 anos e hoje.");
        }
        SerieDeLancamento serie = serieTravada(l);
        // Sem situação (legado) e com data futura: o vencimento é a própria data, para o "Desfazer" ter para onde voltar.
        if (l.getVencimento() == null) {
            l.aPagar(l.getData());
        }
        l.marcarPago(r.data(), r.valorCentavos(), contas.usar(r.contaId(), l.getContaId()));
        lancamentos.flush();
        if (serie != null) {
            repeticoes.garantirProxima(serie, hoje);
            lancamentos.flush();
        }
        auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_ALTERADO", "LANCAMENTO_FINANCEIRO", id,
                "Marcou um lançamento como pago.");
        return Respostas.lancamento(l, serie, hoje);
    }

    /**
     * Volta a "a pagar", no vencimento e com o valor previsto; a próxima da repetição, se já nasceu, fica. Quem já está a
     * pagar volta como está. O que nasceu pago não tem vencimento para voltar (409).
     */
    @Transactional
    public LancamentoResponse desfazerPagamento(UUID id, VersaoRequest r) {
        LocalDate hoje = hoje();
        consultorias.travar(TenantContext.get());
        LancamentoFinanceiro l = buscar(id);
        if (l.situacaoEm(hoje) == SituacaoDeLancamento.A_PAGAR) {
            return resposta(l, hoje);
        }
        conferirVersao(l, r.versao());
        if (l.getVencimento() == null) {
            throw new ConflictException("Este lançamento foi registrado já pago. Para mudar, edite ou exclua.",
                    "LANCAMENTO_SEM_VENCIMENTO");
        }
        l.desfazerPagamento();
        if (contas.arquivada(l.getContaId())) {
            l.tirarConta();
        }
        lancamentos.flush();
        auditoria.registrarEvento("LANCAMENTO_FINANCEIRO_ALTERADO", "LANCAMENTO_FINANCEIRO", id,
                "Desfez o pagamento de um lançamento.");
        return resposta(l, hoje);
    }

    /** A janela da data só vale para data escolhida agora: a próxima de uma repetição anual pode passar dela. */
    private void conferir(LancamentoRequest r, SituacaoDeLancamento situacao, LocalDate hoje, boolean dataNova,
                          boolean eraEntradaAPagar) {
        if (dataNova && (r.data().isBefore(hoje.minusYears(10)) || r.data().isAfter(hoje.plusYears(1)))) {
            throw invalido("data", "A data precisa estar entre os últimos 10 anos e o próximo ano.");
        }
        if (situacao == SituacaoDeLancamento.A_PAGAR && r.tipo() == TipoDeLancamento.ENTRADA && !eraEntradaAPagar) {
            throw invalido("situacao", "Uma entrada só pode ser registrada como já recebida.");
        }
        if (situacao == SituacaoDeLancamento.PAGO && r.data().isAfter(hoje)) {
            throw invalido("data", "O que já foi pago ou recebido não pode ter data no futuro.");
        }
        if (r.forma() != null && !FORMAS.contains(r.forma())) {
            throw invalido("forma", "Forma inválida para um lançamento.");
        }
    }

    private static void conferirRepeticaoNova(LancamentoRequest r) {
        if (r.repeticao() != null && r.tipo() != TipoDeLancamento.SAIDA) {
            throw invalido("repeticao", "Só uma saída pode se repetir.");
        }
        boolean parcelado = r.repeticao() == Repeticao.PARCELADO;
        if (parcelado ? r.parcelas() == null || r.parcelas() < 2 || r.parcelas() > MAXIMO_DE_PARCELAS : r.parcelas() != null) {
            throw invalido("parcelas", parcelado ? "Escolha de 2 a " + MAXIMO_DE_PARCELAS + " parcelas."
                    : "Parcelas só valem para o parcelado.");
        }
    }

    /** O reenvio só vale com o mesmo conteúdo do que foi gravado; não cria nem resolve categoria ou conta. */
    private void conferirMesmoPedido(LancamentoFinanceiro l, LancamentoRequest r) {
        SerieDeLancamento serie = l.getSerieId() == null ? null : series.findById(l.getSerieId()).orElse(null);
        boolean categoria = r.categoriaId() != null ? r.categoriaId().equals(l.getCategoriaId())
                : Buscas.semAcento(r.categoria()).equals(Buscas.semAcento(l.getCategoria()));
        boolean igual = r.tipo() == l.getTipo() && r.data().equals(l.getData())
                && (r.situacao() == null || r.situacao() == l.situacaoEm(hoje()))
                && r.valorCentavos() == l.getValorCentavos() && r.descricao().trim().equals(l.getDescricao()) && categoria
                && Objects.equals(r.contaId(), l.getContaId()) && r.forma() == l.getForma()
                && Objects.equals(Buscas.opcional(r.paraQuem()), l.getParaQuem())
                && Objects.equals(Buscas.opcional(r.observacao()), l.getObservacao())
                && r.repeticao() == (serie == null ? null : serie.getRepeticao())
                && Objects.equals(r.parcelas(), serie == null ? null : serie.getParcelas());
        if (!igual) {
            throw new ConflictException("Este pedido já foi usado em outro lançamento.", "PEDIDO_JA_USADO");
        }
    }

    /** Resolve categoria e conta (404 de outra consultoria); as arquivadas só passam se já eram as dele ({@code atual}). */
    private LancamentoFinanceiro.Conteudo conteudo(LancamentoRequest r, LancamentoFinanceiro atual) {
        UUID categoriaId = null;
        String nome = null;
        String digitado = Buscas.opcional(r.categoria());
        boolean mesmoNome = atual != null && atual.getCategoria() != null && atual.getTipo() == r.tipo()
                && Buscas.semAcento(atual.getCategoria()).equals(Buscas.semAcento(digitado));
        if (r.categoriaId() == null && mesmoNome && atual.getCategoriaId() != null) {
            categoriaId = atual.getCategoriaId();
            nome = atual.getCategoria();
        } else if (r.categoriaId() != null || digitado != null) {
            CategoriaFinanceira categoria = r.categoriaId() != null
                    ? categorias.paraLancamento(r.categoriaId(), r.tipo(), atual == null ? null : atual.getCategoriaId())
                    : categorias.porNome(digitado, r.tipo());
            if (r.categoriaId() == null && categoria.arquivada() && !mesmoNome) {
                throw CategoriaService.arquivada();
            }
            categoriaId = categoria.getId();
            nome = categoria.getNome();
        }
        // O app instalado não manda situação nem conhece conta, para quem, forma e observação: omitidos, ficam como estão.
        boolean manter = atual != null && r.situacao() == null;
        UUID conta = manter && r.contaId() == null ? atual.getContaId() : r.contaId();
        return new LancamentoFinanceiro.Conteudo(r.tipo(), r.descricao().trim(), r.valorCentavos(), categoriaId, nome,
                contas.usar(conta, atual == null ? null : atual.getContaId()),
                manter && r.paraQuem() == null ? atual.getParaQuem() : Buscas.opcional(r.paraQuem()),
                manter && r.forma() == null ? atual.getForma() : r.forma(),
                manter && r.observacao() == null ? atual.getObservacao() : Buscas.opcional(r.observacao()));
    }

    private static void datar(LancamentoFinanceiro l, SituacaoDeLancamento situacao, LocalDate data) {
        if (situacao == SituacaoDeLancamento.PAGO) {
            l.pago(data);
        } else {
            l.aPagar(data);
        }
    }

    private SerieDeLancamento serieTravada(LancamentoFinanceiro l) {
        return l.getSerieId() == null ? null : series.travar(l.getSerieId()).orElse(null);
    }

    private LancamentoResponse resposta(LancamentoFinanceiro l, LocalDate hoje) {
        return Respostas.lancamento(l, l.getSerieId() == null ? null : series.findById(l.getSerieId()).orElse(null), hoje);
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do lançamento.", "LANCAMENTO_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }

    private LancamentoFinanceiro buscar(UUID id) {
        return lancamentos.findById(id).orElseThrow(() -> new NaoEncontradoException("Lançamento não encontrado."));
    }

    private static void conferirVersao(LancamentoFinanceiro l, Long versao) {
        if (versao == null || !versao.equals(l.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou este lançamento. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }
}
