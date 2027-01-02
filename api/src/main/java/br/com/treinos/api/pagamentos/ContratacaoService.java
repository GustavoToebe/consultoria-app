package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.pagamentos.PagamentosDtos.AlterarContratacaoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.RenovarRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.RenovacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.GrupoDeAbertas;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaGerada;
import br.com.treinos.api.pagamentos.PagamentosDtos.CicloDaContratacao;
import br.com.treinos.api.pagamentos.PagamentosDtos.AdiantarRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.AdiantamentoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.AcaoNaCobranca;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratarRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.EfeitoDaTroca;
import br.com.treinos.api.pagamentos.PagamentosDtos.MotivoDeManter;
import br.com.treinos.api.pagamentos.PagamentosDtos.MudancaNaCobranca;
import br.com.treinos.api.pagamentos.PagamentosDtos.TermosDaContratacao;
import br.com.treinos.api.pagamentos.PagamentosDtos.TrocaDePlanoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.TrocarPlanoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.PreviaDeGeracao;
import br.com.treinos.api.pagamentos.PagamentosDtos.PreviaDeGeracaoRequest;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Contratar, alterar, pausar e retomar (encerrar é do {@link EncerramentoDaContratacao}). Toda operação que muda a contratação trava aluno e contratação nessa
 * ordem ({@link Travas}); o valor de cada cobrança vem sempre da contratação, nunca do cliente. Pausar e retomar
 * são idempotentes (repetir devolve o estado atual, sem auditoria nova). Pausar mantém as cobranças abertas e para de gerar; a
 * geração mensal é da {@link RotinaDeGeracaoDeCobrancas}.
 */
@Service
public class ContratacaoService {

    private final AlunoRepository alunos;
    private final PlanoComercialRepository planos;
    private final ContratacaoAlunoRepository contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final Travas travas;
    private final GeradorDeCobrancas gerador;
    private final ContratoFechadoService fechados;
    private final Auditoria auditoria;
    private final ContasDaBaixa contas;
    private final CobrancaAutomatica automatica;
    private final ContaLocalRepositorio contaLocal;

