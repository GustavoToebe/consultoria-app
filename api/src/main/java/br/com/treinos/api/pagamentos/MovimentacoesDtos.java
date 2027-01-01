package br.com.treinos.api.pagamentos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contas, transferências, categorias e comprovante (docs/planos/financeiro-movimentacoes.md). Nome de conta, descrição e
 * endereço do comprovante ficam fora do {@code toString}: nunca vão a log.
 */
public final class MovimentacoesDtos {

    private MovimentacoesDtos() {
    }

    public record ContaRequest(
            @NotBlank @Size(max = 60) String nome,
            @NotNull TipoDeConta tipo,
            @NotNull @Min(-PagamentosDtos.VALOR_MAXIMO) @Max(PagamentosDtos.VALOR_MAXIMO) Long saldoInicialCentavos,
            @NotNull LocalDate dataInicial,
            Long versao,
            UUID pedidoId,
            String bancoCodigo,
            DadosRequest dados,
            Boolean removerDados) {

        @Override
        public String toString() {
            return "ContaRequest[tipo=" + tipo + "]";
        }
    }

    /** Campo omitido (ou nulo) mantém o gravado; vazio apaga. Validados em {@code RegraDosDadosDaConta}. */
    public record DadosRequest(String titular, String agencia, String numero, String modalidade) {

        @Override
        public String toString() {
            return "DadosRequest[]";
        }
    }

    /** O que a listagem conta sobre os dados: nunca o titular, a agência nem o número inteiro. */
    public record DadosResumo(boolean temTitular, boolean temAgencia, String finalDaConta, String modalidade) {

        @Override
        public String toString() {
            return "DadosResumo[]";
        }
    }

    /** Os dados inteiros, para "Copiar dados": só quem altera o Financeiro. */
    public record DadosCompletos(String titular, String agencia, String numero, String modalidade) {

        @Override
        public String toString() {
            return "DadosCompletos[]";
        }
    }

    public record ContaResponse(UUID id, String nome, TipoDeConta tipo, long saldoInicialCentavos, LocalDate dataInicial,
                                boolean arquivada, long saldoCentavos, boolean temMovimentacao, Long versao,
                                String bancoCodigo, DadosResumo dados) {

        @Override
        public String toString() {
            return "ContaResponse[id=" + id + "]";
        }
    }

    public record PadraoDoRecebimento(OrigemDoRecebimento origem, UUID contaId) { }

    /** Pagamentos e lançamentos que já saíram ou entraram sem conta: ficam fora dos saldos. */
    public record SemConta(long pagamentos, long lancamentos) { }

    /** {@code saldoSomadoCentavos}: só as contas não arquivadas. */
    public record ContasResponse(List<ContaResponse> contas, long saldoSomadoCentavos, List<PadraoDoRecebimento> padroes,
                                 SemConta semConta, boolean comprovanteDisponivel) { }

    /** {@code contaId} nulo tira o padrão da forma. */
    public record PadraoRequest(@NotNull OrigemDoRecebimento origem, UUID contaId) { }

    /** Sem datas, tudo até hoje. Com {@code origem}, só os pagamentos daquela forma (nenhum lançamento). */
    public record DefinirContaRequest(LocalDate de, LocalDate ate, OrigemDoRecebimento origem) { }

    public record ContasDefinidas(int pagamentos, int lancamentos) { }

    /** O "Sem conta" item a item: as cobranças e os lançamentos escolhidos (ao menos um). */
    public record ItensSemContaRequest(@Size(max = 100) List<@NotNull UUID> cobrancaIds,
                                       @Size(max = 100) List<@NotNull UUID> lancamentoIds) { }

    /** "Marcar como paga": quando, quanto e de qual conta saiu ({@code contaId} nulo = sem conta). */
    public record PagarRequest(
            @NotNull LocalDate data,
            @NotNull @Positive @Max(PagamentosDtos.VALOR_MAXIMO) Long valorCentavos,
            UUID contaId,
            @NotNull Long versao) { }

