package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pagamentos.PagamentosDtos.BaixaManualRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.MotivoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaCobrancas;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * As cobranças vistas e mexidas pelo treinador. As mudanças de situação moram em {@link BaixaDeCobranca}; aqui ficam a
 * conferência do pedido (data da baixa, forma manual), a auditoria (só do que mudou de verdade) e as listas. O valor de
 * uma cobrança nunca vem do corpo (exceto a avulsa, em {@link CobrancaAvulsaService}): corpo com campo a mais é ignorado.
 */
@Service
public class CobrancaService {

    public static final int TAMANHO_PAGINA = 50;
    private static final LocalDate PRIMEIRO_DIA = LocalDate.of(1900, 1, 1);
    private static final LocalDate ULTIMO_DIA = LocalDate.of(2999, 12, 31);
    private static final LocalDate DATA_MINIMA_DA_BAIXA = LocalDate.of(2000, 1, 1);

    private final CobrancaAlunoRepository cobrancas;
    private final AlunoRepository alunos;
    private final PlanoComercialRepository planos;
    private final BaixaDeCobranca baixa;
    private final BaixaManualDeUma baixaManual;
    private final CancelamentoDeUma cancelamento;
    private final TotaisDeCobrancas totais;
    private final Auditoria auditoria;
    private final CobrancaAutomatica automatica;

    public CobrancaService(CobrancaAlunoRepository cobrancas, AlunoRepository alunos, PlanoComercialRepository planos,
                           BaixaDeCobranca baixa, BaixaManualDeUma baixaManual, CancelamentoDeUma cancelamento,
                           TotaisDeCobrancas totais, Auditoria auditoria, CobrancaAutomatica automatica) {
        this.automatica = automatica;
        this.cobrancas = cobrancas;
        this.alunos = alunos;
        this.planos = planos;
        this.baixa = baixa;
        this.baixaManual = baixaManual;
        this.cancelamento = cancelamento;
        this.totais = totais;
        this.auditoria = auditoria;
    }

    /** Forma da baixa no filtro: registrada pelo treinador ou confirmada por um provedor (online). */
    public enum FormaDaBaixa { MANUAL, ONLINE }

    /**
     * Filtros crus da lista ({@code GET /financeiro/cobrancas}): {@code situacao} repetível (TODAS, VENCIDA, A_VENCER ou uma
     * situação gravada; ABERTA inclui as vencidas, e A_VENCER + VENCIDA = ABERTA; vazio = todas), vencimento
     * {@code de}/{@code ate}, {@code busca} no nome do aluno, {@code alunoId}, {@code planoId} (plano comercial da contratação), {@code forma} ({@link FormaDaBaixa}), período de
     * emissão ({@code criado_em} da cobrança, dias de Brasília) e período do pagamento ({@code pago_em}, só cobranças com baixa).
     */
    public record FiltroDeCobrancas(List<String> situacao, LocalDate de, LocalDate ate, String busca, String alunoId,
                                    String planoId, String forma, LocalDate emissaoDe, LocalDate emissaoAte,
                                    LocalDate pagoDe, LocalDate pagoAte) {

        public static FiltroDeCobrancas soSituacao(String situacao, LocalDate de, LocalDate ate) {
            return new FiltroDeCobrancas(situacao == null ? null : List.of(situacao), de, ate, null, null, null, null,
                    null, null, null, null);
        }
    }

    /**
     * Lista paginada com os filtros (todos opcionais, combinados com E; as situações em OU). Valor desconhecido = 400
     * {@code FILTRO_INVALIDO} sem repetir o valor; aluno ou plano de outra consultoria = 404; vencimento invertido = 400.
     * Só abertas, a vencer e/ou vencidas vêm das mais antigas; o resto, das mais recentes. {@code responsavelId} nulo =
     * todos os alunos; preenchido = só os alunos dele ("Meus").
     */
    @Transactional(readOnly = true)
    public PaginaCobrancas listar(FiltroDeCobrancas f, UUID responsavelId, int pagina) {
        var r = filtrar(f, responsavelId, PageRequest.of(Math.max(0, pagina), TAMANHO_PAGINA), true);
        return new PaginaCobrancas(respostas(r.linhas().getContent(), LocalDate.now(Fuso.BRASILIA)), r.linhas().getTotalElements(),
                Math.max(0, pagina), r.totais(), r.contagens());
    }

    /** As linhas do mesmo filtro e da mesma ordem da lista, para o CSV: até {@code limite}, com o total do filtro inteiro. */
    @Transactional(readOnly = true)
    public Page<LinhaDeCobranca> linhasDoFiltro(FiltroDeCobrancas f, UUID responsavelId, int limite) {
        return filtrar(f, responsavelId, PageRequest.of(0, limite), false).linhas();
    }

