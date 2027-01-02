package br.com.treinos.api.pagamentos;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.dto.AlunoDtos.PlanosAtivos;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.PagamentosDtos.AcordoExportado;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaExportada;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoExportada;
import br.com.treinos.api.pagamentos.PagamentosDtos.EscolhaDeLembretesExportada;
import br.com.treinos.api.pagamentos.PagamentosDtos.FinanceiroExportado;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembreteExportado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O que o financeiro guarda de um aluno, para a privacidade e para a saída dele da consultoria. Roda sempre, com o módulo
 * ligado ou não (a flag só fecha os controllers): a exportação e a anonimização têm de funcionar mesmo desligado.
 *
 * <p>Os lançamentos avulsos são da consultoria, não do aluno, e não entram aqui.
 */
@Service
public class PagamentosDoAluno {

    /** Motivo gravado nas cobranças canceladas porque o aluno saiu: texto fixo, sem dado de pessoa. */
    static final String MOTIVO_DA_SAIDA = "Aluno saiu da consultoria.";

    private final ContratacaoAlunoRepository contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final PlanoComercialRepository planos;
    private final AvisoDePagamentoRepositorio avisos;
    private final LembreteDeCobrancaRepository lembretes;
    private final AlunoRepository alunos;
    private final PagamentosProperties propriedades;
    private final ResponsavelFinanceiroService responsaveis;
    private final AcordoDeCobrancaRepository acordos;
    private final Auditoria auditoria;
    private final ClienteAsaasAlunoRepository clientesAsaas;
    private final CobrancaAutomatica automatica;

    PagamentosDoAluno(ContratacaoAlunoRepository contratacoes, CobrancaAlunoRepository cobrancas,
                      PlanoComercialRepository planos, AvisoDePagamentoRepositorio avisos,
                      LembreteDeCobrancaRepository lembretes, AlunoRepository alunos,
                      PagamentosProperties propriedades, ResponsavelFinanceiroService responsaveis,
                      AcordoDeCobrancaRepository acordos, Auditoria auditoria) {
        this(contratacoes, cobrancas, planos, avisos, lembretes, alunos, propriedades, responsaveis, acordos,
                auditoria, null, null);
    }

    @org.springframework.beans.factory.annotation.Autowired
    PagamentosDoAluno(ContratacaoAlunoRepository contratacoes, CobrancaAlunoRepository cobrancas,
                      PlanoComercialRepository planos, AvisoDePagamentoRepositorio avisos,
                      LembreteDeCobrancaRepository lembretes, AlunoRepository alunos,
                      PagamentosProperties propriedades, ResponsavelFinanceiroService responsaveis,
                      AcordoDeCobrancaRepository acordos, Auditoria auditoria,
                      ClienteAsaasAlunoRepository clientesAsaas, CobrancaAutomatica automatica) {
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.planos = planos;
        this.avisos = avisos;
        this.lembretes = lembretes;
        this.alunos = alunos;
        this.propriedades = propriedades;
        this.responsaveis = responsaveis;
        this.acordos = acordos;
        this.auditoria = auditoria;
        this.clientesAsaas = clientesAsaas;
        this.automatica = automatica;
    }

    /**
     * O que o plano comercial da contratação ATIVA do aluno inclui (D1 a D4 de {@code planos-ativos-do-aluno}). Só os dois
     * booleanos, nunca valor nem nome do plano. Vazio (a ficha mostra nada, sem "não contratou") quando o financeiro está desligado
     * ({@code TREINOS_PAGAMENTOS_HABILITADO=false}), não há contratação ATIVA (pausada e encerrada não contam) ou o plano não é
     * achado. Há no máximo uma ATIVA por aluno (índice {@code ux_contratacao_vigente}), então não há o que unir.
     */
    @Transactional(readOnly = true)
    public Optional<PlanosAtivos> planosAtivos(UUID alunoId) {
        if (!propriedades.habilitado()) {
            return Optional.empty();
        }
        return contratacoes.findFirstByAlunoIdAndSituacao(alunoId, ContratacaoAluno.Situacao.ATIVA)
                .flatMap(c -> planos.findById(c.getPlanoComercialId()))
                .map(p -> new PlanosAtivos(p.isIncluiTreino(), p.isIncluiDieta()));
    }

