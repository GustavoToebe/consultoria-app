package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.PorForma;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.PorPlano;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.Soma;
import br.com.treinos.api.pagamentos.CobrancaAlunoRepository.SomaMensal;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.pagamentos.PagamentosDtos.Cartoes;
import br.com.treinos.api.pagamentos.PagamentosDtos.EncerradoSemRenovar;
import br.com.treinos.api.pagamentos.PagamentosDtos.Inadimplencia;
import br.com.treinos.api.pagamentos.PagamentosDtos.AlunosEmAtraso;
import br.com.treinos.api.pagamentos.PagamentosDtos.Inadimplente;
import br.com.treinos.api.pagamentos.PagamentosDtos.InadimplentePorAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.Liquido;
import br.com.treinos.api.pagamentos.PagamentosDtos.MesDoPainel;
import br.com.treinos.api.pagamentos.PagamentosDtos.MesRecebido;
import br.com.treinos.api.pagamentos.PagamentosDtos.MovimentoDeAlunos;
import br.com.treinos.api.pagamentos.PagamentosDtos.Numeros;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaInadimplentes;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaInadimplentesPorAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.Painel;
import br.com.treinos.api.pagamentos.PagamentosDtos.Periodo;
import br.com.treinos.api.pagamentos.PagamentosDtos.ProximosRecebimentos;
import br.com.treinos.api.pagamentos.PagamentosDtos.ResultadoDoMes;
import br.com.treinos.api.pagamentos.PagamentosDtos.ValorEQuantidade;
import br.com.treinos.api.pagamentos.PagamentosDtos.VisaoGeralResponse;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Os números do financeiro: só agregados (JPQL, filtrados pela consultoria da sessão), datas em Brasília. Regra do
 * contrato: {@code 0} = a consulta rodou e não achou registro aplicável (soma sem linha, por si só, é 0 quando a consulta
 * é válida para o período); {@code null} = indisponível (período ou mês no futuro, "Meus" sem lançamento avulso, mês
 * anterior à criação da consultoria, média ou percentual sem base). Conta composta nunca soma ausência como zero: o
 * {@code resultado} é nulo se faltar recebido, entradas ou saídas. Cancelada não entra em nada; estornada e baixa desfeita
 * saem do recebido porque deixam de ser PAGA. O 0 vale para o que está registrado: atraso e previsto são os das
 * cobranças já geradas (não há agendador), e a tela diz isso.
 */
@Service
public class FinanceiroService {

    public static final int TAMANHO_PAGINA = 50;
    public static final int MAXIMO_DE_MESES = 24;
    public static final String ROTULO_RESULTADO = "entradas − saídas registradas";
    private static final LocalDate PRIMEIRO_DIA = LocalDate.of(1900, 1, 1);
    private static final LocalDate ULTIMO_DIA = LocalDate.of(2999, 12, 31);

    private static final CobrancaAluno.Situacao ABERTA = CobrancaAluno.Situacao.ABERTA;
    private static final CobrancaAluno.Situacao PAGA = CobrancaAluno.Situacao.PAGA;
    /** O que não entra no cobrado da inadimplência: cancelada e a original renegociada (vira as parcelas, que já contam). */
    private static final java.util.Set<CobrancaAluno.Situacao> FORA_DA_BASE = java.util.Set.of(
            CobrancaAluno.Situacao.CANCELADA, CobrancaAluno.Situacao.RENEGOCIADA);

    /** Itens de "Encerraram sem renovar" na resposta; o total vem à parte. */
    private static final int ENCERRARAM_MOSTRADOS = 50;

    private final CobrancaAlunoRepository cobrancas;
    private final ContratacaoAlunoRepository contratacoes;
    private final LancamentoFinanceiroRepository lancamentos;
    private final ConsultoriaRepository consultorias;
    private final AlunoRepository alunos;
    private final ContaLocalRepositorio contasLocais;
    private final CalculadorDeSplitAsaas split;

    public FinanceiroService(CobrancaAlunoRepository cobrancas, ContratacaoAlunoRepository contratacoes,
                             LancamentoFinanceiroRepository lancamentos, ConsultoriaRepository consultorias,
                             AlunoRepository alunos, ContaLocalRepositorio contasLocais, CalculadorDeSplitAsaas split) {
        this.alunos = alunos;
        this.contasLocais = contasLocais;
        this.split = split;
        this.cobrancas = cobrancas;
        this.contratacoes = contratacoes;
        this.lancamentos = lancamentos;
        this.consultorias = consultorias;
    }