    ContratacaoService(AlunoRepository alunos, PlanoComercialRepository planos, ContratacaoAlunoRepository contratacoes,
                       CobrancaAlunoRepository cobrancas, Travas travas, GeradorDeCobrancas gerador,
                       ContratoFechadoService fechados, Auditoria auditoria, ContasDaBaixa contas,
                       CobrancaAutomatica automatica, ContaLocalRepositorio contaLocal) {
        this.contaLocal = contaLocal;
        this.automatica = automatica;
        this.contas = contas;
        this.alunos = alunos;
        this.planos = planos;
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.travas = travas;
        this.gerador = gerador;
        this.fechados = fechados;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<ContratacaoResponse> doAluno(UUID alunoId) {
        Travas.exigirAluno(alunos, alunoId);
        return contratacoes.findByAlunoIdOrderByCriadoEmDescIdDesc(alunoId).stream()
                .map(c -> resposta(c, nomeDoPlano(c))).toList();
    }

    @Transactional
    @Auditar(acao = "CONTRATACAO_CRIADA", entidade = "CONTRATACAO", resumo = "Contratou um plano comercial para um aluno.")
    public ContratacaoResponse contratar(UUID alunoId, ContratarRequest r, UUID usuarioId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(Travas::alunoNaoEncontrado);
        AlunoService.exigirNaoAnonimizado(aluno);
        if (!aluno.isAtivo()) {
            throw new ConflictException("Aluno inativo não pode contratar um plano.", "ALUNO_INATIVO");
        }
        PlanoComercial plano = planos.findById(r.planoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        if (plano.isArquivado()) {
            throw new ConflictException("Plano arquivado não pode ser contratado.", "PLANO_COMERCIAL_ARQUIVADO");
        }
        if (contratacoes.findFirstByAlunoIdAndSituacaoNot(alunoId, ContratacaoAluno.Situacao.ENCERRADA).isPresent()) {
            throw vigente();
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        exigirInicioValido(r.inicio(), hoje);
        ModoDeCobranca modo = r.modo();
        ContratoFechadoService.Conferido contrato = null;
        if (modo.fechado()) {
            contrato = fechados.conferir(r, plano, hoje);
        } else {
            fechados.exigirSemCamposDoContrato(r);
            if (r.diaVencimento() == null) {
                throw invalido("diaVencimento", "Informe o dia do vencimento.");
            }
        }
        // Contrato fechado: o valor da contratação é o total, sem o motivo de "valor diferente do plano" e sem mínimo.
        long valor = contrato != null ? contrato.totalCentavos()
                : r.valorCentavos() == null ? plano.getValorCentavos() : r.valorCentavos();
        String motivo = contrato != null ? null : motivoDoValor(valor, plano.getValorCentavos(), r.motivoValor());
        int dia = r.diaVencimento() != null ? r.diaVencimento() : r.inicio().getDayOfMonth();
        ContratacaoAluno contratacao = new ContratacaoAluno(alunoId, plano, valor, motivo, r.inicio(), dia);
        if (contrato != null) {
            contratacao.comoContrato(modo, contrato.totalCentavos());
        } else if (plano.getTempoMinimoMeses() != null && plano.getPeriodicidade() == PeriodoDoPlano.MENSAL) {
            contratacao.definirMinimo(r.inicio().plusMonths(plano.getTempoMinimoMeses()));
        }
        try {
            contratacoes.saveAndFlush(contratacao);
        } catch (DataIntegrityViolationException e) {
            if (violou(e, "ux_contratacao_vigente")) {
                throw vigente();
            }
            throw e;
        }
        if (contrato != null) {
            fechados.gerarCobrancas(contratacao, contrato, usuarioId, hoje);
            cobrancas.flush();
            return resposta(contratacao, plano.getNome());
        }
        CobrancaAluno primeira = gerador.primeira(contratacao, CalendarioDeCobranca.primeiraCompetencia(
                r.inicio(), plano.getPeriodicidade(), hoje, r.comMesesAnteriores()));
        if (Boolean.TRUE.equals(r.primeiroPeriodoPago())) {
            primeira.pagar(CobrancaAluno.MANUAL, FormaDePagamento.OUTRO, LocalDate.now(Fuso.BRASILIA), null,
                    "Período inicial já pago", null);
            primeira.entrouNaConta(contas.resolver(null, CobrancaAluno.MANUAL, FormaDePagamento.OUTRO));
            cobrancas.save(primeira);
        }
        // Segue até o primeiro vencimento de hoje em diante (a rotina diária faria o mesmo no dia seguinte).
        gerador.garantirAteHoje(contratacao, hoje);
        cobrancas.flush();
        return resposta(contratacao, plano.getNome());
    }

    /**
     * D10: o que contratar com este corpo geraria em aberto agora, sem gravar nada (o app não calcula). Usa as mesmas datas da
     * geração ({@link CalendarioDeCobranca#competenciasAoContratar}); com {@code primeiroPeriodoPago} a primeira nasce paga e
     * não entra. Valor, mínimo e vigência não são conferidos aqui: quem recusa é o contratar.
     */
    @Transactional(readOnly = true)
    public PreviaDeGeracao previaDeGeracao(PreviaDeGeracaoRequest p) {
        Travas.exigirAluno(alunos, p.alunoId());
        PlanoComercial plano = planos.findById(p.planoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        exigirInicioValido(p.inicio(), hoje);
        long valor = p.valorCentavos() == null ? plano.getValorCentavos() : p.valorCentavos();
        List<LocalDate> competencias = CalendarioDeCobranca.competenciasAoContratar(p.inicio(), plano.getPeriodicidade(),
                p.diaVencimento(), hoje, Boolean.TRUE.equals(p.gerarMesesAnteriores()));
        List<LocalDate> abertas = Boolean.TRUE.equals(p.primeiroPeriodoPago())
                ? competencias.subList(1, competencias.size()) : competencias;
        if (abertas.isEmpty()) {
            return new PreviaDeGeracao(0, 0, null, null);
        }
        return new PreviaDeGeracao(abertas.size(), Math.multiplyExact(valor, (long) abertas.size()),
                YearMonth.from(abertas.get(0)).toString(), YearMonth.from(abertas.get(abertas.size() - 1)).toString());
    }

    private static void exigirInicioValido(LocalDate inicio, LocalDate hoje) {
        if (inicio.isBefore(hoje.minusYears(10)) || inicio.isAfter(hoje.plusYears(1))) {
            throw invalido("inicio", "O início precisa estar entre os últimos 10 anos e o próximo ano.");
        }
    }

    /**
     * Valor e dia de vencimento novos. Refaz no lugar só as cobranças abertas que ainda não venceram (as vencidas e as
     * pagas não mudam, inclusive a vencida com a data empurrada: conta o vencimento original; a cobrança de saída nunca é
     * reajustada); o vencimento refeito nunca fica antes de hoje, então a edição não gera cobrança vencida. {@code minimoAte} substitui o que havia (nulo apaga): o formulário reenvia o atual.
     */
    @Transactional
    @Auditar(acao = "CONTRATACAO_ALTERADA", entidade = "CONTRATACAO", resumo = "Alterou a contratação de um aluno.")
    public ContratacaoResponse alterar(UUID id, AlterarContratacaoRequest r) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        exigirNaoEncerrada(c);
        if (c.fechado()) {
            // O PUT mudaria o valor da contratação sem mudar o total do contrato (V098) e quebraria a conta dele.
            throw new ConflictException("Contrato fechado não se altera por aqui: encerre o contrato.",
                    "CONTRATO_FECHADO_NAO_ALTERA");
        }
        conferirVersao(c, r.versao());
        PlanoComercial plano = planos.findById(c.getPlanoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        String motivo = motivoDoValor(r.valorCentavos(), plano.getValorCentavos(), r.motivoValor());
        long valorAnterior = c.getValorCentavos();
        c.alterar(r.valorCentavos(), motivo, r.diaVencimento(), minimoValido(c, r.minimoAte()));
        if (c.temDescontoPendente() && c.valorComDesconto(r.valorCentavos()) == null) {
            throw new ConflictException("O desconto pendente é maior que o novo valor: cancele o desconto antes.",
                    "DESCONTO_PENDENTE");
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (CobrancaAluno aberta : cobrancas.aVencerTravadas(
                c.getId(), CobrancaAluno.Tipo.MENSALIDADE, CobrancaAluno.Situacao.ABERTA, hoje)) {
            if (aberta.vencimentoDaDivida().isBefore(hoje)) {
                continue;
            }
            // Outro preço numa aberta (a mantida pela troca no próximo ciclo) é dela: só o vencimento muda.
            long valor = aberta.getValorCentavos() == valorAnterior ? r.valorCentavos() : aberta.getValorCentavos();
            aberta.reajustar(valor,
                    CalendarioDeCobranca.vencimento(aberta.getCompetencia(), r.diaVencimento(), hoje));
        }
        return resposta(contratacoes.saveAndFlush(c), plano.getNome());
    }

    /** Troca o plano comercial sem encerrar e recriar; as regras estão em {@link #trocar}. */
    @Transactional
    public TrocaDePlanoResponse trocarPlano(UUID id, TrocarPlanoRequest r) {
        TrocaDePlanoResponse feita = trocar(id, r);
        auditoria.registrarEvento("CONTRATACAO_PLANO_TROCADO", "CONTRATACAO", id, "Trocou o plano comercial de uma contratação.");
        return feita;
    }

    /**
     * A prévia é a própria troca, desfeita no fim: mesmas recusas e mesmo resultado, sem uma segunda conta para divergir. Por
     * isso nada em {@link #trocar} pode ter efeito fora da transação.
     */
    @Transactional
    public TrocaDePlanoResponse previaDaTroca(UUID id, TrocarPlanoRequest r) {
        TrocaDePlanoResponse feita = trocar(id, r);
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        return new TrocaDePlanoResponse(null, feita.antes(), feita.depois(), feita.cobrancas());
    }

    /**
     * Só contratação recorrente ATIVA, fora da Kiwify automática e do contrato fechado. Mexe só nas mensalidades ABERTAS que não
     * venceram; pagas, vencidas e com desconto ficam; {@code PROXIMO_CICLO} deixa também a do ciclo em curso (competência até
     * hoje). O plano aplicado (treino e dieta) é o da contratação, então muda na hora. Muda de grade quando muda a periodicidade
     * ou quando alguma aberta a refazer está fora da grade atual. A grade nova começa na primeira refeita ou, sem nenhuma, no
     * fim do período coberto ou cancelado à mão (perdoado): o calendário deduz o fim do período pela periodicidade da
     * contratação, e âncora sem cobrança abriria um buraco. A que está na grade nova é refeita, a de fora é cancelada e cada
     * vaga da grade até a maior competência existente é criada (ou reaberta, se foi uma troca que a cancelou): a rotina só
     * anda para depois da maior, e vaga pulada sairia de graça. Cancelada à mão continua ocupando a vaga.
     */
    private TrocaDePlanoResponse trocar(UUID id, TrocarPlanoRequest r) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        exigirNaoEncerrada(c);
        if (c.fechado()) {
            throw new ConflictException("Contrato fechado não troca de plano: encerre o contrato.", "CONTRATO_FECHADO_NAO_ALTERA");
        }
        if (c.getSituacao() != ContratacaoAluno.Situacao.ATIVA) {
            throw new ConflictException("Retome a contratação antes de trocar o plano.", "CONTRATACAO_NAO_ATIVA");
        }
        if (!c.recorrente()) {
            throw new ConflictException("Só a contratação recorrente troca de plano.", "CONTRATACAO_NAO_RECORRENTE");
        }
        conferirVersao(c, r.versao());
        if (c.temDescontoPendente()) {
            throw new ConflictException("Há desconto nas próximas mensalidades: cancele o pendente antes de trocar o plano.",
                    "DESCONTO_PENDENTE");
        }
        PlanoComercial atual = planos.findById(c.getPlanoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        PlanoComercial novo = planos.findById(r.planoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        if ((atual.isKiwifyAssinatura() || novo.isKiwifyAssinatura()) && automatica.ativa()) {
            throw new ConflictException("Mensalidade cobrada pela Kiwify não troca de plano por aqui.", "COBRANCA_AUTOMATICA");
        }
        if (novo.isArquivado()) {
            throw new ConflictException("Plano arquivado não pode ser contratado.", "PLANO_COMERCIAL_ARQUIVADO");
        }
        if (novo.getId().equals(atual.getId())) {
            throw new ConflictException("O aluno já está neste plano.", "PLANO_JA_CONTRATADO");
        }
        if (!novo.getPeriodicidade().recorrente()) {
            throw new ConflictException("A troca é entre planos recorrentes.", "PLANO_NAO_RECORRENTE");
        }
        long valor = r.valorCentavos() == null ? novo.getValorCentavos() : r.valorCentavos();
        String motivo = motivoDoValor(valor, novo.getValorCentavos(), r.motivoValor());
        int dia = r.diaVencimento() != null ? r.diaVencimento() : c.getDiaVencimento();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);

        List<CobrancaAluno> aVencer = cobrancas
                .aVencerTravadas(c.getId(), CobrancaAluno.Tipo.MENSALIDADE, CobrancaAluno.Situacao.ABERTA, hoje).stream()
                .filter(m -> !m.vencimentoDaDivida().isBefore(hoje))
                .sorted(Comparator.comparing(CobrancaAluno::getCompetencia)).toList();
        List<CobrancaAluno> alvo = aVencer.stream().filter(m -> motivoDeManter(m, r.efeito(), hoje) == null).toList();

        // Aberta fora da grade atual (de antes de uma troca no próximo ciclo) tem outro período: refazê-la é mudar de grade.
        boolean mudaGrade = novo.getPeriodicidade() != c.getPeriodicidade() || alvo.stream().anyMatch(
                m -> !CalendarioDeCobranca.naGrade(c.getAncora(), c.getPeriodicidade().meses(), m.getCompetencia()));

        // Uma por competência (índice único), canceladas incluídas.
        Map<LocalDate, CobrancaAluno> porCompetencia = cobrancas
                .findByContratacaoIdAndTipo(c.getId(), CobrancaAluno.Tipo.MENSALIDADE).stream()
                .collect(Collectors.toMap(CobrancaAluno::getCompetencia, Function.identity()));
        int passo = novo.getPeriodicidade().meses();
        LocalDate ancora = c.getAncora();
        if (mudaGrade && !alvo.isEmpty()) {
            LocalDate primeira = alvo.get(0).getCompetencia();
            ancora = primeira;
            // Período à frente que não será refeito: a grade nova o sobreporia.
            List<CobrancaAluno> presas = porCompetencia.values().stream()
                    .filter(m -> m.getCompetencia().isAfter(primeira) && !alvo.contains(m)
                            && !CobrancaAluno.NAO_COBREM_PERIODO.contains(m.getSituacao()))
                    .toList();
            if (presas.stream().anyMatch(m -> m.getSituacao() == CobrancaAluno.Situacao.ABERTA
                    && m.getValorOriginalCentavos() != null)) {
                throw new ConflictException("Há cobrança com desconto depois da primeira a refazer: cancele essa cobrança antes "
                        + "de mudar a periodicidade.", "COBRANCA_COM_DESCONTO");
            }
            if (!presas.isEmpty()) {
                throw new ConflictException("Há mensalidade já paga ou renegociada de um período à frente: não dá para trocar o "
                        + "plano sem sobrepor esse período.", "CONTRATACAO_COM_COBRANCA_ADIANTADA");
            }
        } else if (mudaGrade) {
            int antigo = c.getPeriodicidade().meses();
            // Cancelada à mão é período perdoado: conta aqui como coberta. Estornada e cancelada pela troca, não.
            LocalDate ultima = porCompetencia.values().stream()
                    .filter(m -> m.getSituacao() != CobrancaAluno.Situacao.ESTORNADA && !m.canceladaPelaTroca())
                    .map(CobrancaAluno::getCompetencia).max(Comparator.naturalOrder()).orElse(null);
            ancora = ultima == null ? c.getAncora() : CalendarioDeCobranca.fimDoCoberto(c.getAncora(), antigo, ultima);
            if (ancora.isBefore(hoje)) {
                ancora = hoje;
            }
            if (ancora.isBefore(c.getInicio())) {
                ancora = c.getInicio();
            }
            // Aqui só uma estornada ainda ocupa a data (índice único): ela não cobre período, então anda um dia só.
            while (porCompetencia.containsKey(ancora) && !porCompetencia.get(ancora).canceladaPelaTroca()) {
                ancora = ancora.plusDays(1);
            }
        }

        TermosDaContratacao antes = termos(c, atual);
        // O tempo mínimo não se recalcula pelo plano novo: fica o da contratação, e só plano mensal tem.
        c.trocarPlano(novo, valor, motivo, dia,
                novo.getPeriodicidade() == PeriodoDoPlano.MENSAL ? c.getMinimoAte() : null, ancora);

        List<MudancaNaCobranca> mudancas = new ArrayList<>();
        for (CobrancaAluno m : aVencer) {
            MotivoDeManter manter = motivoDeManter(m, r.efeito(), hoje);
            AcaoNaCobranca acao = AcaoNaCobranca.MANTIDA;
            long valorAntes = m.getValorCentavos();
            LocalDate vencimentoAntes = m.getVencimento();
            boolean gerado = false;
            if (manter == null && mudaGrade && !CalendarioDeCobranca.naGrade(ancora, passo, m.getCompetencia())) {
                acao = AcaoNaCobranca.CANCELADA;
                gerado = m.getLinkUrl() != null || m.getAsaasCobrancaId() != null;
                m.cancelarPelaTroca();
            } else if (manter == null) {
                LocalDate vencimento = CalendarioDeCobranca.vencimento(m.getCompetencia(), dia, hoje);
                if (valor == valorAntes && vencimento.equals(vencimentoAntes)) {
                    manter = MotivoDeManter.SEM_MUDANCA;
                } else {
                    acao = AcaoNaCobranca.REFEITA;
                    gerado = m.getLinkUrl() != null || (m.getAsaasCobrancaId() != null && valor != valorAntes);
                    m.refazerPeloPlano(valor, vencimento);
                }
            }
            boolean cancelada = acao == AcaoNaCobranca.CANCELADA;
            mudancas.add(new MudancaNaCobranca(m.getId(), m.getCompetencia(), acao, manter, valorAntes, vencimentoAntes,
                    cancelada ? null : m.getValorCentavos(), cancelada ? null : m.getVencimento(), gerado));
        }
        contratacoes.saveAndFlush(c);
        cobrancas.flush();
        if (mudaGrade) {
            LocalDate maior = porCompetencia.keySet().stream().max(Comparator.naturalOrder()).orElse(ancora);
            LocalDate competencia = ancora;
            for (int n = 1; n == 1 || !competencia.isAfter(maior); competencia = ancora.plusMonths((long) n++ * passo)) {
                CobrancaAluno vaga = porCompetencia.get(competencia);
                if (vaga == null) {
                    vaga = gerador.primeira(c, competencia);
                } else if (vaga.canceladaPelaTroca()) {
                    vaga.reabrirPelaTroca(valor, CalendarioDeCobranca.vencimento(competencia, dia, hoje));
                } else {
                    continue;
                }
                mudancas.add(new MudancaNaCobranca(null, competencia, AcaoNaCobranca.CRIADA, null, null, null,
                        vaga.getValorCentavos(), vaga.getVencimento(), false));
            }
            cobrancas.flush();
            mudancas.sort(Comparator.comparing(MudancaNaCobranca::competencia));
        }
        return new TrocaDePlanoResponse(resposta(c, novo.getNome()), antes, termos(c, novo), List.copyOf(mudancas));
    }

    /** Por que a troca não mexe nesta aberta a vencer; nulo = mexe. */
    private static MotivoDeManter motivoDeManter(CobrancaAluno m, EfeitoDaTroca efeito, LocalDate hoje) {
        if (m.getRecebidoEmParteCentavos() != null) {
            return MotivoDeManter.PAGA_EM_PARTE;
        }
        if (m.getValorOriginalCentavos() != null) {
            return MotivoDeManter.COM_DESCONTO;
        }
        return efeito == EfeitoDaTroca.PROXIMO_CICLO && !m.getCompetencia().isAfter(hoje) ? MotivoDeManter.CICLO_EM_CURSO : null;
    }

    private static TermosDaContratacao termos(ContratacaoAluno c, PlanoComercial plano) {
        return new TermosDaContratacao(plano.getId(), plano.getNome(), c.getPeriodicidade(), c.getValorCentavos(),
                c.getDiaVencimento(), c.getMinimoAte(), plano.isIncluiTreino(), plano.isIncluiDieta());
    }

    /** As próximas {@code quantidade} mensalidades, em aberto; as regras estão em {@link #gerarAdiantadas}. */
    @Transactional
    public AdiantamentoResponse adiantar(UUID id, AdiantarRequest r) {
        if (r.primeiraCompetencia() == null) {
            throw invalido("primeiraCompetencia", "Veja a prévia antes de confirmar.");
        }
        AdiantamentoResponse feito = gerarAdiantadas(id, r, r.primeiraCompetencia());
        if (!feito.repetido()) {
            auditoria.registrarEvento("MENSALIDADES_ADIANTADAS", "CONTRATACAO", id, "Adiantou mensalidades de um aluno.");
        }
        return feito;
    }

    /** O próprio adiantamento, desfeito no fim (como a prévia da troca). */
    @Transactional
    public AdiantamentoResponse previaDoAdiantamento(UUID id, AdiantarRequest r) {
        AdiantamentoResponse feito = gerarAdiantadas(id, r, null);
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        return new AdiantamentoResponse(feito.novas().stream()
                .map(n -> new CobrancaGerada(null, n.competencia(), n.vencimento(), n.valorCentavos())).toList(),
                feito.jaEmAberto(), feito.totalCentavos(), feito.abertasAntes(), feito.abertasDepois(), false);
    }

    /**
     * Só contratação recorrente ATIVA, fora da Kiwify automática. A próxima competência é a da rotina (cancelada à mão segue
     * perdoada), com o vencimento e o valor de sempre; nada vai ao provedor. {@code esperada} é a primeira que a prévia
     * mostrou: se as {@code quantidade} a partir dela já existem cobrindo período, o pedido é repetido e nada é gravado; se a
     * próxima é outra, a prévia envelheceu. Nula na prévia.
     */
    private AdiantamentoResponse gerarAdiantadas(UUID id, AdiantarRequest r, LocalDate esperada) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        exigirNaoEncerrada(c);
        if (c.fechado()) {
            throw new ConflictException("Contrato fechado não tem mensalidade para adiantar.", "CONTRATO_FECHADO_NAO_ALTERA");
        }
        if (c.getSituacao() != ContratacaoAluno.Situacao.ATIVA) {
            throw new ConflictException("Retome a contratação antes de adiantar.", "CONTRATACAO_NAO_ATIVA");
        }
        if (!c.recorrente()) {
            throw new ConflictException("Só a contratação recorrente adianta mensalidade.", "CONTRATACAO_NAO_RECORRENTE");
        }
        PlanoComercial plano = planos.findById(c.getPlanoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        if (plano.isKiwifyAssinatura() && automatica.ativa()) {
            throw new ConflictException("A Kiwify cobra esta mensalidade sozinha.", "COBRANCA_AUTOMATICA");
        }
        conferirVersao(c, r.versao());

        List<CobrancaAluno> mensalidades = cobrancas.findByContratacaoIdAndTipo(c.getId(), CobrancaAluno.Tipo.MENSALIDADE)
                .stream().sorted(Comparator.comparing(CobrancaAluno::getCompetencia)).toList();
        List<CobrancaAluno> abertas = abertas(mensalidades);
        GrupoDeAbertas antes = grupo(abertas);
        List<CobrancaGerada> jaEmAberto = abertas.stream().map(ContratacaoService::gerada).toList();
        if (esperada != null) {
            List<CobrancaAluno> feitas = mensalidades.stream().filter(m -> !m.getCompetencia().isBefore(esperada))
                    .limit(r.quantidade()).toList();
            if (feitas.size() == r.quantidade() && feitas.get(0).getCompetencia().equals(esperada)
                    && feitas.stream().noneMatch(m -> CobrancaAluno.NAO_COBREM_PERIODO.contains(m.getSituacao()))) {
                return new AdiantamentoResponse(feitas.stream().map(ContratacaoService::gerada).toList(), jaEmAberto,
                        soma(feitas), antes, antes, true);
            }
        }

        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate retomadaEm = contaLocal.cobrancasRetomadasEm(c.getConsultoriaId());
        List<CobrancaAluno> novas = new ArrayList<>();
        for (int n = 0; n < r.quantidade(); n++) {
            CobrancaAluno nova = gerador.adiantar(c, retomadaEm).orElseThrow(ContratacaoService::adiantamentoMudou);
            if (nova.getVencimento().isBefore(hoje)) {
                throw new ConflictException("Há mensalidade de período já vencido a gerar. A geração automática roda de "
                        + "madrugada: tente amanhã.", "GERACAO_PENDENTE");
            }
            novas.add(nova);
        }
        if (esperada != null && !novas.get(0).getCompetencia().equals(esperada)) {
            throw adiantamentoMudou();
        }
        cobrancas.flush();
        GrupoDeAbertas depois = new GrupoDeAbertas(antes.quantidade() + novas.size(), antes.valorCentavos() + soma(novas));
        return new AdiantamentoResponse(novas.stream().map(ContratacaoService::gerada).toList(), jaEmAberto, soma(novas),
                antes, depois, false);
    }

    /** Renova a parcela única; as regras estão em {@link #trocarDeCiclo}. */
    @Transactional
    public RenovacaoResponse renovar(UUID id, RenovarRequest r) {
        if (r.valorCentavos() == null) {
            throw invalido("valorCentavos", "Veja a prévia antes de confirmar.");
        }
        RenovacaoResponse feita = trocarDeCiclo(id, r, r.valorCentavos());
        auditoria.registrarEvento("CONTRATACAO_RENOVADA", "CONTRATACAO", feita.contratacao().id(),
                "Renovou a contratação de um aluno.");
        return feita;
    }

    /** A própria renovação, desfeita no fim (como a prévia da troca). */
    @Transactional
    public RenovacaoResponse previaDaRenovacao(UUID id, RenovarRequest r) {
        RenovacaoResponse feita = trocarDeCiclo(id, r, null);
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        CobrancaGerada c = feita.cobranca();
        return new RenovacaoResponse(null, feita.antes(), feita.depois(),
                new CobrancaGerada(null, c.competencia(), c.vencimento(), c.valorCentavos()), feita.abertasQueContinuam());
    }

    /**
     * Só parcela única, ATIVA ou encerrada pelo pagamento, que começou antes de hoje (a que começa hoje ou depois é a que a renovação acabou de criar).
     * Encerra sem cobrança de saída (as abertas ficam) e contrata o mesmo plano na mesma transação, do dia seguinte ao término
     * ou de hoje, o que vier depois: nunca nasce atrasada (deslocado para hoje, quem vencia no dia do início vence hoje). Com
     * valor combinado (motivo) mantém os dois; sem, vale o preço
     * atual do plano. {@code valorVisto} é só conferido; nulo na prévia.
     */
    private RenovacaoResponse trocarDeCiclo(UUID id, RenovarRequest r, Long valorVisto) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        boolean quitada = encerradaPeloPagamento(c);
        if (!quitada) {
            exigirNaoEncerrada(c);
        }
        if (c.fechado()) {
            throw new ConflictException("Contrato fechado não se renova: encerre e contrate de novo.",
                    "CONTRATO_FECHADO_NAO_ALTERA");
        }
        if (!quitada && c.getSituacao() != ContratacaoAluno.Situacao.ATIVA) {
            throw new ConflictException("Retome a contratação antes de renovar.", "CONTRATACAO_NAO_ATIVA");
        }
        if (c.getPeriodicidade().recorrente()) {
            throw new ConflictException("A mensalidade já é gerada todo período: não há o que renovar.",
                    "CONTRATACAO_NAO_RENOVAVEL");
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (!c.getInicio().isBefore(hoje)) {
            throw new ConflictException("Este ciclo acabou de começar.", "CICLO_ACABOU_DE_COMECAR");
        }
        conferirVersao(c, r.versao());
        PlanoComercial plano = planos.findById(c.getPlanoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        // A contratação nova nasce com a periodicidade de hoje do plano: editado para recorrente, cobraria todo período.
        if (plano.getPeriodicidade().recorrente()) {
            throw new ConflictException("Este plano passou a ser cobrado todo período: contrate-o de novo pela ficha.",
                    "PLANO_NAO_E_MAIS_PARCELA_UNICA");
        }
        long valor = c.getMotivoValor() == null ? plano.getValorCentavos() : c.getValorCentavos();
        if (valorVisto != null && valorVisto != valor) {
            throw new ConflictException("O valor da renovação mudou: confira de novo.", "VALOR_DA_RENOVACAO_MUDOU");
        }
        CicloDaContratacao antes = ciclo(c, plano, hoje);
        GrupoDeAbertas abertas = grupo(abertas(
                cobrancas.findByContratacaoIdAndTipo(c.getId(), CobrancaAluno.Tipo.MENSALIDADE)));
        LocalDate seguinte = antes.terminoVigencia().plusDays(1);
        boolean atrasada = seguinte.isBefore(hoje);
        // Quem vencia no dia do início continua vencendo nele: com o dia antigo, o ciclo deslocado venceria só no fim.
        boolean venciaNoInicio =
                Math.min(c.getDiaVencimento(), c.getInicio().lengthOfMonth()) == c.getInicio().getDayOfMonth();
        int dia = atrasada && venciaNoInicio ? hoje.getDayOfMonth() : c.getDiaVencimento();

        // A antiga sai antes: o Hibernate insere antes de atualizar e o índice único de vigente recusaria a nova.
        if (!quitada) {
            c.encerrar(Instant.now());
            contratacoes.saveAndFlush(c);
            if (valorVisto != null) {
                auditoria.registrarEvento("CONTRATACAO_ENCERRADA", "CONTRATACAO", id, "Encerrou a contratação de um aluno.");
            }
        }
        // Chamada interna de propósito: sem o proxy não há o evento CONTRATACAO_CRIADA (a renovação audita o dela).
        ContratacaoResponse nova = contratar(c.getAlunoId(), new ContratarRequest(plano.getId(), valor, c.getMotivoValor(),
                atrasada ? hoje : seguinte, dia, false, false, null, null, null, null), null);

        CobrancaGerada cobranca = gerada(cobrancas
                .findByContratacaoIdAndTipo(nova.id(), CobrancaAluno.Tipo.MENSALIDADE).get(0));
        return new RenovacaoResponse(nova, antes, ciclo(contratacoes.findById(nova.id()).orElseThrow(), plano, hoje),
                cobranca, abertas);
    }

    /**
     * Dar baixa na parcela única encerra a contratação: quem pagou renova a partir dela, desde que seja a última do aluno
     * (renovada ou contratada de novo, esta deixa de ser). Encerrada à mão com a parcela paga também vale.
     */
    private boolean encerradaPeloPagamento(ContratacaoAluno c) {
        return !c.isVigente() && !c.fechado() && !c.getPeriodicidade().recorrente()
                && contratacoes.findByAlunoIdOrderByCriadoEmDescIdDesc(c.getAlunoId()).get(0).getId().equals(c.getId())
                && cobrancas.findByContratacaoIdAndTipo(c.getId(), CobrancaAluno.Tipo.MENSALIDADE).stream()
                        .anyMatch(m -> m.getSituacao() == CobrancaAluno.Situacao.PAGA);
    }

    private static CicloDaContratacao ciclo(ContratacaoAluno c, PlanoComercial plano, LocalDate hoje) {
        return new CicloDaContratacao(plano.getId(), plano.getNome(), c.getPeriodicidade(), c.getValorCentavos(),
                c.getDiaVencimento(), c.getInicio(), VigenciaDoPlano.de(c, hoje).termino());
    }

    private static List<CobrancaAluno> abertas(List<CobrancaAluno> mensalidades) {
        return mensalidades.stream().filter(m -> m.getSituacao() == CobrancaAluno.Situacao.ABERTA).toList();
    }

    private static long soma(List<CobrancaAluno> lista) {
        return lista.stream().mapToLong(CobrancaAluno::getValorCentavos).sum();
    }

    private static GrupoDeAbertas grupo(List<CobrancaAluno> lista) {
        return new GrupoDeAbertas(lista.size(), soma(lista));
    }

    private static CobrancaGerada gerada(CobrancaAluno c) {
        return new CobrancaGerada(c.getId(), c.getCompetencia(), c.getVencimento(), c.getValorCentavos());
    }

    private static ConflictException adiantamentoMudou() {
        return new ConflictException("As próximas mensalidades mudaram: confira de novo.", "ADIANTAMENTO_MUDOU");
    }

    @Transactional
    public ContratacaoResponse pausar(UUID id, Long versao) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        exigirNaoEncerrada(c);
        exigirNaoFechada(c);
        if (c.getSituacao() == ContratacaoAluno.Situacao.PAUSADA) {
            return resposta(c, nomeDoPlano(c));
        }
        conferirVersao(c, versao);
        c.pausar();
        return mudou(c, "CONTRATACAO_PAUSADA", "Pausou a contratação de um aluno.");
    }

    /**
     * Recomeça a contar em max(hoje, dia seguinte ao fim do período da última cobrança que COBRE período: paga, aberta ou
     * contestada; cancelada e estornada não cobrem): o período parado não é cobrado e retomar nunca sobrepõe período pago
     * nem o de uma cobrança já aberta. Volta a gerar pela regra de sempre ({@link GeradorDeCobrancas#garantirAteHoje}); as
     * cobranças que já estavam abertas ao pausar continuam como estão (D2).
     */
    @Transactional
    public ContratacaoResponse retomar(UUID id, Long versao) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        exigirNaoEncerrada(c);
        exigirNaoFechada(c);
        if (c.getSituacao() == ContratacaoAluno.Situacao.ATIVA) {
            return resposta(c, nomeDoPlano(c));
        }
        conferirVersao(c, versao);
        LocalDate maiorCoberta = cobrancas.maiorCompetenciaCoberta(c.getId(), CobrancaAluno.NAO_COBREM_PERIODO)
                .orElse(null);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        c.retomar(CalendarioDeCobranca.ancoraDaRetomada(hoje, c.getPeriodicidade(), c.getAncora(), maiorCoberta));
        contratacoes.flush();
        gerador.garantirAteHoje(c, hoje);
        return mudou(c, "CONTRATACAO_RETOMADA", "Retomou a contratação de um aluno.");
    }

    private ContratacaoResponse mudou(ContratacaoAluno c, String acao, String resumo) {
        ContratacaoResponse resposta = resposta(contratacoes.saveAndFlush(c), nomeDoPlano(c));
        cobrancas.flush();
        auditoria.registrarEvento(acao, "CONTRATACAO", c.getId(), resumo);
        return resposta;
    }

    /** Nulo apaga; senão entre o início e o início + 60 meses, e só em contratação mensal. 422 sem repetir a data. */
    private static LocalDate minimoValido(ContratacaoAluno c, LocalDate minimoAte) {
        if (minimoAte == null) {
            return null;
        }
        if (c.getPeriodicidade() != PeriodoDoPlano.MENSAL) {
            throw invalido("minimoAte", "O tempo mínimo só vale em plano mensal.");
        }
        if (minimoAte.isBefore(c.getInicio()) || minimoAte.isAfter(c.getInicio().plusMonths(60))) {
            throw invalido("minimoAte", "O fim do mínimo precisa estar entre o início da contratação e 60 meses depois.");
        }
        return minimoAte;
    }

    /** Com o bloco {@code contrato} no contrato fechado (nulo no recorrente). */
    private ContratacaoResponse resposta(ContratacaoAluno c, String planoNome) {
        return Respostas.contratacao(c, planoNome, cobrancas.contratoDe(c, LocalDate.now(Fuso.BRASILIA)));
    }

    private String nomeDoPlano(ContratacaoAluno c) {
        return planos.findById(c.getPlanoComercialId()).map(PlanoComercial::getNome).orElse(null);
    }

    /** Valor igual ao do plano não tem motivo; valor diferente exige o motivo (texto do treinador, nunca em log). */
    private static String motivoDoValor(long valor, long valorDoPlano, String motivo) {
        if (valor == valorDoPlano) {
            return null;
        }
        String limpo = Buscas.opcional(motivo);
        if (limpo == null) {
            throw invalido("motivoValor", "Informe o motivo do valor diferente do plano.");
        }
        return limpo;
    }

    /** Contrato fechado só termina por encerrar: pausado, o saldo seria recusado e os lembretes cairiam (V098). */
    private static void exigirNaoFechada(ContratacaoAluno c) {
        if (c.fechado()) {
            throw new ConflictException("Contrato fechado não se pausa nem se retoma: encerre o contrato.",
                    "CONTRATO_FECHADO_NAO_ALTERA");
        }
    }

    static void exigirNaoEncerrada(ContratacaoAluno c) {
        if (c.getSituacao() == ContratacaoAluno.Situacao.ENCERRADA) {
            throw new ConflictException("Esta contratação já foi encerrada.", "CONTRATACAO_ENCERRADA");
        }
    }

    static void conferirVersao(ContratacaoAluno c, Long versao) {
        if (versao == null || !versao.equals(c.getVersao())) {
            throw new ConflictException(
                    "Outra pessoa ou aba alterou esta contratação. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
    }

    private static ConflictException vigente() {
        return new ConflictException("Este aluno já tem um plano comercial contratado.", "CONTRATACAO_VIGENTE");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados da contratação.", "CONTRATACAO_INVALIDA",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }

    /** Só olha o nome da restrição: a mensagem do banco pode trazer valores. */
    static boolean violou(DataIntegrityViolationException e, String restricao) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof org.hibernate.exception.ConstraintViolationException c
                    && restricao.equals(c.getConstraintName())) {
                return true;
            }
        }
        return false;
    }
}