    /** Dos pedidos, os alunos cujo plano ativo não inclui treino (vazio com o Financeiro desligado), numa consulta só. */
    @Transactional(readOnly = true)
    public java.util.Set<UUID> semTreino(java.util.Collection<UUID> alunoIds) {
        if (!propriedades.habilitado() || alunoIds.isEmpty()) {
            return java.util.Set.of();
        }
        return new java.util.HashSet<>(contratacoes.alunosSemTreino(alunoIds, ContratacaoAluno.Situacao.ATIVA));
    }

    /** O que a ficha mostra em "Como paga" e "Quando renovar": o plano, a modalidade e o fim do ciclo (exclusivo), sem valor. */
    public record ContratoDoAcesso(String plano, String modo, LocalDate renovaEm, boolean recorrente) { }

    /** A contratação ATIVA do aluno para a ficha. Vazio com o financeiro desligado ou sem contratação; quem chama já conferiu {@code FINANCEIRO_LER}. */
    @Transactional(readOnly = true)
    public Optional<ContratoDoAcesso> contratoDoAcesso(UUID alunoId) {
        if (!propriedades.habilitado()) {
            return Optional.empty();
        }
        return contratacoes.findFirstByAlunoIdAndSituacao(alunoId, ContratacaoAluno.Situacao.ATIVA)
                .map(c -> new ContratoDoAcesso(planos.findById(c.getPlanoComercialId()).map(PlanoComercial::getNome).orElse(null),
                        modalidadeLegivel(c.getModoCobranca(), c.getPeriodicidade()),
                        // A renovação é o dia seguinte ao último dia da vigência.
                        VigenciaDoPlano.de(c, LocalDate.now(Fuso.BRASILIA)).termino().plusDays(1), c.recorrente()));
    }

    /** O que um contrato digital copia da contratação (D10 de {@code contrato-digital}); dado financeiro, nunca em log. */
    public record DadosParaContrato(String plano, String modoCobranca, Long valorTotalCentavos, Long valorPeriodoCentavos,
                                    Integer diaVencimento, LocalDate inicio, LocalDate fim,
                                    EntradaDoContrato entrada, List<ParcelaDoContrato> parcelas) {
        @Override
        public String toString() {
            return "DadosParaContrato[...]";
        }
    }

    public record EntradaDoContrato(long valorCentavos, LocalDate vencimento) { }

    public record ParcelaDoContrato(long valorCentavos, LocalDate vencimento) { }

    /** Nome e CPF do responsável financeiro para o texto do contrato; dado pessoal de terceiro, nunca em log. */
    public record ResponsavelParaContrato(String nome, String cpf) {
        @Override
        public String toString() {
            return "ResponsavelParaContrato[...]";
        }
    }