    // ---- GET /financeiro/numeros ----

    /** Os últimos 6 ou 12 meses (o corrente é parcial): recebido, previsto, inadimplência por contagem e receita recorrente. */
    @Transactional(readOnly = true)
    public Numeros numeros(int meses) {
        if (meses != 6 && meses != 12) {
            throw new BadRequestException("Meses precisa ser 6 ou 12.");
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth atual = YearMonth.from(hoje);
        YearMonth primeiro = atual.minusMonths(meses - 1L);
        Map<YearMonth, Long> recebido = porMes(cobrancas.recebidoPorMes(PAGA, primeiro.atDay(1), hoje, null));
        List<MesRecebido> lista = new ArrayList<>();
        for (YearMonth mes = primeiro; !mes.isAfter(atual); mes = mes.plusMonths(1)) {
            // O intervalo termina no mês corrente e a consulta cobre até hoje: mês sem pagamento é 0.
            lista.add(new MesRecebido(mes.toString(), mes.equals(atual), recebido.getOrDefault(mes, 0L)));
        }
        long previsto = ouZero(cobrancas.abertasPorVencimento(ABERTA, hoje, ULTIMO_DIA, null).getTotal());
        return new Numeros(List.copyOf(lista), previsto, inadimplenciaPorContagem(primeiro.atDay(1), hoje.minusDays(1)),
                receitaRecorrente(null), daConsultoria().historicoParcial());
    }

    /**
     * Com a mensalidade gerada todo mês (várias abertas por aluno), tudo aqui conta COBRANÇA, não aluno: "em atraso",
     * inadimplentes, vencido, cobrado e o percentual são sobre cobranças (ou o valor delas) vencidas e não canceladas, de
     * qualquer tipo (os agregados não olham a contratação, então a avulsa entra). O mesmo aluno aparece em tantas linhas quanto
     * cobranças vencidas tiver. Esta é a porcentagem por contagem de cobranças.
     */
    private BigDecimal inadimplenciaPorContagem(LocalDate de, LocalDate ate) {
        if (ate.isBefore(de)) {
            return null;
        }
        long cobradas = cobrancas.cobradoPorVencimento(FORA_DA_BASE, de, ate, null).getQuantidade();
        if (cobradas == 0) {
            return null;
        }
        long abertas = cobrancas.abertasPorVencimento(ABERTA, de, ate, null).getQuantidade();
        return percentual(abertas, cobradas);
    }

    // ---- GET /financeiro/painel ----

    /**
     * O período vira meses inteiros: de o dia 1 do mês de {@code de}, até o fim do mês de {@code ate} (padrão: os últimos 6
     * meses, com o corrente). No máximo 24 meses. Com {@code responsavelId} só os alunos dele ("Meus"); os lançamentos
     * avulsos não têm aluno, então ficam nulos nesse filtro.
     */
    @Transactional(readOnly = true)
    public Painel painel(LocalDate de, LocalDate ate, UUID responsavelId) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth atual = YearMonth.from(hoje);
        YearMonth primeiro = de == null ? atual.minusMonths(5) : YearMonth.from(de);
        YearMonth ultimo = ate == null ? atual : YearMonth.from(ate);
        if (ultimo.isBefore(primeiro) || primeiro.until(ultimo, java.time.temporal.ChronoUnit.MONTHS) >= MAXIMO_DE_MESES) {
            throw new BadRequestException("Período inválido: de 1 a " + MAXIMO_DE_MESES + " meses.");
        }
        LocalDate inicio = primeiro.atDay(1);
        LocalDate fim = ultimo.atEndOfMonth();
        boolean meus = responsavelId != null;
        LocalDate ateHoje = fim.isBefore(hoje) ? fim : hoje;

        Soma recebido = inicio.isAfter(hoje) ? null : cobrancas.pagasPorPagamento(PAGA, inicio, ateHoje, responsavelId);
        // Período inteiro no futuro: sem consulta, sem dado (nulo). Consulta que rodou e não achou nada: 0.
        Long recebidoTotal = recebido == null ? null : ouZero(recebido.getTotal());
        LocalDate aVencerDe = inicio.isAfter(hoje) ? inicio : hoje;
        Long aReceber = aVencerDe.isAfter(fim) ? null
                : Long.valueOf(ouZero(cobrancas.abertasPorVencimento(ABERTA, aVencerDe, fim, responsavelId).getTotal()));
        LocalDate atrasoAte = fim.isBefore(hoje) ? fim : hoje.minusDays(1);
        boolean haAtraso = !atrasoAte.isBefore(inicio);
        Soma atrasadas = haAtraso ? cobrancas.abertasPorVencimento(ABERTA, inicio, atrasoAte, responsavelId) : null;
        Soma cobradas = haAtraso ? cobrancas.cobradoPorVencimento(FORA_DA_BASE, inicio, atrasoAte, responsavelId) : null;
        // Pagantes e valor médio contam só mensalidade: a cobrança de saída entra no recebido, mas não vira "mais um pagante".
        Soma mensalidades = recebido == null ? null
                : cobrancas.pagasPorPagamentoDoTipo(PAGA, CobrancaAluno.Tipo.MENSALIDADE, inicio, ateHoje, responsavelId);
        Long pagantes = mensalidades == null ? null : mensalidades.getQuantidade() == 0 ? Long.valueOf(0)
                : Long.valueOf(cobrancas.alunosQuePagaramDoTipo(PAGA, CobrancaAluno.Tipo.MENSALIDADE, inicio, ateHoje,
                        responsavelId));
        Long medio = mensalidades == null || pagantes == 0 ? null
                : BigDecimal.valueOf(ouZero(mensalidades.getTotal()))
                        .divide(BigDecimal.valueOf(pagantes), 0, RoundingMode.HALF_UP).longValueExact();

        var vencidas = vencidas(hoje, responsavelId);
        ValorEQuantidade noPeriodo = new ValorEQuantidade(atrasadas == null ? null : ouZero(atrasadas.getTotal()),
                atrasadas == null ? 0 : atrasadas.getQuantidade());
        Cartoes cartoes = new Cartoes(recebidoTotal, aReceber,
                new ValorEQuantidade(ouZero(vencidas.getTotal()), ouZero(vencidas.getCobrancas())), noPeriodo, noPeriodo,
                receitaRecorrente(responsavelId), pagantes, medio);

        Inadimplencia inadimplencia = inadimplenciaPorValor(atrasadas, cobradas);

        List<PagamentosDtos.PorForma> porForma = inicio.isAfter(hoje) ? List.of()
                : cobrancas.pagasPorForma(PAGA, inicio, ateHoje, responsavelId).stream().map(FinanceiroService::forma).toList();
        // shortcut: a avulsa não tem plano; a soma por plano não inclui avulsas; mostrar linha própria se alguém pedir.
        List<PagamentosDtos.PorPlano> porPlano = inicio.isAfter(hoje) ? List.of()
                : cobrancas.pagasPorPlano(PAGA, inicio, ateHoje, responsavelId).stream().map(FinanceiroService::plano).toList();

        DaConsultoria consultoria = daConsultoria();
        YearMonth mesDaCriacao = consultoria.mesDaCriacao();
        return new Painel(new Periodo(inicio, fim), meus, cartoes,
                serie(primeiro, ultimo, atual, hoje, responsavelId, mesDaCriacao), inadimplencia, porForma, porPlano,
                movimento(primeiro, ultimo, responsavelId), proximos(hoje, responsavelId),
                resultadoDoMes(atual, hoje, responsavelId, mesDaCriacao),
                liquido(recebidoTotal, inicio, ateHoje, responsavelId),
                consultoria.historicoParcial(), contratosTerminamNoMes(hoje, responsavelId));
    }