    /** {@code totais} e {@code contagens} nulos quando não pedidos (exportação). */
    private record Filtradas(Page<LinhaDeCobranca> linhas, PagamentosDtos.Totais totais, PagamentosDtos.Contagens contagens) { }

    /**
     * Quantas cobranças há em cada mês de vencimento, do mais antigo para o mais novo, só os meses com alguma: os mesmos filtros
     * (e erros) da lista, sem o período de vencimento, numa consulta só.
     */
    @Transactional(readOnly = true)
    public List<PagamentosDtos.MesComCobrancas> meses(FiltroDeCobrancas f, UUID responsavelId) {
        var c = criterios(f);
        return cobrancas.contarPorMes(c.filtraSituacoes(), c.situacoes(), c.vencidas(), c.aVencer(), CobrancaAluno.Situacao.ABERTA,
                        c.hoje(), c.inicio(), c.fim(), c.alunoId(), responsavelId, c.planoId(), c.forma(), c.busca(), c.nome(),
                        c.emissaoDe(), c.emissaoAte(), c.filtraPagamento(), c.pagoDe(), c.pagoAte())
                .stream().map(m -> new PagamentosDtos.MesComCobrancas(YearMonth.of(m.getAno(), m.getMes()).toString(),
                        m.getQuantidade())).toList();
    }

    /** Os filtros crus já conferidos e nos parâmetros da consulta ({@link CobrancaAlunoRepository#FILTRO_DA_LISTA}). */
    private record Criterios(boolean filtraSituacoes, java.util.Set<CobrancaAluno.Situacao> situacoes, boolean vencidas,
                             boolean aVencer, LocalDate hoje, LocalDate inicio, LocalDate fim, UUID alunoId, UUID planoId,
                             String forma, boolean busca, String nome, Instant emissaoDe, Instant emissaoAte,
                             boolean filtraPagamento, LocalDate pagoDe, LocalDate pagoAte) { }

    private Criterios criterios(FiltroDeCobrancas f) {
        java.util.Set<CobrancaAluno.Situacao> gravadas = java.util.EnumSet.noneOf(CobrancaAluno.Situacao.class);
        boolean todas = false;
        boolean vencidas = false;
        boolean aVencer = false;
        for (String v : FiltrosDeLista.valores(f.situacao(), "situacao")) {
            String valor = v.toUpperCase(Locale.ROOT);
            if (valor.equals("TODAS")) todas = true;
            else if (valor.equals("VENCIDA")) vencidas = true;
            else if (valor.equals("A_VENCER")) aVencer = true;
            else gravadas.add(FiltrosDeLista.umEnum(CobrancaAluno.Situacao.class, valor, "situacao"));
        }
        if (todas) {
            gravadas.clear();
            vencidas = false;
            aVencer = false;
        }
        // A vencer + vencida = toda a ABERTA; e ABERTA já inclui as duas.
        if (vencidas && aVencer) gravadas.add(CobrancaAluno.Situacao.ABERTA);
        if (gravadas.contains(CobrancaAluno.Situacao.ABERTA)) {
            vencidas = false;
            aVencer = false;
        }
        UUID alunoId = f.alunoId() == null || f.alunoId().isBlank() ? null : FiltrosDeLista.uuid(f.alunoId(), "alunoId");
        UUID planoId = f.planoId() == null || f.planoId().isBlank() ? null : FiltrosDeLista.uuid(f.planoId(), "planoId");
        FormaDaBaixa forma = FiltrosDeLista.umEnum(FormaDaBaixa.class, f.forma(), "forma");
        FiltrosDeLista.exigirPeriodo(f.de(), f.ate(), 0, "PERIODO_INVALIDO");
        FiltrosDeLista.exigirPeriodo(f.emissaoDe(), f.emissaoAte(), 0, "PERIODO_INVALIDO");
        FiltrosDeLista.exigirPeriodo(f.pagoDe(), f.pagoAte(), 0, "PERIODO_INVALIDO");
        if (alunoId != null) Travas.exigirAluno(alunos, alunoId);
        if (planoId != null && !planos.existsById(planoId)) throw new NaoEncontradoException("Plano não encontrado.");
        LocalDate inicio = f.de() == null ? PRIMEIRO_DIA : f.de();
        LocalDate fim = f.ate() == null ? ULTIMO_DIA : f.ate();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        boolean filtraSituacoes = !gravadas.isEmpty();
        // Coleção nunca vazia na consulta: sem situação gravada a flag desliga o trecho e a lista não importa.
        var situacoes = filtraSituacoes ? gravadas : java.util.Set.of(CobrancaAluno.Situacao.ABERTA);
        String textoForma = forma == null ? "" : forma.name();
        boolean busca = f.busca() != null && !f.busca().isBlank();
        String nome = Buscas.padraoSemAcento(f.busca());
        // Emissão: dias de Brasília sobre o instante de criação; as pontas ficam dentro de 1900..2999 (o Instant não estoura).
        Instant emissaoDe = naFaixa(f.emissaoDe(), PRIMEIRO_DIA).atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant emissaoAte = naFaixa(f.emissaoAte(), ULTIMO_DIA).plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        boolean filtraPagamento = f.pagoDe() != null || f.pagoAte() != null;
        LocalDate pagoDe = naFaixa(f.pagoDe(), PRIMEIRO_DIA);
        LocalDate pagoAte = naFaixa(f.pagoAte(), ULTIMO_DIA);
        return new Criterios(filtraSituacoes, situacoes, vencidas, aVencer, hoje, inicio, fim, alunoId, planoId, textoForma,
                busca, nome, emissaoDe, emissaoAte, filtraPagamento, pagoDe, pagoAte);
    }

