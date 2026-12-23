package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.atencao.PagamentoAtrasadoAtencao;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembreteResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembretesDaCobranca;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembretesDoAlunoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembretesRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.LembretesResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.WhatsAppDaCobranca;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * A configuração dos lembretes de cobrança por e-mail da consultoria (desligada por padrão) e o que a folha da cobrança mostra:
 * os lembretes dela e a mensagem pronta para o WhatsApp, com o mesmo texto do e-mail ({@link TextoDoLembrete}). O WhatsApp é
 * ação manual do treinador: nada é registrado como enviado. A auditoria tem resumo fixo e só sai quando a configuração muda.
 */
@Service
public class LembretesService {

    private static final String RESUMO_DO_ALUNO = "Aluno alterou o recebimento dos lembretes de cobrança.";

    private final ConfiguracaoDeLembretesRepository configuracoes;
    private final LembreteDeCobrancaRepository lembretes;
    private final CobrancaAlunoRepository cobrancas;
    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final ResponsavelFinanceiroRepository responsaveis;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final Auditoria auditoria;
    private final PagamentoAtrasadoAtencao atraso;
    private final String appUrl;

    public LembretesService(ConfiguracaoDeLembretesRepository configuracoes, LembreteDeCobrancaRepository lembretes,
                            CobrancaAlunoRepository cobrancas, AlunoRepository alunos, UsuarioRepository usuarios,
                            ConsultoriaRepository consultorias, ResponsavelFinanceiroRepository responsaveis,
                            ObjectProvider<EnviadorDeEmail> emails, Auditoria auditoria, PagamentoAtrasadoAtencao atraso,
                            @Value("${treinos.app-url:}") String appUrl) {
        this.configuracoes = configuracoes;
        this.lembretes = lembretes;
        this.cobrancas = cobrancas;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.responsaveis = responsaveis;
        this.emails = emails;
        this.auditoria = auditoria;
        this.atraso = atraso;
        this.appUrl = appUrl;
    }

    @Transactional(readOnly = true)
    public LembretesResponse obter() {
        return resposta(configuracoes.daConsultoria());
    }

    /**
     * Cria ou altera, como o recebimento online: sem configuração, {@code versao} preenchida é 409 (alguém a apagou); com ela,
     * a versão é obrigatória e conferida. Igual ao que está gravado = 200 sem auditoria. Os lembretes já planejados não são
     * mexidos aqui: o job confere a regra de novo antes de cada envio e cancela o que deixou de ser devido. Cada campo de atraso
     * ausente (o app já instalado não os conhece) mantém o gravado, ou o padrão sem configuração; nunca 400 por ausência. O aviso de
     * atraso é a própria regra "Pagamento atrasado" ({@link PagamentoAtrasadoAtencao}), não uma coluna desta configuração.
     */
    @Transactional
    public LembretesResponse salvar(LembretesRequest r) {
        validar(r);
        RegraDosLembretes.Configuracao nova = new RegraDosLembretes.Configuracao(r.ligado(), r.diasAntes(), r.noDia(), r.diasDepois());
        Optional<ConfiguracaoDeLembretes> existente = configuracoes.daConsultoria();
        RegraDaPausaAutomatica.Opcoes atuais = existente.map(ConfiguracaoDeLembretes::opcoes)
                .orElse(RegraDaPausaAutomatica.Opcoes.PADRAO);
        boolean atrasoMudou = atraso.definir(r.atrasoAvisoLigado(), r.atrasoAvisoDias());
        RegraDaPausaAutomatica.Opcoes opcoes = new RegraDaPausaAutomatica.Opcoes(
                r.pausaAutomaticaLigada() != null ? r.pausaAutomaticaLigada() : atuais.pausaAutomaticaLigada(),
                r.pausaAutomaticaDias() != null ? r.pausaAutomaticaDias() : atuais.pausaAutomaticaDias());
        Instant agora = Instant.now();
        ConfiguracaoDeLembretes gravada;
        boolean mudou;
        try {
            if (existente.isEmpty()) {
                if (r.versao() != null) {
                    throw conflito();
                }
                gravada = configuracoes.saveAndFlush(new ConfiguracaoDeLembretes(nova, opcoes, agora));
                mudou = true;
            } else {
                gravada = existente.get();
                if (r.versao() == null || !r.versao().equals(gravada.getVersao())) {
                    throw conflito();
                }
                mudou = gravada.alterar(nova, opcoes, agora);
                gravada = configuracoes.saveAndFlush(gravada);
            }
        } catch (DataIntegrityViolationException e) {
            if (ContratacaoService.violou(e, "ux_lembrete_configuracao_consultoria")) {
                throw conflito();
            }
            throw e;
        }
        if (mudou || atrasoMudou) {
            auditoria.registrarEvento("LEMBRETES_DE_COBRANCA_CONFIGURADOS", "LEMBRETES_DE_COBRANCA", gravada.getId(),
                    "Configurou os lembretes de cobrança.");
        }
        return resposta(Optional.of(gravada));
    }