    /**
     * "Líquido para você": só o que as cobranças pagas trazem gravado (o {@code netValue} do Asaas), com a contagem do resto.
     * Esse valor desconta só a tarifa do Asaas; a retenção da plataforma (split) sai depois e não é gravada por cobrança, então,
     * com split ativo na consultoria, o líquido do Asaas não é "para você" e fica de fora em vez de ser estimado.
     */
    private Liquido liquido(Long recebidoTotal, LocalDate inicio, LocalDate ateHoje, UUID responsavelId) {
        if (recebidoTotal == null) {
            return new Liquido(false, "Período sem recebimentos ainda.", null, null, 0);
        }
        boolean retem = retencaoDaPlataforma();
        var linha = cobrancas.liquidoDasPagas(PAGA, inicio, ateHoje, responsavelId, retem);
        long com = ouZero(linha.getComLiquido());
        long sem = ouZero(linha.getTotal()) - com;
        String motivo = com + sem == 0 ? "Nenhum pagamento no período."
                : sem == 0 ? null
                : retem ? "A retenção da plataforma não é gravada em cada cobrança, por isso o Overtraining Pay fica de fora."
                : "Só o Overtraining Pay informa o líquido; nada é estimado.";
        return new Liquido(com > 0, motivo, recebidoTotal, com > 0 ? ouZero(linha.getLiquido()) : null, sem);
    }