    /**
     * Uma linha do extrato. {@code tipo} é o sinal (nulo na transferência sem conta filtrada: fica fora dos totais). Só vem o
     * registro da própria origem.
     */
    public record ItemDoExtrato(OrigemDoExtrato origem, UUID id, LocalDate data, TipoDeLancamento tipo, long valorCentavos,
                                UUID contaId, UUID destinoId, String categoria, GrupoDeCategoria grupo, String descricao,
                                String alunoNome, PagamentosDtos.CobrancaResponse cobranca,
                                PagamentosDtos.LancamentoResponse lancamento, TransferenciaResponse transferencia) {

        @Override
        public String toString() {
            return "ItemDoExtrato[" + origem + " " + id + "]";
        }
    }

    /** Os três totais são do filtro inteiro, não só da página. */
    public record PaginaDoExtrato(List<ItemDoExtrato> itens, long total, int pagina, long entrouCentavos, long saiuCentavos,
                                  long diferencaCentavos) { }

    public record GrupoAPagar(long valorCentavos, long quantidade) { }

    /** Próximos 7 dias: de amanhã até hoje + 7; {@code depois}: daí em diante. */
    public record ContasAPagar(List<PagamentosDtos.LancamentoResponse> itens, GrupoAPagar atrasadas, GrupoAPagar hoje,
                               GrupoAPagar proximos7, GrupoAPagar depois) { }

    /** {@code resultadoCentavos} = receitas − despesas (taxas incluídas). A retirada do dono vem à parte, fora dele. */
    public record TotaisDoResultado(long receitasCentavos, long despesasCentavos, long resultadoCentavos,
                                    long retiradasCentavos) { }

    /**
     * Uma categoria com movimento no mês ou no anterior; {@code categoria} nula = lançamento sem categoria.
     * {@code anteriorCentavos} nulo = o mês anterior não tem dado.
     */
    public record CategoriaDoResultado(UUID categoriaId, String categoria, GrupoDeCategoria grupo, long valorCentavos,
                                       Long anteriorCentavos) { }

    /**
     * {@code parcial}: o mês corrente, somado só até hoje; o anterior vem sempre inteiro. Totais nulos = mês sem dado (anterior
     * à consultoria e sem nada).
     */
    public record Resultado(String mes, boolean parcial, PagamentosDtos.Periodo periodo,
                            PagamentosDtos.Periodo periodoAnterior, TotaisDoResultado totais,
                            TotaisDoResultado totaisAnteriores, List<CategoriaDoResultado> categorias) { }

    public record TransferenciaRequest(
            UUID pedidoId,
            @NotNull UUID origemId,
            @NotNull UUID destinoId,
            @NotNull @Positive @Max(PagamentosDtos.VALOR_MAXIMO) Long valorCentavos,
            @NotNull LocalDate data,
            @Size(max = 120) String descricao,
            Long versao) {

        @Override
        public String toString() {
            return "TransferenciaRequest[" + pedidoId + "]";
        }
    }

    public record TransferenciaResponse(UUID id, UUID origemId, UUID destinoId, long valorCentavos, LocalDate data,
                                        String descricao, Long versao) {

        @Override
        public String toString() {
            return "TransferenciaResponse[id=" + id + "]";
        }
    }

    public record PaginaTransferencias(List<TransferenciaResponse> itens, long total, int pagina) { }

    public record CategoriaRequest(@NotBlank @Size(max = 60) String nome, @NotNull GrupoDeCategoria grupo, Long versao) { }

    /** {@code codigo}: só nas prontas. {@code usada}: o grupo não muda mais. */
    public record CategoriaResponse(UUID id, String nome, GrupoDeCategoria grupo, String codigo, boolean arquivada,
                                    boolean usada, Long versao) { }

    /** Realizado entre {@code de} e {@code ate}; zerada quando a categoria só tem movimento anterior. */
    public record UsoDaCategoria(UUID categoriaId, long quantidade, long valorCentavos) { }

    public record UsoDasCategorias(LocalDate de, LocalDate ate, List<UsoDaCategoria> categorias) { }

    /** Endereço de leitura curto, pedido no toque. */
    public record LinkDoComprovante(String url, Instant expiraEm) {

        @Override
        public String toString() {
            return "LinkDoComprovante[expiraEm=" + expiraEm + "]";
        }
    }
}
