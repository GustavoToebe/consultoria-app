package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasAPagar;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.GrupoAPagar;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ItemDoExtrato;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PaginaDoExtrato;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TransferenciaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/** As duas leituras das Movimentações que juntam várias coisas: o extrato e as contas a pagar. */
@Service
public class ExtratoService {

    public static final int TAMANHO_PAGINA = 50;
    /** O valor de {@code conta} que pede o que ficou fora dos saldos. */
    private static final String SEM_CONTA = "SEM";
    private static final LocalDate PRIMEIRO_DIA = LocalDate.of(1900, 1, 1);

    private final ExtratoConsulta consulta;
    private final ContaFinanceiraRepository contas;
    private final CategoriaFinanceiraRepository categorias;
    private final CobrancaService cobrancas;
    private final LancamentoFinanceiroRepository lancamentos;
    private final SerieDeLancamentoRepository series;
    private final TransferenciaRepository transferencias;

    ExtratoService(ExtratoConsulta consulta, ContaFinanceiraRepository contas, CategoriaFinanceiraRepository categorias,
                   CobrancaService cobrancas, LancamentoFinanceiroRepository lancamentos,
                   SerieDeLancamentoRepository series, TransferenciaRepository transferencias) {
        this.consulta = consulta;
        this.contas = contas;
        this.categorias = categorias;
        this.cobrancas = cobrancas;
        this.lancamentos = lancamentos;
        this.series = series;
        this.transferencias = transferencias;
    }

    /** Regime de caixa: só o que já saiu ou entrou, até hoje, do mais recente ao mais antigo. */
    @Transactional(readOnly = true)
    public PaginaDoExtrato listar(LocalDate de, LocalDate ate, String conta, UUID categoria, String tipo, String busca,
                                  int pagina) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate inicio = de == null ? PRIMEIRO_DIA : de;
        if (ate != null && ate.isBefore(inicio)) {
            throw new BadRequestException("Período inválido.");
        }
        LocalDate fim = ate == null || ate.isAfter(hoje) ? hoje : ate;
        boolean semConta = SEM_CONTA.equals(conta);
        UUID contaId = semConta ? null : conta(conta);
        if (categoria != null && !categorias.existsById(categoria)) {
            throw new NaoEncontradoException("Categoria não encontrada.");
        }
        var filtro = new ExtratoConsulta.Filtro(inicio, fim, contaId, semConta, categoria,
                FiltrosDeLista.umEnum(TipoNoExtrato.class, tipo, "tipo"), Buscas.opcional(busca));
        int numero = Math.min(Math.max(0, pagina), 1_000_000);
        UUID consultoria = TenantContext.get();
        var totais = consulta.totais(consultoria, filtro);
        var linhas = consulta.pagina(consultoria, filtro, TAMANHO_PAGINA, (long) numero * TAMANHO_PAGINA);
        return new PaginaDoExtrato(itens(linhas, hoje), totais.quantidade(), numero, totais.entrouCentavos(),
                totais.saiuCentavos(), totais.entrouCentavos() - totais.saiuCentavos());
    }

    /** As saídas que ainda faltam pagar, da mais antiga à mais distante; os totais de cada grupo são de todas elas. */
    @Transactional(readOnly = true)
    public ContasAPagar aPagar() {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        // shortcut: sem página; são contas digitadas à mão e a repetição só cria a próxima. Paginar se passar de centenas.
        List<LancamentoFinanceiro> abertas = lancamentos.saidasAPagar(hoje);
        return new ContasAPagar(respostas(abertas, hoje).values().stream()
                .sorted((a, b) -> a.data().equals(b.data()) ? a.criadoEm().compareTo(b.criadoEm()) : a.data().compareTo(b.data()))
                .toList(),
                grupo(abertas, d -> d.isBefore(hoje)), grupo(abertas, hoje::equals),
                grupo(abertas, d -> d.isAfter(hoje) && !d.isAfter(hoje.plusDays(7))),
                grupo(abertas, d -> d.isAfter(hoje.plusDays(7))));
    }

    private static GrupoAPagar grupo(List<LancamentoFinanceiro> abertas, Predicate<LocalDate> quando) {
        var doGrupo = abertas.stream().filter(l -> quando.test(l.getData())).toList();
        return new GrupoAPagar(doGrupo.stream().mapToLong(LancamentoFinanceiro::getValorCentavos).sum(), doGrupo.size());
    }

    private UUID conta(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        UUID id;
        try {
            id = UUID.fromString(valor);
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Filtro de conta inválido.");
        }
        if (!contas.existsById(id)) {
            throw new NaoEncontradoException("Conta não encontrada.");
        }
        return id;
    }

    private Map<UUID, LancamentoResponse> respostas(List<LancamentoFinanceiro> lista, LocalDate hoje) {
        Map<UUID, SerieDeLancamento> repetidos = series.findAllById(lista.stream().map(LancamentoFinanceiro::getSerieId)
                .filter(Objects::nonNull).distinct().toList()).stream()
                .collect(Collectors.toMap(SerieDeLancamento::getId, x -> x));
        return lista.stream().collect(Collectors.toMap(LancamentoFinanceiro::getId,
                l -> Respostas.lancamento(l, l.getSerieId() == null ? null : repetidos.get(l.getSerieId()), hoje)));
    }

    /** Junta a cada linha da página o registro dela, para a tela abrir sem outra leitura. */
    private List<ItemDoExtrato> itens(List<ExtratoConsulta.Linha> linhas, LocalDate hoje) {
        Map<UUID, CobrancaResponse> pagas = cobrancas.porIds(ids(linhas, OrigemDoExtrato.COBRANCA, OrigemDoExtrato.TAXA)).stream()
                .collect(Collectors.toMap(CobrancaResponse::id, x -> x));
        Map<UUID, LancamentoResponse> lancados = respostas(
                lancamentos.findAllById(ids(linhas, OrigemDoExtrato.LANCAMENTO, null)), hoje);
        Map<UUID, TransferenciaResponse> transferidos = transferencias
                .findAllById(ids(linhas, OrigemDoExtrato.TRANSFERENCIA, null)).stream()
                .collect(Collectors.toMap(TransferenciaFinanceira::getId, TransferenciaService::resposta));
        return linhas.stream().map(l -> {
            CobrancaResponse cobranca = pagas.get(l.id());
            return new ItemDoExtrato(l.origem(), l.id(), l.data(), l.tipo(), l.valorCentavos(), l.contaId(), l.destinoId(),
                    l.categoria(), l.grupo(), l.descricao(), cobranca == null ? null : cobranca.alunoNome(), cobranca,
                    lancados.get(l.id()), transferidos.get(l.id()));
        }).toList();
    }

    private static List<UUID> ids(List<ExtratoConsulta.Linha> linhas, OrigemDoExtrato uma, OrigemDoExtrato outra) {
        return linhas.stream().filter(l -> l.origem() == uma || l.origem() == outra).map(ExtratoConsulta.Linha::id)
                .distinct().toList();
    }
}