    /** A mesma regra da criação da cobrança no Asaas: há retenção se o cálculo do split reteria algo de um valor qualquer. */
    private boolean retencaoDaPlataforma() {
        UUID consultoriaId = TenantContext.get();
        return consultoriaId != null && split.calcular(100_00, null, contasLocais.direitos(consultoriaId).orElse(null))
                .retencaoTotalCentavos() > 0;
    }

    /** De hoje ao fim do mês corrente; o mensal fica fora (renova todo mês), pela mesma regra das renovações próximas. */
    private int contratosTerminamNoMes(LocalDate hoje, UUID responsavelId) {
        YearMonth mes = YearMonth.from(hoje);
        return (int) contratacoes.ativasDoEscopo(ContratacaoAluno.Situacao.ATIVA, responsavelId).stream()
                .map(c -> VigenciaDoPlano.de(c, hoje))
                .filter(v -> v.renovacaoProxima() && YearMonth.from(v.termino()).equals(mes))
                .count();
    }

    /**
     * O mês (em Brasília) em que a consultoria foi criada. Antes dele não há o que contar: entradas e saídas avulsas ficam
     * nulas ("sem dado"), a mesma regra do {@code /numeros} (decisão D19 do Gustavo, 03/11). Sem a consultoria da sessão,
     * nulo, e nenhum mês é cortado; o aviso de histórico parcial fica falso.
     */
    private DaConsultoria daConsultoria() {
        UUID consultoriaId = TenantContext.get();
        if (consultoriaId == null) {
            return DaConsultoria.SEM_DADO;
        }
        return consultorias.findById(consultoriaId)
                .map(c -> new DaConsultoria(
                        c.getCriadoEm() == null ? null : YearMonth.from(c.getCriadoEm().atZone(Fuso.BRASILIA)),
                        c.isHistoricoFinanceiroParcial()))
                .orElse(DaConsultoria.SEM_DADO);
    }

    /**
     * O que o financeiro lê da consultoria da sessão numa leitura só: o mês da criação (nulo = nenhum mês é cortado) e o aviso
     * de histórico parcial (V073, só informativo: nunca muda valor nem fórmula).
     */
    private record DaConsultoria(YearMonth mesDaCriacao, boolean historicoParcial) {
        static final DaConsultoria SEM_DADO = new DaConsultoria(null, false);
    }

    /** Entrada ou saída avulsa do mês: o total; sem lançamento, 0 do mês da criação até o corrente; fora disso, nulo. */
    private static Long avulsoDoMes(Map<YearMonth, Long> totais, YearMonth mes, YearMonth atual, YearMonth mesDaCriacao) {
        Long total = totais.get(mes);
        if (total != null) {
            return total;
        }
        boolean antesDaConsultoria = mesDaCriacao != null && mes.isBefore(mesDaCriacao);
        return mes.isAfter(atual) || antesDaConsultoria ? null : 0L;
    }

