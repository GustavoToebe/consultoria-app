package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaDoAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.FinanceiroDoAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.PlanoDoAluno;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Stream;

/**
 * O financeiro do aluno logado, sempre o da sessão. Mostra o plano contratado, as cobranças em aberto e as últimas 24 do
 * histórico (pagas, estornadas, contestadas; as canceladas não aparecem). Nunca leva observação, motivo, quem deu a baixa
 * nem o provedor.
 */
@Service
public class AlunoFinanceiroService {

    private static final List<CobrancaAluno.Situacao> NO_HISTORICO = List.of(CobrancaAluno.Situacao.PAGA,
            CobrancaAluno.Situacao.ESTORNADA, CobrancaAluno.Situacao.CONTESTADA);

    private final ContratacaoAlunoRepository contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final PlanoComercialRepository planos;
    private final CredencialPagamentoRepository credenciais;
    private final InfinitePayProperties infinitePay;
    private final FormasDeRecebimentoService formas;
    private final CobrancaAutomatica automatica;
    private final AsaasProperties asaasProperties;
    private final SubcontaAsaasRepository subcontasAsaas;
    private final ResponsavelFinanceiroRepository responsaveis;
    private final AlunoRepository alunos;
    private final ConfiguracaoDeLembretesRepository configuracoes;
    private final AvisoDeAtrasoRepository avisosDeAtraso;

    public AlunoFinanceiroService(ContratacaoAlunoRepository contratacoes, CobrancaAlunoRepository cobrancas,
                                  PlanoComercialRepository planos, CredencialPagamentoRepository credenciais,
                                  InfinitePayProperties infinitePay, FormasDeRecebimentoService formas,
                                  CobrancaAutomatica automatica, AsaasProperties asaasProperties,
                                  SubcontaAsaasRepository subcontasAsaas,
                                  ResponsavelFinanceiroRepository responsaveis, AlunoRepository alunos,
                                  ConfiguracaoDeLembretesRepository configuracoes, AvisoDeAtrasoRepository avisosDeAtraso) {
        this.configuracoes = configuracoes;
        this.avisosDeAtraso = avisosDeAtraso;
        this.formas = formas;
        this.automatica = automatica;
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.planos = planos;
        this.credenciais = credenciais;
        this.infinitePay = infinitePay;
        this.asaasProperties = asaasProperties;
        this.subcontasAsaas = subcontasAsaas;
        this.responsaveis = responsaveis;
        this.alunos = alunos;
    }