    /**
     * Os lembretes da cobrança (do mais antigo ao mais novo) e, se ela está em aberto e o aluno ativo, a mensagem do WhatsApp
     * de hoje com o telefone do aluno (nulo sem telefone). Cobrança de outra consultoria = 404.
     */
    @Transactional(readOnly = true)
    public LembretesDaCobranca daCobranca(UUID cobrancaId) {
        CobrancaAluno cobranca = cobrancas.findById(cobrancaId)
                .orElseThrow(() -> new NaoEncontradoException("Cobrança não encontrada."));
        List<LembreteResponse> itens = lembretes.findByCobrancaIdOrderByDataPrevistaAscTipoAsc(cobrancaId).stream()
                .map(l -> new LembreteResponse(l.getId(), l.getTipo(), l.getSituacao(),
                        l.getSituacao() == LembreteDeCobranca.Situacao.CANCELADO ? l.getMotivo() : null,
                        l.getDataPrevista(), l.getEnviadoEm(), l.getAtualizadoEm()))
                .toList();
        Optional<Aluno> aluno = alunos.findById(cobranca.getAlunoId());
        boolean alunoDesligou = aluno.map(a -> a.getLembretesCobrancaDesligadosEm() != null).orElse(false);
        String[] motivo = new String[1];
        WhatsAppDaCobranca whatsapp = whatsapp(cobranca, aluno, motivo);
        boolean paraResponsavel = aluno.flatMap(a -> responsaveis.findByAlunoId(a.getId()))
                .filter(r -> temContato(r)).isPresent();
        return new LembretesDaCobranca(itens, whatsapp, alunoDesligou, whatsapp == null ? motivo[0] : null, paraResponsavel);
    }