    private List<MesDoPainel> serie(YearMonth primeiro, YearMonth ultimo, YearMonth atual, LocalDate hoje,
                                    UUID responsavelId, YearMonth mesDaCriacao) {
        LocalDate inicio = primeiro.atDay(1);
        LocalDate fim = ultimo.atEndOfMonth();
        boolean meus = responsavelId != null;
        Map<YearMonth, Long> recebido = inicio.isAfter(hoje) ? Map.of()
                : porMes(cobrancas.recebidoPorMes(PAGA, inicio, hoje, responsavelId));
        LocalDate previstoDe = inicio.isAfter(hoje) ? inicio : hoje;
        Map<YearMonth, Long> previsto = previstoDe.isAfter(fim) ? Map.of()
                : porMes(cobrancas.previstoPorMes(ABERTA, previstoDe, fim, responsavelId));
        Map<YearMonth, Long> entradas = new HashMap<>();
        Map<YearMonth, Long> saidas = new HashMap<>();
        if (!meus) {
            // Regime de caixa: só o que já saiu ou entrou, até hoje (nada de data futura).
            for (var linha : lancamentos.somaPorMes(inicio, fim.isBefore(hoje) ? fim : hoje)) {
                var destino = linha.getTipo() == TipoDeLancamento.ENTRADA ? entradas : saidas;
                destino.put(YearMonth.of(linha.getAno(), linha.getMes()), linha.getTotal());
            }
        }
        List<MesDoPainel> serie = new ArrayList<>();
        for (YearMonth mes = primeiro; !mes.isAfter(ultimo); mes = mes.plusMonths(1)) {
            // Recebido: 0 até o mês corrente (a consulta cobre até hoje); depois dele, sem dado. Previsto: 0 do mês corrente
            // em diante; mês encerrado fica nulo (o que venceu aparece em atraso).
            Long rec = mes.isAfter(atual) ? null : recebido.getOrDefault(mes, 0L);
            Long prev = mes.atEndOfMonth().isBefore(hoje) ? null : previsto.getOrDefault(mes, 0L);
            // Mês sem lançamento, da criação da consultoria até o corrente, é 0; antes da criação, o futuro e o "Meus" seguem
            // sem dado (nulo).
            Long ent = meus ? null : avulsoDoMes(entradas, mes, atual, mesDaCriacao);
            Long sai = meus ? null : avulsoDoMes(saidas, mes, atual, mesDaCriacao);
            serie.add(new MesDoPainel(mes.toString(), mes.equals(atual), rec, prev, ent, sai,
                    meus ? null : resultado(rec, ent, sai)));
        }
        return List.copyOf(serie);
    }

    private static Inadimplencia inadimplenciaPorValor(Soma atrasadas, Soma cobradas) {
        // As duas somas vêm juntas (haAtraso): ambas nulas = nada pode estar vencido; consulta que rodou sem registro = 0.
        Long cobrado = cobradas == null ? null : ouZero(cobradas.getTotal());
        Long vencido = atrasadas == null ? null : ouZero(atrasadas.getTotal());
        if (cobrado == null || vencido == null || cobrado == 0) {
            return new Inadimplencia(null, vencido, cobrado);
        }
        return new Inadimplencia(percentual(vencido, cobrado), vencido, cobrado);
    }