    private Filtradas filtrar(FiltroDeCobrancas f, UUID responsavelId, PageRequest pageable, boolean comTotais) {
        var c = criterios(f);
        // Só abertas, a vencer e/ou vencidas (sem situação gravada, o conjunto é o marcador ABERTA).
        boolean crescente = (c.vencidas() || c.aVencer() || c.filtraSituacoes())
                && java.util.Set.of(CobrancaAluno.Situacao.ABERTA).containsAll(c.situacoes());
        Page<LinhaDeCobranca> page = crescente
                ? cobrancas.filtrarCrescente(c.filtraSituacoes(), c.situacoes(), c.vencidas(), c.aVencer(), CobrancaAluno.Situacao.ABERTA,
                        c.hoje(), c.inicio(), c.fim(), c.alunoId(), responsavelId, c.planoId(), c.forma(), c.busca(), c.nome(),
                        c.emissaoDe(), c.emissaoAte(), c.filtraPagamento(), c.pagoDe(), c.pagoAte(), pageable)
                : cobrancas.filtrarDecrescente(c.filtraSituacoes(), c.situacoes(), c.vencidas(), c.aVencer(), CobrancaAluno.Situacao.ABERTA,
                        c.hoje(), c.inicio(), c.fim(), c.alunoId(), responsavelId, c.planoId(), c.forma(), c.busca(), c.nome(),
                        c.emissaoDe(), c.emissaoAte(), c.filtraPagamento(), c.pagoDe(), c.pagoAte(), pageable);
        if (!comTotais) return new Filtradas(page, null, null);
        var totaisDoFiltro = totais.calcular(c.filtraSituacoes(), c.situacoes(), c.vencidas(), c.aVencer(), c.hoje(), c.inicio(),
                c.fim(), c.alunoId(), responsavelId, c.planoId(), c.forma(), c.busca(), c.nome(), c.emissaoDe(), c.emissaoAte(),
                c.filtraPagamento(), c.pagoDe(), c.pagoAte());
        var contagens = totais.contar(c.hoje(), c.inicio(), c.fim(), c.alunoId(), responsavelId, c.planoId(), c.forma(), c.busca(),
                c.nome(), c.emissaoDe(), c.emissaoAte(), c.filtraPagamento(), c.pagoDe(), c.pagoAte());
        return new Filtradas(page, totaisDoFiltro, contagens);
    }

    /** Ponta ausente vira o padrão; ponta fora de 1900..2999 é cortada nele (o filtro continua valendo, sem estourar). */
    private static LocalDate naFaixa(LocalDate dia, LocalDate padrao) {
        if (dia == null) return padrao;
        return dia.isBefore(PRIMEIRO_DIA) ? PRIMEIRO_DIA : dia.isAfter(ULTIMO_DIA) ? ULTIMO_DIA : dia;
    }

    /**
     * O CPF do aluno só entra para quem tem {@code ALUNO_SENSIVEL_LER} (a mesma regra da ficha); sem a permissão nem é lido do
     * banco. Uma consulta para a página inteira.
     */
    private List<CobrancaResponse> respostas(List<LinhaDeCobranca> linhas, LocalDate hoje) {
        Map<UUID, String> cpfs = new HashMap<>();
        if (!linhas.isEmpty() && AcessoAtual.pode("ALUNO_SENSIVEL_LER")) {
            alunos.findAllById(linhas.stream().map(l -> l.cobranca().getAlunoId()).collect(Collectors.toSet()))
                    .forEach(a -> cpfs.put(a.getId(), a.getCpf()));
        }
        // D18: a mensalidade cobrada pela Kiwify é marcada na leitura (uma consulta para a página, só com a Kiwify ativa).
        Set<UUID> automaticas = automatica.contratacoesAutomaticas(linhas.stream().map(LinhaDeCobranca::cobranca).toList());
        return linhas.stream().map(l -> Respostas.cobranca(l, hoje, cpfs.get(l.cobranca().getAlunoId()),
                CobrancaAutomatica.eh(l.cobranca(), automaticas))).toList();
    }