    @Transactional(readOnly = true)
    public FinanceiroDoAluno meu(UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        List<CobrancaAluno> abertas = cobrancas.findByAlunoIdAndSituacaoOrderByVencimentoAscIdAsc(alunoId,
                CobrancaAluno.Situacao.ABERTA);
        FormasDePagamentoDoAluno.Ligadas ligadas = formas.ligadas();
        Optional<ContratacaoAluno> contratacao = contratacoes.findFirstByAlunoIdAndSituacaoNot(alunoId,
                ContratacaoAluno.Situacao.ENCERRADA);
        Optional<PlanoComercial> comercial = contratacao.flatMap(c -> planos.findById(c.getPlanoComercialId()));
        PlanoDoAluno plano = contratacao
                .map(c -> {
                    // Link próprio desligado nas formas: o plano não o expõe (a tela não pode abri-lo por outro caminho).
                    String link = ligadas.linkProprio() ? comercial.map(PlanoComercial::getLinkDePagamento).orElse(null) : null;
                    // Contratação com início futuro ainda não está vigente.
                    VigenciaDoPlano v = c.getSituacao() == ContratacaoAluno.Situacao.ATIVA && c.getPeriodicidade() != PeriodoDoPlano.MENSAL
                            && !c.getInicio().isAfter(hoje)
                            ? VigenciaDoPlano.de(c, hoje) : new VigenciaDoPlano(null, null, null);
                    return new PlanoDoAluno(c.getId(), comercial.map(PlanoComercial::getNome).orElse(null),
                            c.getValorCentavos(), c.getPeriodicidade(), c.getSituacao(),
                            proximoVencimento(abertas, c, hoje), link, c.fechado(), v.termino(), v.diasRestantes(), v.alerta());
                })
                .orElse(null);
        List<CobrancaAluno> pagas = cobrancas
                .findTop24ByAlunoIdAndSituacaoInOrderByCompetenciaDescIdDesc(alunoId, NO_HISTORICO);
        // D18: a mensalidade que a Kiwify cobra só informa ao aluno (sem "Pagar", link, Pix nem forma).
        Set<UUID> automaticas = automatica.contratacoesAutomaticas(Stream.concat(abertas.stream(), pagas.stream()).toList());
        List<CobrancaDoAluno> historico = pagas.stream()
                .map(c -> Respostas.cobrancaDoAluno(c, hoje, CobrancaAutomatica.eh(c, automaticas), false)).toList();
        // O módulo ligado já vale (o controller é fechado por ele); falta a InfinitePay ligada (no módulo e nas formas do
        // treinador) e a credencial do treinador.
        // Só mensalidades da Kiwify em aberto: nenhuma forma de pagar por aqui (o app só informa "Cobrança automática").
        boolean soDaKiwify = !abertas.isEmpty() && abertas.stream().allMatch(c -> CobrancaAutomatica.eh(c, automaticas));
        boolean pagamentoOnline = !soDaKiwify && infinitePay.habilitado() && ligadas.infinitePay()
                && credenciais.existsByProvedor(RecebimentoOnlineService.PROVEDOR);
        // O link próprio é do plano e cobra sempre o preço dele: com parcial, desconto ou valor combinado, cobraria outro valor.
        Long precoDoLink = plano == null || plano.linkDePagamento() == null ? null
                : comercial.map(PlanoComercial::getValorCentavos).orElse(null);
        Predicate<CobrancaAluno> aceitaLinkProprio = c -> precoDoLink != null && c.getValorCentavos() == precoDoLink
                && c.getTipo() == CobrancaAluno.Tipo.MENSALIDADE && !CobrancaAutomatica.eh(c, automaticas);
        // O Pix, numa cobrança em aberto que não seja a de saída (a saída só informa: nunca tem "Pagar").
        boolean pagavelAberta = abertas.stream().anyMatch(c -> c.getTipo() != CobrancaAluno.Tipo.SAIDA
                && !CobrancaAutomatica.eh(c, automaticas));
        List<FormasDePagamentoDoAluno.Forma> formasDePagamento = FormasDePagamentoDoAluno.decidir(ligadas,
                pagamentoOnline, abertas.stream().anyMatch(aceitaLinkProprio), pagavelAberta);

        Optional<SubcontaAsaas> subconta = asaasProperties.habilitado() ? subcontasAsaas.daConsultoria() : Optional.empty();
        boolean subcontaAtiva = subconta.map(s -> s.getSituacao() == SubcontaAsaas.Situacao.ATIVA).orElse(false);
        boolean overtrainingPayDisponivel = !soDaKiwify && asaasProperties.habilitado()
                && formas.overtrainingPayLigado() && subcontaAtiva;
        boolean cpfPagadorCadastrado = temCpfCadastrado(alunoId);

        return new FinanceiroDoAluno(plano, abertas.stream()
                .map(c -> Respostas.cobrancaDoAluno(c, hoje, CobrancaAutomatica.eh(c, automaticas), aceitaLinkProprio.test(c)))
                .toList(), historico,
                pagamentoOnline, formasDePagamento, overtrainingPayDisponivel,
                cpfPagadorCadastrado, avisoDePausa(alunoId, abertas, automaticas, hoje));
    }