    /** O aluno da sessão recebe os lembretes de cobrança por e-mail? (Sem escolha gravada, sim.) */
    @Transactional(readOnly = true)
    public LembretesDoAlunoResponse doAluno(UsuarioAutenticado eu) {
        Aluno aluno = alunos.findById(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return new LembretesDoAlunoResponse(aluno.getLembretesCobrancaDesligadosEm() == null);
    }

    /**
     * O aluno liga ou desliga os lembretes só para ele (sempre o da sessão). Mesmo valor = nada muda: o instante de quando
     * desligou não é regravado e não há auditoria. O botão do WhatsApp do treinador não é afetado. O lembrete já pendente é
     * cancelado pelo job ({@code ALUNO_DESLIGOU}); o que já foi enviado não volta.
     */
    @Transactional
    public LembretesDoAlunoResponse definirDoAluno(UsuarioAutenticado eu, boolean receber) {
        Aluno aluno = alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu))
                .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (aluno.isAnonimizado()) {
            throw new ConflictException("Este aluno foi anonimizado e não pode mais ser alterado.", "ALUNO_ANONIMIZADO");
        }
        boolean recebia = aluno.getLembretesCobrancaDesligadosEm() == null;
        if (receber == recebia) {
            return new LembretesDoAlunoResponse(recebia);
        }
        aluno.definirLembretesCobrancaDesligadosEm(receber ? null : Instant.now());
        auditoria.registrarEvento("LEMBRETES_DE_COBRANCA_DO_ALUNO_ALTERADOS", "ALUNO", aluno.getId(), RESUMO_DO_ALUNO);
        return new LembretesDoAlunoResponse(receber);
    }

    /**
     * A mensagem do WhatsApp à mão. Aluno ativo: cobrança aberta de qualquer tipo. Aluno inativo (não anonimizado): só a
     * vencida e a de saída, sem link do app (ele não entra mais). Anonimizado: nunca. Sem mensagem, {@code motivo[0]} diz por quê.
     */
    private WhatsAppDaCobranca whatsapp(CobrancaAluno cobranca, Optional<Aluno> aluno, String[] motivo) {
        if (cobranca.getSituacao() != CobrancaAluno.Situacao.ABERTA) {
            motivo[0] = "COBRANCA_NAO_ABERTA";
            return null;
        }
        if (aluno.isEmpty() || aluno.get().isAnonimizado()) {
            motivo[0] = "ALUNO_ANONIMIZADO";
            return null;
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        boolean saida = cobranca.getTipo() == CobrancaAluno.Tipo.SAIDA;
        boolean ativo = aluno.get().isAtivo();
        if (!ativo && !saida && !cobranca.getVencimento().isBefore(hoje)) {
            motivo[0] = "ALUNO_INATIVO";
            return null;
        }
        // D15: o telefone do responsável financeiro, quando tem; senão o do aluno. O texto é o mesmo e não leva o nome dele.
        String telefone = responsaveis.findByAlunoId(aluno.get().getId()).map(ResponsavelFinanceiro::getTelefone)
                .filter(t -> !t.isBlank()).orElseGet(() -> aluno.get().getUsuarioId() == null ? null
                        : usuarios.findById(aluno.get().getUsuarioId()).map(Usuario::getTelefone)
                                .filter(t -> !t.isBlank()).orElse(null));
        String consultoria = consultorias.findById(TenantContext.get()).map(Consultoria::getNome).orElse(null);
        var dados = new TextoDoLembrete.Dados(aluno.get().getNome(), consultoria, cobranca.getValorCentavos(),
                cobranca.getVencimento(), ativo && !saida ? appUrl : "", PreparoDoLembrete.emAberto(cobrancas, cobranca),
                cobranca.getTipo() == CobrancaAluno.Tipo.MENSALIDADE);
        String mensagem = saida ? TextoDoLembrete.mensagemDeSaida(dados)
                : TextoDoLembrete.mensagem(RegraDosLembretes.situacaoDeHoje(hoje, cobranca.getVencimento()), dados);
        return new WhatsAppDaCobranca(telefone, mensagem);
    }

    private static boolean temContato(ResponsavelFinanceiro r) {
        return PreparoDoLembrete.valido(r.getEmail()) != null || (r.getTelefone() != null && !r.getTelefone().isBlank());
    }

    private LembretesResponse resposta(Optional<ConfiguracaoDeLembretes> gravada) {
        RegraDosLembretes.Configuracao c = gravada.map(ConfiguracaoDeLembretes::configuracao)
                .orElse(RegraDosLembretes.Configuracao.PADRAO);
        RegraDaPausaAutomatica.Opcoes o = gravada.map(ConfiguracaoDeLembretes::opcoes).orElse(RegraDaPausaAutomatica.Opcoes.PADRAO);
        PagamentoAtrasadoAtencao.Aviso aviso = atraso.aviso();
        return new LembretesResponse(c.ligado(), c.diasAntes(), c.noDia(), c.diasDepois(),
                gravada.map(ConfiguracaoDeLembretes::getVersao).orElse(null), emails.getIfAvailable() != null,
                aviso.ligado(), aviso.dias(), o.pausaAutomaticaLigada(), o.pausaAutomaticaDias());
    }

    private static void validar(LembretesRequest r) {
        List<ApiError.FieldError> problemas = new ArrayList<>();
        if (r.diasAntes() < 0 || r.diasAntes() > RegraDosLembretes.MAXIMO_ANTES) {
            problemas.add(new ApiError.FieldError("diasAntes", "Use de 0 a " + RegraDosLembretes.MAXIMO_ANTES + " dias."));
        }
        if (r.diasDepois() < 0 || r.diasDepois() > RegraDosLembretes.MAXIMO_DEPOIS) {
            problemas.add(new ApiError.FieldError("diasDepois", "Use de 0 a " + RegraDosLembretes.MAXIMO_DEPOIS + " dias."));
        }
        faixa(problemas, "atrasoAvisoDias", r.atrasoAvisoDias(), RegraDaPausaAutomatica.AVISO_MINIMO, RegraDaPausaAutomatica.AVISO_MAXIMO);
        faixa(problemas, "pausaAutomaticaDias", r.pausaAutomaticaDias(), RegraDaPausaAutomatica.PAUSA_MINIMA,
                RegraDaPausaAutomatica.PAUSA_MAXIMA);
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira os lembretes de cobrança.", "LEMBRETES_INVALIDOS", problemas);
        }
    }

    /** Ausente ({@code null}) não é conferido: mantém o gravado. */
    private static void faixa(List<ApiError.FieldError> problemas, String campo, Integer valor, int minimo, int maximo) {
        if (valor != null && (valor < minimo || valor > maximo)) {
            problemas.add(new ApiError.FieldError(campo, "Use de " + minimo + " a " + maximo + " dias."));
        }
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou os lembretes. Recarregue para ver a versão atual.",
                "CONFLITO_EDICAO");
    }
}