    /** As cobranças entre as ids dadas, como as listas as montam; o extrato as junta às linhas da página. */
    @Transactional(readOnly = true)
    public List<CobrancaResponse> porIds(java.util.Collection<UUID> ids) {
        return ids.isEmpty() ? List.of()
                : respostas(cobrancas.paraExportarPorIds(ids), LocalDate.now(Fuso.BRASILIA));
    }

    /** Todas as cobranças de um aluno (a ficha), da competência mais nova para a mais antiga. */
    @Transactional(readOnly = true)
    public List<CobrancaResponse> doAluno(UUID alunoId) {
        Travas.exigirAluno(alunos, alunoId);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return respostas(cobrancas.doAluno(alunoId), hoje);
    }

    /** Repetir sobre a cobrança já paga devolve 200 sem mudar nada (nem a auditoria); versão velha numa aberta é 409. */
    @Transactional
    public CobrancaResponse baixaManual(UUID id, BaixaManualRequest r, UUID usuarioId) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        exigirDadosDaBaixa(r.data(), r.forma(), hoje);
        baixaManual.baixar(id, r.data(), r.forma(), Buscas.opcional(r.observacao()), r.versao(), usuarioId,
                r.contaId());
        return resposta(id, hoje);
    }

    /** A conferência da data e da forma da baixa manual; vale para a individual e para o lote (422 antes de qualquer efeito). */
    static void exigirDadosDaBaixa(LocalDate data, FormaDePagamento forma, LocalDate hoje) {
        if (data.isAfter(hoje) || data.isBefore(DATA_MINIMA_DA_BAIXA)) {
            throw invalida("data", "A data do pagamento não pode ser futura.");
        }
        if (!forma.manual()) {
            throw invalida("forma", "Escolha dinheiro, Pix direto, transferência ou outro.");
        }
    }


    @Transactional
    public CobrancaResponse desfazerBaixa(UUID id, MotivoRequest r) {
        var resultado = baixa.desfazerBaixa(id, r.motivo().trim(), r.versao());
        if (resultado.mudou()) {
            auditoria.registrarEvento("COBRANCA_BAIXA_DESFEITA", "COBRANCA", id, "Desfez a baixa de uma cobrança.");
        }
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    @Transactional
    public CobrancaResponse cancelar(UUID id, MotivoRequest r) {
        cancelamento.cancelar(id, r.motivo().trim(), r.versao());
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    @Transactional
    public CobrancaResponse estornar(UUID id, MotivoRequest r) {
        var resultado = baixa.estornar(id, r.motivo().trim(), r.versao());
        if (resultado.mudou()) {
            auditoria.registrarEvento("COBRANCA_ESTORNADA", "COBRANCA", id, "Marcou uma cobrança como estornada.");
        }
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    @Transactional
    public CobrancaResponse contestar(UUID id, MotivoRequest r) {
        var resultado = baixa.contestar(id, r.motivo().trim(), r.versao());
        if (resultado.mudou()) {
            auditoria.registrarEvento("COBRANCA_CONTESTADA", "COBRANCA", id, "Marcou uma cobrança como contestada.");
        }
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    @Transactional
    public CobrancaResponse manterPaga(UUID id, MotivoRequest r) {
        var resultado = baixa.manterPaga(id, r.motivo().trim(), r.versao());
        if (resultado.mudou()) {
            auditoria.registrarEvento("COBRANCA_CONTESTACAO_ENCERRADA", "COBRANCA", id,
                    "Encerrou a contestação de uma cobrança, que continua paga.");
        }
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    /** A resposta de uma cobrança, como as listas a montam (CPF conforme a permissão, marca da Kiwify, ajuste). */
    CobrancaResponse resposta(UUID id) {
        return resposta(id, LocalDate.now(Fuso.BRASILIA));
    }

    private CobrancaResponse resposta(UUID id, LocalDate hoje) {
        return respostas(List.of(cobrancas.linha(id).orElseThrow(Travas::cobrancaNaoEncontrada)), hoje).get(0);
    }

    private static ValidacaoException invalida(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do pagamento.", "COBRANCA_INVALIDA",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