    /** O aviso prévio da pausa automática, calculado na leitura ({@link RegraDaPausaAutomatica#avisoDePausa}); nulo = nada a avisar. */
    private PagamentosDtos.AvisoDePausa avisoDePausa(UUID alunoId, List<CobrancaAluno> abertas, Set<UUID> automaticas,
                                                     LocalDate hoje) {
        RegraDaPausaAutomatica.Opcoes opcoes = configuracoes.daConsultoria().map(ConfiguracaoDeLembretes::opcoes)
                .orElse(RegraDaPausaAutomatica.Opcoes.PADRAO);
        if (!opcoes.pausaAutomaticaLigada()) {
            return null;
        }
        CobrancaAluno maisAntiga = RegraDaPausaAutomatica.maisAntigaVencida(abertas, automaticas, hoje).orElse(null);
        if (maisAntiga == null) {
            return null;
        }
        LocalDate diaDoAviso = avisosDeAtraso.findByCobrancaIdAndMarco(maisAntiga.getId(), AvisoDeAtraso.PAUSA_AVISO_PREVIO)
                .map(a -> a.getCriadoEm().atZone(Fuso.BRASILIA).toLocalDate()).orElse(null);
        boolean jaPausou = avisosDeAtraso.existsByCobrancaIdAndMarco(maisAntiga.getId(), AvisoDeAtraso.PAUSA_APLICADA);
        return alunos.findById(alunoId).map(a -> RegraDaPausaAutomatica.avisoDePausa(opcoes, a.isPausaAutomaticaNunca(),
                a.getAcessoDesativadoMotivo() == null, maisAntiga, diaDoAviso, jaPausou, hoje)).orElse(null);
    }

    private boolean temCpfCadastrado(UUID alunoId) {
        boolean cpfResponsavel = responsaveis.findByAlunoId(alunoId)
                .map(ResponsavelFinanceiro::getCpf)
                .filter(cpf -> !cpf.isBlank())
                .isPresent();
        if (cpfResponsavel) {
            return true;
        }
        return alunos.findById(alunoId)
                .map(Aluno::getCpf)
                .filter(cpf -> !cpf.isBlank())
                .isPresent();
    }

    /**
     * O Pix copia e cola de uma cobrança do próprio aluno (inclusive a avulsa), com o valor e o identificador tirados da
     * cobrança no servidor. Cobrança de outro aluno ou de outra consultoria é 404; cobrança que não está aberta, a de saída (só
     * informa) ou Pix desligado ou sem configuração é 409 {@code PIX_INDISPONIVEL} (mensagem fixa).
     */
    @Transactional(readOnly = true)
    public String codigoPix(UsuarioAutenticado eu, UUID cobrancaId) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        CobrancaAluno c = cobrancas.findById(cobrancaId).filter(x -> x.getAlunoId().equals(alunoId))
                .orElseThrow(() -> new NaoEncontradoException("Cobrança não encontrada."));
        automatica.exigirComum(c);
        return FormasDePagamentoDoAluno.codigoPix(formas.ligadas(), c.getId(), c.getValorCentavos(),
                c.getSituacao() == CobrancaAluno.Situacao.ABERTA && c.getTipo() != CobrancaAluno.Tipo.SAIDA)
                .orElseThrow(() -> new ConflictException("O Pix não está disponível para esta cobrança.", "PIX_INDISPONIVEL"));
    }

    /**
     * O menor vencimento de hoje em diante entre as mensalidades abertas desta contratação (com a geração todo mês pode haver
     * várias vencidas, e a mais antiga não é "o próximo"). Sem nenhuma a vencer, o da mais antiga aberta: a vencida segue
     * aparecendo como "Pagamento em aberto". A cobrança de saída não é "o próximo vencimento do plano". {@code abertas} já vem
     * ordenada por vencimento.
     */
    private static LocalDate proximoVencimento(List<CobrancaAluno> abertas, ContratacaoAluno contratacao, LocalDate hoje) {
        // Contrato fechado (V098): não há mensalidade; valem a entrada, as parcelas e os pagamentos do saldo ligados a ele.
        List<LocalDate> vencimentos = abertas.stream().filter(a -> contratacao.getId().equals(a.getContratacaoId())
                && (contratacao.fechado() ? CobrancaAluno.DO_CONTRATO.contains(a.getTipo()) : a.getTipo() == CobrancaAluno.Tipo.MENSALIDADE))
                .map(CobrancaAluno::getVencimento).toList();
        return vencimentos.stream().filter(v -> !v.isBefore(hoje)).findFirst()
                .orElse(vencimentos.isEmpty() ? null : vencimentos.get(0));
    }

    @Transactional(readOnly = true)
    public Optional<ContratacaoResponse> minhaContratacao(UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        return contratacoes.findFirstByAlunoIdAndSituacaoNot(alunoId, ContratacaoAluno.Situacao.ENCERRADA)
                .map(c -> Respostas.contratacao(c, planos.findById(c.getPlanoComercialId()).map(PlanoComercial::getNome).orElse(null)));
    }




}