    /**
     * Os campos financeiros de um contrato digital, lidos da contratação (qualquer situação) do aluno: o plano, o início, e, só no
     * contrato fechado ou na parcela única, o fim da vigência (o último dia, inclusive); só no fechado, o valor total e, no parcelado
     * fixo, a entrada e as parcelas ainda vivas (CANCELADA e ESTORNADA não contam). Recorrente não tem total, parcelas nem fim.
     * Financeiro desligado = 503 {@code FINANCEIRO_INDISPONIVEL}; contratação inexistente ou de outro aluno ou consultoria = 404.
     * Quem chama já conferiu {@code FINANCEIRO_LER}.
     */
    @Transactional(readOnly = true)
    public DadosParaContrato dadosParaContrato(UUID alunoId, UUID contratacaoId) {
        if (!propriedades.habilitado()) {
            throw new FinanceiroIndisponivelException();
        }
        ContratacaoAluno c = contratacoes.findById(contratacaoId).filter(x -> x.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Contratação não encontrada."));
        String plano = planos.findById(c.getPlanoComercialId()).map(PlanoComercial::getNome).orElse(null);
        LocalDate fim = null;
        if (c.fechado() || !c.getPeriodicidade().recorrente()) {
            fim = VigenciaDoPlano.de(c, LocalDate.now(Fuso.BRASILIA)).termino();
        }
        EntradaDoContrato entrada = null;
        List<ParcelaDoContrato> parcelas = List.of();
        if (c.getModoCobranca() == ModoDeCobranca.PARCELADO_FIXO || c.getModoCobranca() == ModoDeCobranca.SALDO_ABERTO) {
            List<CobrancaAluno> vivas = cobrancas.doContrato(c.getId()).stream()
                    .filter(x -> !CobrancaAluno.NAO_COBREM_PERIODO.contains(x.getSituacao())).toList();
            entrada = vivas.stream().filter(x -> x.getTipo() == CobrancaAluno.Tipo.AVULSA).findFirst()
                    .map(x -> new EntradaDoContrato(x.getValorCentavos(), x.getVencimento())).orElse(null);
            if (c.getModoCobranca() == ModoDeCobranca.PARCELADO_FIXO) {
                parcelas = vivas.stream().filter(x -> x.getTipo() == CobrancaAluno.Tipo.RENEGOCIACAO)
                        .sorted(Comparator.comparing(CobrancaAluno::getVencimento).thenComparing(CobrancaAluno::getId))
                        .map(x -> new ParcelaDoContrato(x.getValorCentavos(), x.getVencimento())).toList();
            }
        }
        Long valorTotalCentavos = c.fechado()
                ? c.getValorTotalCentavos()
                : (c.getPeriodicidade() == PeriodoDoPlano.PARCELA_UNICA ? c.getValorCentavos() : null);
        Long valorPeriodoCentavos = c.recorrente() ? c.getValorCentavos() : null;
        Integer diaVencimento = c.getDiaVencimento() > 0 ? c.getDiaVencimento() : null;
        String modoCobranca = modalidadeLegivel(c.getModoCobranca(), c.getPeriodicidade());
        return new DadosParaContrato(plano, modoCobranca, valorTotalCentavos, valorPeriodoCentavos, diaVencimento,
                c.getInicio(), fim, entrada, parcelas);
    }

    static String modalidadeLegivel(ModoDeCobranca modo, PeriodoDoPlano periodicidade) {
        return switch (modo) {
            case PARCELADO_FIXO -> "Contrato fechado parcelado";
            case SALDO_ABERTO -> "Contrato fechado livre";
            case RECORRENTE -> switch (periodicidade) {
                case MENSAL -> "Recorrente mensal";
                case TRIMESTRAL -> "Recorrente trimestral";
                case SEMESTRAL -> "Recorrente semestral";
                case ANUAL -> "Recorrente anual";
                case PARCELA_UNICA -> "Parcela única";
            };
        };
    }

    /**
     * O responsável financeiro do aluno, para o texto do contrato. Vazio com o financeiro desligado (D12: ele mora aqui) ou sem
     * responsável. Quem chama já conferiu {@code FINANCEIRO_LER}.
     */
    @Transactional(readOnly = true)
    public Optional<ResponsavelParaContrato> responsavelParaContrato(UUID alunoId) {
        if (!propriedades.habilitado()) {
            return Optional.empty();
        }
        return responsaveis.paraContrato(alunoId);
    }

    /**
     * O fim da contratação para a guarda do contrato assinado (D16: 5 anos depois do fim da contratação ligada). Encerrada = a data
     * (Brasília) do encerramento; senão, só quando a vigência tem fim (parcela única e contrato fechado) o último dia dela, inclusive.
     * Vazio = a contratação não terminou (recorrente em andamento, pausada ou não) ou não existe: a guarda mantém o contrato.
     * Leitura de dado já gravado: roda com o financeiro ligado ou não. Quem chama já está dentro da consultoria.
     */
    @Transactional(readOnly = true)
    public Optional<LocalDate> fimDaContratacaoParaGuarda(UUID contratacaoId) {
        return contratacoes.findById(contratacaoId).flatMap(c -> {
            if (c.getEncerradaEm() != null) {
                return Optional.of(c.getEncerradaEm().atZone(Fuso.BRASILIA).toLocalDate());
            }
            if (c.recorrente()) {
                return Optional.empty();
            }
            return Optional.ofNullable(VigenciaDoPlano.de(c, LocalDate.now(Fuso.BRASILIA)).termino());
        });
    }

    /**
     * Inativar pelo treinador (rota e lote) recusa o aluno com contrato fechado vigente: contratação ATIVA e {@code fechado()}, sem
     * olhar a data do fim (o contrato fechado só sai de ATIVA ao encerrar). Com o financeiro desligado não há como encerrar o
     * contrato, então não bloqueia (senão não haveria saída). Só leitura: quem chama já travou o aluno (a ordem consultoria, aluno,
     * contratação), e todo encerrar/contratar trava o mesmo aluno antes.
     */
    @Transactional(readOnly = true)
    public boolean temContratoFechadoVigente(UUID alunoId) {
        return propriedades.habilitado()
                && contratacoes.findFirstByAlunoIdAndSituacao(alunoId, ContratacaoAluno.Situacao.ATIVA)
                        .filter(ContratacaoAluno::fechado).isPresent();
    }

    /** Um dia do financeiro para as agendas extras ({@code valorCentavos} só na cobrança): dado financeiro, nunca em log. */
    public record DataFinanceira(UUID alunoId, LocalDate data, Long valorCentavos) {
        @Override
        public String toString() {
            return "DataFinanceira[...]";
        }
    }

    /** Cobranças ABERTAS que ainda vão vencer (de hoje em diante) com vencimento em [{@code de}, {@code ate}]. Desligado: nada. */
    @Transactional(readOnly = true)
    public List<DataFinanceira> cobrancasAVencer(LocalDate de, LocalDate ate, UUID responsavelId) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate desde = de.isBefore(hoje) ? hoje : de;
        if (!propriedades.habilitado() || desde.isAfter(ate)) {
            return List.of();
        }
        return cobrancas.doPeriodo(CobrancaAluno.Situacao.ABERTA, desde, ate, responsavelId).stream()
                .map(c -> new DataFinanceira(c.getAlunoId(), c.getVencimento(), c.getValorCentavos())).toList();
    }