    private List<MovimentoDeAlunos> movimento(YearMonth primeiro, YearMonth ultimo, UUID responsavelId) {
        Instant de = primeiro.atDay(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        Instant ate = ultimo.plusMonths(1).atDay(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        Map<YearMonth, Long> novas = contarPorMes(contratacoes.criadasNaJanela(de, ate, responsavelId));
        Map<YearMonth, Long> encerradas = contarPorMes(contratacoes.encerradasNaJanela(de, ate, responsavelId));
        List<MovimentoDeAlunos> lista = new ArrayList<>();
        for (YearMonth mes = primeiro; !mes.isAfter(ultimo); mes = mes.plusMonths(1)) {
            lista.add(new MovimentoDeAlunos(mes.toString(), novas.getOrDefault(mes, 0L), encerradas.getOrDefault(mes, 0L)));
        }
        return List.copyOf(lista);
    }

    private ProximosRecebimentos proximos(LocalDate hoje, UUID responsavelId) {
        return new ProximosRecebimentos("VENCIMENTO", janela(hoje, hoje.plusDays(7), responsavelId),
                janela(hoje, hoje.plusDays(30), responsavelId));
    }

    private ValorEQuantidade janela(LocalDate de, LocalDate ate, UUID responsavelId) {
        Soma s = cobrancas.abertasPorVencimento(ABERTA, de, ate, responsavelId);
        return new ValorEQuantidade(ouZero(s.getTotal()), s.getQuantidade());
    }

    private ResultadoDoMes resultadoDoMes(YearMonth mes, LocalDate hoje, UUID responsavelId, YearMonth mesDaCriacao) {
        // O mês é o corrente e a consulta vai até hoje: sem pagamento é 0.
        long recebido = ouZero(cobrancas.pagasPorPagamento(PAGA, mes.atDay(1), hoje, responsavelId).getTotal());
        if (responsavelId != null) {
            return new ResultadoDoMes(ROTULO_RESULTADO, mes.toString(), recebido, null, null, null);
        }
        // Mês sem lançamento é R$ 0,00 (decisão de 03/11): só o que o filtro "Meus" não cobre, e o mês anterior à criação
        // da consultoria (D19), ficam nulos.
        Map<YearMonth, Long> totaisDeEntrada = new HashMap<>();
        Map<YearMonth, Long> totaisDeSaida = new HashMap<>();
        for (var linha : lancamentos.somaPorMes(mes.atDay(1), hoje)) {
            (linha.getTipo() == TipoDeLancamento.ENTRADA ? totaisDeEntrada : totaisDeSaida).put(mes, linha.getTotal());
        }
        Long entradas = avulsoDoMes(totaisDeEntrada, mes, mes, mesDaCriacao);
        Long saidas = avulsoDoMes(totaisDeSaida, mes, mes, mesDaCriacao);
        return new ResultadoDoMes(ROTULO_RESULTADO, mes.toString(), recebido, entradas, saidas,
                resultado(recebido, entradas, saidas));
    }

    // ---- GET /financeiro/visao-geral ----

    @Transactional(readOnly = true)
    public VisaoGeralResponse visaoGeral(UUID responsavelId) {
        List<ContratacaoAluno> ativas = contratacoes.ativasDoEscopo(ContratacaoAluno.Situacao.ATIVA, responsavelId);
        int renovacoesCount = 0;
        long renovacoesCentavos = 0;
        long projecaoAnual = 0;

        List<ContratacaoAluno> encerradas = new ArrayList<>();
        Map<UUID, LocalDate> termino = new HashMap<>();

        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (ContratacaoAluno c : ativas) {
            VigenciaDoPlano vigencia = VigenciaDoPlano.de(c, hoje);
            if (vigencia.renovacaoProxima()) {
                renovacoesCount++;
                renovacoesCentavos += c.getValorCentavos();
            } else if (vigencia.encerrouSemRenovar()) {
                encerradas.add(c);
                termino.put(c.getId(), vigencia.termino());
            }
            // Contrato fechado (V098): o valor é o total, não uma receita que se repete.
            int multiplicador = c.fechado() ? 0 : switch (c.getPeriodicidade()) {
                case MENSAL -> 12;
                case TRIMESTRAL -> 4;
                case SEMESTRAL -> 2;
                case ANUAL -> 1;
                case PARCELA_UNICA -> 0;
            };
            projecaoAnual += c.getValorCentavos() * multiplicador;
        }

        encerradas.sort(java.util.Comparator.comparing((ContratacaoAluno c) -> termino.get(c.getId())).reversed()
                .thenComparing(ContratacaoAluno::getId));
        List<ContratacaoAluno> mostradas = encerradas.stream().limit(ENCERRARAM_MOSTRADOS).toList();
        Map<UUID, String> nomes = new HashMap<>();
        for (Aluno a : alunos.findAllById(mostradas.stream().map(ContratacaoAluno::getAlunoId).collect(java.util.stream.Collectors.toSet()))) {
            nomes.put(a.getId(), a.getNome());
        }
        List<EncerradoSemRenovar> itens = mostradas.stream().map(c -> new EncerradoSemRenovar(c.getId(), c.getAlunoId(),
                nomes.get(c.getAlunoId()), termino.get(c.getId()), c.getValorCentavos())).toList();
        return new VisaoGeralResponse(renovacoesCount, renovacoesCentavos, projecaoAnual, encerradas.size(), itens);
    }

    // ---- GET /financeiro/inadimplentes (formato antigo) ----

    /**
     * Só para o app já instalado; sair quando não houver mais APK antigo. Cobranças abertas e vencidas, das mais antigas, uma linha
     * por COBRANÇA (um aluno com três vencidas aparece três vezes, com o mesmo {@code alunoId}); {@code total} conta cobranças, não
     * alunos, e {@code valorTotalCentavos} é a soma de todas, não só da página. A consulta (a {@code LINHA} de
     * {@code CobrancaAlunoRepository}) usa LEFT JOIN na contratação e no plano, então a avulsa (sem contratação) e a de saída
     * entram, e {@code total} e {@code valorTotalCentavos} batem com as páginas.
     */
    @Transactional(readOnly = true)
    public PaginaInadimplentes inadimplentes(UUID responsavelId, int pagina) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        var page = cobrancas.listarCrescente(false, ABERTA, true, hoje, PRIMEIRO_DIA, ULTIMO_DIA, null, responsavelId,
                PageRequest.of(Math.max(0, pagina), TAMANHO_PAGINA));
        List<Inadimplente> itens = page.getContent().stream().map(l -> new Inadimplente(l.cobranca().getId(),
                l.cobranca().getAlunoId(), l.alunoNome(), l.cobranca().getValorCentavos(), l.cobranca().getVencimento(),
                Respostas.diasDeAtraso(l.cobranca(), hoje))).toList();
        long total = ouZero(cobrancas.abertasPorVencimento(ABERTA, PRIMEIRO_DIA, hoje.minusDays(1), responsavelId).getTotal());
        return new PaginaInadimplentes(itens, page.getTotalElements(), total, Math.max(0, pagina));
    }

    // ---- GET /financeiro/alunos-em-atraso (só para o app já instalado) ----

    // shortcut: teto de 2000 alunos (sem paginação), a lista de alunos do app antigo pede tudo de uma vez; a rota sai com o APK antigo.
    static final int TETO_DE_ALUNOS_EM_ATRASO = 2000;

    /**
     * Só para o app já instalado; sair quando não houver mais APK antigo. Os alunos com ao menos uma cobrança ABERTA vencida
     * (Brasília), em ordem de id; o mesmo "meus" dos inadimplentes. Pede um a mais que o teto para saber se cortou
     * ({@code truncado}); nunca traz nome nem valor.
     */
    @Transactional(readOnly = true)
    public AlunosEmAtraso alunosEmAtraso(UUID responsavelId) {
        List<UUID> ids = cobrancas.alunosEmAtraso(ABERTA, LocalDate.now(Fuso.BRASILIA), responsavelId,
                PageRequest.of(0, TETO_DE_ALUNOS_EM_ATRASO + 1));
        boolean truncado = ids.size() > TETO_DE_ALUNOS_EM_ATRASO;
        return new AlunosEmAtraso(truncado ? ids.subList(0, TETO_DE_ALUNOS_EM_ATRASO) : ids, truncado);
    }

    // ---- GET /financeiro/inadimplentes/por-aluno ----

    /**
     * Os alunos com cobrança vencida, uma linha por ALUNO ({@code DIAS}: maior atraso primeiro, desempate por valor e nome;
     * {@code VALOR}: maior total primeiro, desempate por atraso). {@code total} conta alunos; {@code cobrancas} e
     * {@code valorTotalCentavos} são de todas as vencidas, pela mesma conta do {@code cartoes.vencidas} do painel. Qualquer
     * tipo entra (avulsa e saída também), de aluno ativo ou não, como antes.
     */
    @Transactional(readOnly = true)
    public PaginaInadimplentesPorAluno inadimplentesPorAluno(UUID responsavelId, int pagina, String ordem) {
        boolean porValor = switch (ordem) {
            case "DIAS" -> false;
            case "VALOR" -> true;
            default -> throw new BadRequestException("Ordem desconhecida: use DIAS ou VALOR.", "FILTRO_INVALIDO");
        };
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        int numero = Math.max(0, pagina);
        var resumo = vencidas(hoje, responsavelId);
        var paginaDeAlunos = PageRequest.of(numero, TAMANHO_PAGINA);
        List<CobrancaAlunoRepository.VencidasDoAluno> linhas = porValor
                ? cobrancas.vencidasPorAlunoPorValor(ABERTA, hoje, responsavelId, paginaDeAlunos)
                : cobrancas.vencidasPorAlunoPorDias(ABERTA, hoje, responsavelId, paginaDeAlunos);
        if (linhas.isEmpty()) {
            return new PaginaInadimplentesPorAluno(List.of(), ouZero(resumo.getAlunos()), ouZero(resumo.getCobrancas()),
                    ouZero(resumo.getTotal()), numero);
        }
        // A primeira de cada aluno na ordem (vencimento, id) do banco é a mais antiga.
        Map<UUID, UUID> maisAntiga = new HashMap<>();
        cobrancas.vencidasDosAlunos(ABERTA, hoje, linhas.stream().map(CobrancaAlunoRepository.VencidasDoAluno::getAlunoId).toList())
                .forEach(c -> maisAntiga.putIfAbsent(c.getAlunoId(), c.getId()));
        Map<UUID, Instant> lembrete = new HashMap<>();
        cobrancas.ultimosLembretes(maisAntiga.values(), LembreteDeCobranca.Situacao.ENVIADO)
                .forEach(l -> lembrete.put(l.getCobrancaId(), l.getEnviadoEm()));
        List<InadimplentePorAluno> itens = linhas.stream().map(l -> {
            UUID cobranca = maisAntiga.get(l.getAlunoId());
            return new InadimplentePorAluno(l.getAlunoId(), l.getAlunoNome(), ouZero(l.getTotal()), ouZero(l.getCobrancas()),
                    java.time.temporal.ChronoUnit.DAYS.between(l.getMaisAntiga(), hoje), cobranca, lembrete.get(cobranca));
        }).toList();
        return new PaginaInadimplentesPorAluno(itens, ouZero(resumo.getAlunos()), ouZero(resumo.getCobrancas()),
                ouZero(resumo.getTotal()), numero);
    }

    /** O número único das vencidas (ABERTA com vencimento antes de hoje, sem período): o painel e os inadimplentes por aluno. */
    private CobrancaAlunoRepository.ResumoDasVencidas vencidas(LocalDate hoje, UUID responsavelId) {
        return cobrancas.resumoDasVencidas(ABERTA, hoje, responsavelId);
    }

    // ---- Contas comuns ----

    /** Contratações ativas e recorrentes: valor ÷ meses da periodicidade, arredondado ao centavo em cada contratação. */
    private long receitaRecorrente(UUID responsavelId) {
        var grupos = contratacoes.recorrentes(ContratacaoAluno.Situacao.ATIVA, PeriodoDoPlano.PARCELA_UNICA,
                ModoDeCobranca.RECORRENTE, responsavelId);
        long soma = 0; // sem contratação recorrente ativa a consulta é válida e a soma é 0
        for (var g : grupos) {
            long mensal = BigDecimal.valueOf(g.getValor())
                    .divide(BigDecimal.valueOf(g.getPeriodicidade().meses()), 0, RoundingMode.HALF_UP).longValueExact();
            soma += mensal * g.getQuantidade();
        }
        return soma;
    }

    /** Resultado = recebido + entradas − saídas; falta qualquer um dos três, sem dado: ausência nunca soma como zero. */
    private static Long resultado(Long recebido, Long entradas, Long saidas) {
        if (recebido == null || entradas == null || saidas == null) {
            return null;
        }
        return recebido + entradas - saidas;
    }

    /** Soma de consulta válida que não achou linha: o {@code SUM} vem nulo e o contrato diz 0. */
    private static long ouZero(Long soma) {
        return soma == null ? 0 : soma;
    }

    /** De 0 a 100 com uma casa. */
    private static BigDecimal percentual(long parte, long total) {
        return BigDecimal.valueOf(parte).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP);
    }

    private static Map<YearMonth, Long> porMes(List<SomaMensal> linhas) {
        Map<YearMonth, Long> mapa = new HashMap<>();
        linhas.forEach(l -> mapa.put(YearMonth.of(l.getAno(), l.getMes()), l.getTotal()));
        return mapa;
    }

    private static Map<YearMonth, Long> contarPorMes(List<Instant> instantes) {
        Map<YearMonth, Long> mapa = new HashMap<>();
        for (Instant i : instantes) {
            mapa.merge(YearMonth.from(i.atZone(Fuso.BRASILIA)), 1L, Long::sum);
        }
        return mapa;
    }

    private static PagamentosDtos.PorForma forma(PorForma l) {
        return new PagamentosDtos.PorForma(l.getForma(), l.getQuantidade(), l.getTotal());
    }

    private static PagamentosDtos.PorPlano plano(PorPlano l) {
        return new PagamentosDtos.PorPlano(l.getPlanoId(), l.getNome(), l.getQuantidade(), l.getTotal());
    }
}