    /**
     * Último dia da vigência das contratações ATIVAS que caem em [{@code de}, {@code ate}], pela mesma regra da Visão geral
     * ({@link VigenciaDoPlano}): o mensal recorrente não tem fim e fica de fora. Desligado: nada.
     * shortcut: no recorrente só o ciclo em curso; projetar os próximos quando alguém pedir.
     */
    @Transactional(readOnly = true)
    public List<DataFinanceira> fimDeContratos(LocalDate de, LocalDate ate, UUID responsavelId) {
        if (!propriedades.habilitado()) {
            return List.of();
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        return contratacoes.ativasDoEscopo(ContratacaoAluno.Situacao.ATIVA, responsavelId).stream()
                .filter(c -> c.fechado() || c.getPeriodicidade() != PeriodoDoPlano.MENSAL)
                .map(c -> new DataFinanceira(c.getAlunoId(), VigenciaDoPlano.de(c, hoje).termino(), null))
                .filter(d -> d.data() != null && !d.data().isBefore(de) && !d.data().isAfter(ate))
                .toList();
    }

    /** Se o aluno tem ao menos uma cobrança ABERTA vencida (antes de hoje em Brasília). */
    @Transactional(readOnly = true)
    public boolean temCobrancaVencida(UUID alunoId) {
        return propriedades.habilitado()
                && cobrancas.existsByAlunoIdAndSituacaoAndVencimentoBefore(
                        alunoId, CobrancaAluno.Situacao.ABERTA, LocalDate.now(Fuso.BRASILIA));
    }

    /**
     * Tira a pausa por atraso (motivo ATRASO) quando não resta nenhuma cobrança ABERTA vencida; a desativação MANUAL nunca
     * sai por aqui (o update só casa com ATRASO, mesmo que a entidade em memória esteja desatualizada). Quem chama já travou
     * o aluno e alterou as cobranças na mesma transação. Desfazer a baixa nunca pausa de novo.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void reativarSeQuitou(Aluno aluno, boolean porSistema) {
        cobrancas.flush();
        // A mensalidade vencida da Kiwify não segura a pausa: a baixa dela depende de um webhook que o app não controla, e quem
        // pagou a outra cobrança não pode seguir pausado por ela (a mesma regra da pausa automática, que também a ignora).
        List<CobrancaAluno> abertas = cobrancas.findByAlunoIdAndSituacaoOrderByVencimentoAscIdAsc(
                aluno.getId(), CobrancaAluno.Situacao.ABERTA);
        Set<UUID> daKiwify = automatica == null ? Set.of() : automatica.contratacoesAutomaticas(abertas);
        if (RegraDaPausaAutomatica.maisAntigaVencida(abertas, daKiwify, LocalDate.now(Fuso.BRASILIA)).isPresent()) {
            return;
        }
        if (alunos.reativarAcessoPausadoPorAtraso(aluno.getConsultoriaId(), aluno.getId()) == 0) {
            return;
        }
        aluno.reativarAcesso();
        String resumo = "Reativou o acesso do aluno automaticamente após quitação.";
        if (porSistema) {
            auditoria.registrarDoSistema(aluno.getConsultoriaId(), "ALUNO_ACESSO_REATIVADO_AUTOMATICAMENTE",
                    "ALUNO", aluno.getId(), resumo);
        } else {
            auditoria.registrarEvento("ALUNO_ACESSO_REATIVADO_AUTOMATICAMENTE", "ALUNO", aluno.getId(), resumo);
        }
    }

    @Transactional(readOnly = true)
    public FinanceiroExportado exportar(UUID alunoId) {
        List<ContratacaoAluno> doAluno = contratacoes.findByAlunoIdOrderByCriadoEmDescIdDesc(alunoId);
        Map<UUID, String> nomes = new HashMap<>();
        doAluno.forEach(c -> nomes.computeIfAbsent(c.getPlanoComercialId(),
                id -> planos.findById(id).map(PlanoComercial::getNome).orElse(null)));
        Instant desligadoEm = alunos.findById(alunoId).map(Aluno::getLembretesCobrancaDesligadosEm).orElse(null);
        return new FinanceiroExportado(
                doAluno.stream().map(c -> new ContratacaoExportada(c.getId(), nomes.get(c.getPlanoComercialId()),
                        c.getPeriodicidade(), c.getValorCentavos(), c.getMotivoValor(), c.getInicio(),
                        c.getDiaVencimento(), c.getSituacao(), c.getEncerradaEm(), c.getCriadoEm(), c.getMinimoAte(), c.getModoCobranca(),
                        c.getValorTotalCentavos(), c.getDescontoValorCentavos(), c.getDescontoPercentual(), c.getDescontoQuantidade(),
                        c.getDescontoRestantes(), c.getDescontoMotivo())).toList(),
                cobrancas.findByAlunoId(alunoId).stream()
                        .sorted(Comparator.comparing((CobrancaAluno c) -> c.getCompetencia() != null ? c.getCompetencia() : c.getVencimento())
                                .reversed())
                        .map(c -> new CobrancaExportada(c.getId(), c.getContratacaoId(), c.getCompetencia(),
                                c.getVencimento(), c.getValorCentavos(), c.getSituacao(), c.getForma(), c.getProvedor(),
                                c.getPagoEm(), c.getObservacao(), c.getMotivo(), c.getTipo(), c.getDescricao(), c.getAcordoId(),
                                c.getParcialDeId(), c.getRecebidoEmParteCentavos())).toList(),
                lembretes.doAluno(alunoId).stream()
                        .map(l -> new LembreteExportado(l.getCobrancaId(), l.getTipo(), l.getSituacao(), l.getDataPrevista(),
                                l.getEnviadoEm())).toList(),
                new EscolhaDeLembretesExportada(desligadoEm == null, desligadoEm),
                responsaveis.exportar(alunoId),
                acordos.findByAlunoIdOrderByCriadoEmDescIdDesc(alunoId).stream()
                        .map(a -> new AcordoExportado(a.getId(), a.getCriadoEm(), a.getDesfeitoEm(), a.getRenegociadas(), a.getParcelas(),
                                a.getTotalCentavos())).toList());
    }

    /**
     * Inativar: a contratação vigente é encerrada e só as mensalidades e as parcelas avulsas abertas que ainda não venceram
     * (vencimento de hoje em diante, Brasília) são canceladas, com motivo fixo. As vencidas ficam em aberto (o treinador dá
     * baixa ou cancela) e a
     * cobrança de saída também (nasce com vencimento hoje: sem o filtro de tipo seria cancelada aqui). As parcelas de um acordo de
     * renegociação (RENEGOCIACAO) sobrevivem à inativação, a vencer ou vencidas: só anonimizar ou excluir a conta as cancela
     * ({@link #encerrarPorAnonimizacao}). Quem chama já trava o
     * aluno ({@code buscarParaAlterar}), a primeira trava da ordem do financeiro. Os lembretes pendentes não são tocados: o job
     * confere a cobrança antes de enviar. Roda sempre, sem permissão nem chave do financeiro.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void encerrarPorInativacao(UUID alunoId) {
        encerrarVigente(alunoId);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        cobrancas.doAlunoTravadas(alunoId, CobrancaAluno.Situacao.ABERTA).stream()
                .filter(c -> cancelaAoInativar(c, hoje))
                .forEach(c -> c.cancelar(MOTIVO_DA_SAIDA));
        cobrancas.flush();
    }

    /**
     * Anonimizar ou excluir a conta (LGPD): a contratação vigente é encerrada e TODAS as cobranças abertas, vencidas e de
     * saída inclusive, são canceladas com motivo fixo. Mesma trava de quem chama.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void encerrarPorAnonimizacao(UUID alunoId) {
        encerrarVigente(alunoId);
        cobrancas.doAlunoTravadas(alunoId, CobrancaAluno.Situacao.ABERTA)
                .forEach(c -> c.cancelar(MOTIVO_DA_SAIDA));
        cobrancas.flush();
    }

    /**
     * A mensalidade e a parcela avulsa abertas que ainda não venceram (D9) são as que a inativação cancela; o resto (vencida,
     * saída e parcela de acordo de renegociação, vencida ou a vencer: D2 de 18/11) fica. "Ainda não venceu" olha o vencimento
     * ORIGINAL ({@link CobrancaAluno#vencimentoDaDivida}): a vencida que teve a data empurrada continua dívida e fica.
     */
    static boolean cancelaAoInativar(CobrancaAluno c, LocalDate hoje) {
        return c.getTipo() != CobrancaAluno.Tipo.SAIDA && c.getTipo() != CobrancaAluno.Tipo.RENEGOCIACAO
                && !c.vencimentoDaDivida().isBefore(hoje);
    }

    private void encerrarVigente(UUID alunoId) {
        contratacoes.findFirstByAlunoIdAndSituacaoNot(alunoId, ContratacaoAluno.Situacao.ENCERRADA)
                .flatMap(c -> contratacoes.buscarParaAlterar(c.getId()))
                .ifPresent(c -> c.encerrar(Instant.now()));
    }

    /**
     * Anonimização: observação, motivos (texto do treinador) e o link do pagador saem; valores, datas e situações ficam. Na
     * caixa de entrada da InfinitePay o slug do aviso é o do link do pagador e sai junto; a transação, a referência (id da
     * cobrança) e o hash do corpo são só identificadores e não dizem nada de ninguém, então ficam até a limpeza de 180 dias.
     * Os lembretes de cobrança ficam: guardam só tipo, situação e datas (nem endereço, nem nome, nem texto). A escolha do
     * aluno de não recebê-los mora em {@code aluno} e é zerada por {@code Aluno.anonimizar}. O responsável financeiro (dado
     * pessoal de terceiro, D15) é apagado: o aluno continua existindo, então o cascade da FK não roda.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        contratacoes.findByAlunoIdOrderByCriadoEmDescIdDesc(alunoId).forEach(ContratacaoAluno::limparDadosPessoais);
        cobrancas.findByAlunoId(alunoId).forEach(CobrancaAluno::limparDadosPessoais);
        contratacoes.flush();
        cobrancas.flush();
        avisos.limparSlugsDoAluno(TenantContext.get(), alunoId);
        responsaveis.apagarDoAluno(alunoId);
        if (clientesAsaas != null) {
            clientesAsaas.deleteByAlunoId(alunoId);
        }
    }
}
