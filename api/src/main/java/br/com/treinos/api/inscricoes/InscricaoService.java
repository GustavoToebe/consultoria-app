package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.ConviteService;
import br.com.treinos.api.alunos.Sexo;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoDetalhe;
import br.com.treinos.api.alunos.dto.AlunoDtos.AlunoRequest;
import br.com.treinos.api.alunos.dto.AlunoDtos.ConviteResponse;
import br.com.treinos.api.anamneses.AnamneseService;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.RedesSociais;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.Crm.OrigemCadastro;
import br.com.treinos.api.inscricoes.Crm.Periodicidade;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.inscricoes.InscricaoDtos.AceitarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.AceiteResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.AlterarInscricaoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.CriarInscricaoManualRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.EncerrarRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.EtapaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoPublicaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.NotaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ReabrirRequest;
import br.com.treinos.api.atualizacoes.ValidadorAtualizacao;
import br.com.treinos.api.questionarios.ConteudoQuestionario;
import br.com.treinos.api.questionarios.PerguntaDeProfissao;
import br.com.treinos.api.questionarios.Questionario;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.questionarios.QuestionarioService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.ConflitoComRecursoException;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.MuitasRequisicoesException;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Fila de interessados (o CRM da consultoria) da consultoria da sessão (inscrição de outra consultoria = 404) e a
 * gravação da inscrição pública, que roda com a consultoria do link já no {@code TenantContext}
 * ({@link InscricaoPublicaService}).
 *
 * <p>Nada daqui vai a log; a auditoria só grava resumos fixos (sem nome nem contato). Cada mudança também vira um evento
 * do histórico da inscrição ({@link HistoricoDaInscricao}). O ciclo de vida: etapas abertas (nova, em contato, em
 * negociação) entre si pelo andamento ou pelo Kanban; encerrar (recusada ou desistiu) sempre com motivo; reabrir um
 * encerramento começa um ciclo novo; aceitar é um clique explícito, cria o aluno pelo {@link AlunoService} e não depende
 * do pagamento (registro manual).
 */
@Service
public class InscricaoService {

    /** O {@code objetivo} do aluno tem até 200 caracteres; maior que isso fica só na inscrição. */
    static final int OBJETIVO_DO_ALUNO = 200;
    /** Janela do teto de inscrições por consultoria ({@code treinos.limites.inscricao-consultoria-dia}). */
    /** Limite do texto de "Outro" do plano (V116, {@code varchar(120)}). */
    static final int PLANO_OUTRO_MAXIMO = 120;
    static final Duration JANELA_DO_TETO = Duration.ofHours(24);
    /** {@code origem_link} do interessado que chegou pela busca de profissionais (entra como campanha no CRM). */
    static final String ORIGEM_DO_PERFIL = "busca-profissionais";
    static final String ORIGEM_DA_PAGINA = "pagina-da-consultoria";
    private static final Duration JANELA_DO_REENVIO = Duration.ofMinutes(10);

    private final InscricaoRepository inscricoes;
    private final InscricaoNotaRepository notas;
    private final ResponsaveisDaInscricao responsaveis;
    private final HistoricoDaInscricao historico;
    private final DetalheDaInscricao detalhes;
    private final AlunoService alunos;
    private final ConviteService convites;
    private final AnamneseService anamneses;
    private final QuestionarioService questionarios;
    private final Auditoria auditoria;
    private final ConsultoriaRepository consultorias;
    private final QuestionarioResolver resolver;
    private final ValidadorAtualizacao validadorDeRespostas;
    private final PlanosDaInscricao planosComerciais;
    private final PerguntarPlanoDoLinkRepository perguntarPlano;
    private final CobrancaOnlineDaInscricao cobrancaOnline;
    private final JsonMapper json;
    private final OfertaDeInscricaoService ofertas;
    private final ProfissaoDaInscricao profissoes;
    private final int limiteDiario;
    private final ApplicationEventPublisher eventos;
    private final PushService push;
    private final br.com.treinos.api.conversas.VinculoDasConversas conversasDoWhatsApp;

    public InscricaoService(InscricaoRepository inscricoes, InscricaoNotaRepository notas,
                            ResponsaveisDaInscricao responsaveis, HistoricoDaInscricao historico,
                            DetalheDaInscricao detalhes, AlunoService alunos, ConviteService convites,
                            AnamneseService anamneses, QuestionarioService questionarios, Auditoria auditoria,
                            ConsultoriaRepository consultorias, QuestionarioResolver resolver,
                            ValidadorAtualizacao validadorDeRespostas, PlanosDaInscricao planosComerciais,
                            PerguntarPlanoDoLinkRepository perguntarPlano, CobrancaOnlineDaInscricao cobrancaOnline,
                            JsonMapper json, OfertaDeInscricaoService ofertas, ProfissaoDaInscricao profissoes,
                            ApplicationEventPublisher eventos, PushService push,
                            br.com.treinos.api.conversas.VinculoDasConversas conversasDoWhatsApp,
                            @Value("${treinos.limites.inscricao-consultoria-dia:200}") int limiteDiario) {
        if (limiteDiario < 1) {
            throw new IllegalArgumentException("Limite diário de inscrições inválido.");
        }
        this.eventos = eventos;
        this.push = push;
        this.limiteDiario = limiteDiario;
        this.conversasDoWhatsApp = conversasDoWhatsApp;
        this.inscricoes = inscricoes;
        this.notas = notas;
        this.responsaveis = responsaveis;
        this.historico = historico;
        this.detalhes = detalhes;
        this.alunos = alunos;
        this.convites = convites;
        this.anamneses = anamneses;
        this.questionarios = questionarios;
        this.auditoria = auditoria;
        this.consultorias = consultorias;
        this.resolver = resolver;
        this.validadorDeRespostas = validadorDeRespostas;
        this.planosComerciais = planosComerciais;
        this.perguntarPlano = perguntarPlano;
        this.cobrancaOnline = cobrancaOnline;
        this.json = json;
        this.ofertas = ofertas;
        this.profissoes = profissoes;
    }

    // ---- Público (com a consultoria do link no TenantContext) ----

    /**
     * O que a página pública do link aberto mostra: o texto, os campos fixos visíveis e as perguntas
     * do próprio formulário do link, se já publicado (só o necessário para responder; nulo sem versão publicada). O código
     * é conferido de novo aqui (pode ter mudado depois da busca).
     */
    public record PaginaDoLink(String texto, List<CampoDaInscricao> campos, InscricaoDtos.PerguntasDaInscricao perguntas,
                               UUID questionarioId, String proximoQuestionarioCodigo,
                               List<InscricaoDtos.PlanoDaPagina> planos, boolean mostrarPrecoDosPlanos,
                               boolean perguntarPlano, boolean emailObrigatorio, InscricaoDtos.OfertaPublica oferta) {
    }

    @Transactional(readOnly = true)
    public PaginaDoLink paginaDoLink(String codigo) {
        Questionario q = resolver.porCodigoPublico(codigo).orElseThrow(InscricaoPublicaService::linkInvalido);
        OfertaDeInscricao oferta = ofertas.vigente(q.getId()).orElse(null);
        if (oferta != null) ofertas.exigirDisponivel(q.getId(), oferta);
        // Oferta com plano fixo: a página não pergunta o plano (mostra o da oferta).
        boolean perguntaPlano = perguntaPlano(q) && (oferta == null || oferta.getPlanoComercialId() == null);
        Set<CampoDaInscricao> ocultos = CampoDaInscricao.ler(q.getCamposOcultos());
        InscricaoDtos.PerguntasDaInscricao perguntas = null;
        boolean emailObrigatorio = false;
        if (q.getVersaoPublicada() > 0) {
            var v = resolver.publicada(q);
            ConteudoQuestionario conteudo = json.readValue(v.conteudo(), ConteudoQuestionario.class);
            emailObrigatorio = exigeEmail(conteudo, ocultos);
            ConteudoQuestionario publico = PerguntasPublicas.de(conteudo);
            // Sem a pergunta do plano na página, a "Qual plano combinou?" da ficha rápida também sai (D1); sem nada a perguntar, nulo.
            if (!perguntaPlano) publico = PerguntasPublicas.semPergunta(publico, ConfiguracaoInscricaoService.PERGUNTA_PLANO_COMBINADO);
            if (perguntaPlano || !publico.secoes().isEmpty()) perguntas = new InscricaoDtos.PerguntasDaInscricao(v.versaoId(), publico);
        }
        return new PaginaDoLink(q.getTextoApresentacao(), List.copyOf(CampoDaInscricao.visiveis(ocultos)),
                perguntas, q.getId(), codigoDoProximo(q), perguntaPlano ? planosComerciais.ativos(q.isMostrarPrecoDosPlanos()) : List.of(),
                q.isMostrarPrecoDosPlanos(), perguntaPlano, emailObrigatorio,
                oferta == null ? null : ofertas.publica(oferta));
    }

    private boolean reenvio(UUID questionarioId, UUID ofertaId, Inscricao nova) {
        return inscricoes.findByQuestionarioIdAndWhatsappAndNomeAndOfertaIdAndCriadaEmAfter(questionarioId, nova.getWhatsapp(),
                        nova.getNome(), ofertaId, Instant.now().minus(JANELA_DO_REENVIO)).stream()
                .anyMatch(anterior -> anterior.conteudoDoEnvio().equals(nova.conteudoDoEnvio())
                        && Objects.equals(arvore(anterior.getRespostas()), arvore(nova.getRespostas())));
    }

    private JsonNode arvore(String respostas) {
        return respostas == null ? null : json.readTree(respostas);
    }

    /** {@code perguntar_plano} do link (V139; ausente = pergunta). */
    private boolean perguntaPlano(Questionario q) {
        return perguntarPlano.doLink(q.getId()).orElse(true);
    }

    /**
     * Ficha rápida = o formulário que traz a pergunta {@code plano_combinado} (a que só ela cria): com o campo e-mail à mostra, o
     * e-mail é obrigatório, para o aluno já nascer com o acesso por e-mail (D2, V139). Os outros formulários seguem como o
     * treinador os configurou (e-mail opcional ou escondido).
     */
    private static boolean exigeEmail(ConteudoQuestionario conteudo, Set<CampoDaInscricao> ocultos) {
        return !ocultos.contains(CampoDaInscricao.EMAIL) && conteudo.secoes() != null && conteudo.secoes().stream()
                .flatMap(secao -> secao.perguntas() == null ? java.util.stream.Stream.<ConteudoQuestionario.Pergunta>empty()
                        : secao.perguntas().stream())
                .anyMatch(pergunta -> ConfiguracaoInscricaoService.PERGUNTA_PLANO_COMBINADO.equals(pergunta.id()));
    }

    /** Código do próximo formulário só se ele também recebe inscrição agora (inscrição, aberto e não arquivado). */
    private String codigoDoProximo(Questionario q) {
        return q.getProximoQuestionarioId() == null ? null
                : resolver.findById(q.getProximoQuestionarioId()).filter(Questionario::isLinkPublicoAberto)
                        .map(Questionario::getCodigoPublico).orElse(null);
    }

    /**
     * Grava a inscrição com o responsável padrão do link (se ainda for membro ativo). Com texto da consultoria, a ciência
     * é obrigatória e a inscrição guarda o texto que a pessoa viu e a hora. A qualificação e o "como conheceu" são
     * opcionais; o parâmetro {@code ?origem=} do link só vale com até 40 de {@code [a-z0-9_-]} (outro valor é
     * ignorado, sem recusar a inscrição).
     *
     * <p>Teto por consultoria em 24 h (revisão de segurança de 19/10): o limite por IP do controller não segura quem troca
     * de endereço (um bloco IPv6 tem endereços sem fim) e a verificação humana nasce desligada; sem o teto, o link
     * público enchia a fila e o banco sem limite. Passou do teto: 429, a mesma resposta de quem tentou demais. O envio
     * trava a linha do link antes de contar (achado B4): dois envios simultâneos no último lugar ficam em série e só um
     * entra, mesmo com várias instâncias da API. A trava é do link, não da consultoria (não segura o resto do app).
     *
     * <p>Com texto, a ciência vale só para o texto que a pessoa viu (achado B2): o envio traz a {@code textoVersao} da
     * página e, se a equipe trocou o texto nesse meio-tempo, é 409 {@code TEXTO_ALTERADO} e a página mostra o texto novo.
     *
     * <p>Campos fixos que o treinador escondeu (D4) são ignorados se chegarem (a página pode ser de antes da mudança).
     * As respostas às perguntas do treinador (D9) são validadas pela versão publicada do padrão de inscrição, com as regras
     * da atualização e da anamnese (422 {@code INSCRICAO_INVALIDA}, por id da pergunta, sem repetir o valor), e gravadas com
     * a versão fixada. A página manda a versão que mostrou: outra versão (ou respostas sem versão, ou versão sem padrão)
     * é 409 {@code PERGUNTAS_ALTERADAS} e a página recarrega as perguntas. Sem versão e sem respostas vale como "não
     * respondeu" (a pergunta obrigatória ainda recusa). Nada disso vai a log nem à auditoria; das respostas, o aceite só
     * copia a profissão para o cadastro.
     */
    @Transactional
    public String registrarPublica(String codigo, InscricaoPublicaRequest r) {
        // shortcut: a trava é da linha do link e o teto é da consultoria; vários links abertos ao mesmo tempo podem passar
        // do teto por até (links - 1) envios; trocar por consultorias.travar se isso importar.
        Questionario q = resolver.porCodigoPublicoParaTrava(codigo).orElseThrow(InscricaoPublicaService::linkInvalido);
        if (inscricoes.entradasDoLink(OrigemCadastro.LINK_PUBLICO,
                Instant.now().minus(JANELA_DO_TETO)) >= limiteDiario) {
            throw new MuitasRequisicoesException(JANELA_DO_TETO.toSeconds());
        }
        String texto = q.getTextoApresentacao();
        if (!TextoDaInscricao.confere(texto, r.textoVersao())) {
            throw new ConflictException("O texto da consultoria mudou enquanto você preenchia. Leia o texto novo e confirme.",
                    "TEXTO_ALTERADO");
        }
        if (texto != null && !Boolean.TRUE.equals(r.cienciaPrivacidade())) {
            throw new BadRequestException("Confirme que leu o texto da consultoria para enviar.", "CIENCIA_OBRIGATORIA");
        }
        String whatsapp = Formatos.telefone(r.whatsapp());
        UUID responsavel = responsaveis.ativo(q.getResponsavelPadraoId()) ? q.getResponsavelPadraoId() : null;
        Set<CampoDaInscricao> ocultos = CampoDaInscricao.ler(q.getCamposOcultos());
        String sexo = ocultos.contains(CampoDaInscricao.SEXO) ? null : r.sexo();
        if (sexo != null && !sexo.isBlank() && Sexo.ler(sexo) == null) {
            throw new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "INSCRICAO_INVALIDA",
                    List.of(new br.com.plataforma.comum.web.ApiError.FieldError("sexo", "Escolha Masculino, Feminino ou Outro.")));
        }
        String email = ocultos.contains(CampoDaInscricao.EMAIL) ? null : Buscas.opcional(r.email());
        if (email == null && q.getVersaoPublicada() > 0
                && exigeEmail(json.readValue(resolver.publicada(q).conteudo(), ConteudoQuestionario.class), ocultos)) {
            throw new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "INSCRICAO_INVALIDA",
                    List.of(new br.com.plataforma.comum.web.ApiError.FieldError("email", "Informe seu e-mail.")));
        }
        String instagram = ocultos.contains(CampoDaInscricao.INSTAGRAM) ? null : instagramDaInscricao(r.instagram());
        OfertaDeInscricao oferta = ofertas.vigente(q.getId()).orElse(null);
        // Como o texto: a pessoa só entra na oferta que viu (nulo = a página não tinha oferta).
        if (!Objects.equals(r.ofertaVersao(), oferta == null ? null : oferta.getVersao())) {
            throw new ConflictException("A oferta deste link mudou enquanto você preenchia. Confira o que está incluído e envie de novo.",
                    "OFERTA_ALTERADA");
        }
        Inscricao nova = new Inscricao(r.nome().trim(), whatsapp, email,
                ocultos.contains(CampoDaInscricao.OBJETIVO) ? null : Buscas.opcional(r.objetivo()),
                null, texto, responsavel, Sexo.ler(sexo));
        nova.informarInstagram(instagram);
        nova.qualificar(ocultos.contains(CampoDaInscricao.INTERESSE) ? null : r.interesse(),
                ocultos.contains(CampoDaInscricao.MODALIDADE) ? null : r.modalidade(),
                ocultos.contains(CampoDaInscricao.PREVISAO_INICIO) ? null : r.previsaoInicio(),
                ocultos.contains(CampoDaInscricao.ORIGEM) ? null : r.origem(), Crm.origemLinkValida(r.origemLink()));
        nova.setQuestionarioId(q.getId());
        nova.setQuestionarioNome(q.getNome());
        nova.setIndicadoPor(r.indicadoPor());
        // Link que não pergunta o plano (V139): o plano e o texto de "Outro" que chegarem (página antiga) são ignorados.
        // Plano da oferta vale o do servidor; o que chegar no corpo é ignorado.
        boolean planoFixo = oferta != null && oferta.getPlanoComercialId() != null;
        boolean perguntaPlano = !planoFixo && perguntaPlano(q);
        if (oferta != null) nova.daOferta(oferta.getId());
        if (planoFixo) {
            nova.escolherPlanoComercial(oferta.getPlanoComercialId());
        }
        if (perguntaPlano && r.planoComercialId() != null) {
            planosComerciais.exigirAtivo(r.planoComercialId());
            nova.escolherPlanoComercial(r.planoComercialId());
        } else if (perguntaPlano) {
            nova.escreverPlanoOutro(planoOutroDaInscricao(r.planoOutroTexto()));
        }
        responderPerguntas(nova, q, r.questionarioVersaoId(), r.respostas(), !perguntaPlano || r.planoComercialId() != null);
        if (oferta != null) {
            // Reenvio do mesmo conteúdo não duplica; antes da vaga, para quem ocupou a última receber a mesma resposta.
            if (reenvio(q.getId(), oferta.getId(), nova)) {
                return codigoDoProximo(q);
            }
            ofertas.exigirDisponivel(q.getId(), oferta);
        }
        // Sem oferta o reenvio cria outra inscrição; o aviso é que não repete. A linha do link está travada: o segundo vê o primeiro.
        boolean reenviada = inscricoes.existsByQuestionarioIdAndWhatsappAndNomeAndCriadaEmAfter(q.getId(), nova.getWhatsapp(),
                nova.getNome(), Instant.now().minus(JANELA_DO_REENVIO));
        Inscricao gravada = inscricoes.saveAndFlush(nova);
        if (!reenviada) avisarDepoisDoCommit(gravada, false);
        // A indicação só depois do INSERT (que já prende a consultoria): a ordem é consultoria, depois aluno, a mesma da
        // anonimização e do inativar. Travar o aluno antes inverteria a ordem e fecharia um círculo (40P01) numa rota pública.
        UUID indicador = indicadorValido(r.codigoIndicacao());
        if (indicador != null) {
            inscricoes.gravarIndicador(gravada.getId(), indicador);
            gravada.indicadaPor(indicador); // a coluna é updatable=false: só alinha a entidade com o UPDATE acima
        }
        historico.registrar(gravada, TipoEvento.CRIADA, null, null, null, null);
        return codigoDoProximo(q);
    }

    private void avisarDepoisDoCommit(Inscricao i, boolean soResponsavel) {
        eventos.publishEvent(new AvisosDeInscricao.Aviso(TenantContext.get(), i.getId(), TipoDePush.INSCRICAO_NOVA,
                i.getResponsavelId(), soResponsavel));
    }

    private static br.com.treinos.api.web.ValidacaoException invalido(String campo, String mensagem) {
        return new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "INSCRICAO_INVALIDA",
                List.of(new br.com.plataforma.comum.web.ApiError.FieldError(campo, mensagem)));
    }

    /** Instagram fixo e opcional: só o usuário (nulo para vazio); inválido é 422 no campo {@code instagram}, com a mensagem fixa e sem o valor. */
    private static String instagramDaInscricao(String bruto) {
        try {
            return RedesSociais.usuario(RedesSociais.Rede.INSTAGRAM, bruto);
        } catch (RedesSociais.RedeInvalidaException recusada) {
            throw new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "INSCRICAO_INVALIDA",
                    List.of(new br.com.plataforma.comum.web.ApiError.FieldError("instagram", recusada.getMessage())));
        }
    }

    /**
     * Texto de "Outro" do plano (só sem plano da lista): strip, vazio = nulo; acima de 120 é 422 no campo, com a mensagem fixa e
     * sem o valor. Obrigatório só na página (o envio não diz se a pessoa marcou "Outro").
     */
    private static String planoOutroDaInscricao(String bruto) {
        String texto = bruto == null || bruto.isBlank() ? null : bruto.strip();
        if (texto != null && texto.length() > PLANO_OUTRO_MAXIMO) {
            throw new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "INSCRICAO_INVALIDA",
                    List.of(new br.com.plataforma.comum.web.ApiError.FieldError("planoOutroTexto",
                            "Use até " + PLANO_OUTRO_MAXIMO + " caracteres.")));
        }
        return texto;
    }

    /** O Instagram da inscrição já foi normalizado ao entrar; se por algum motivo não vale mais, o aceite segue sem ele. */
    private static String instagramParaOAluno(String guardado) {
        try {
            return RedesSociais.usuario(RedesSociais.Rede.INSTAGRAM, guardado);
        } catch (RedesSociais.RedeInvalidaException recusada) {
            return null;
        }
    }

    /**
     * Indicação por link (chamada depois do INSERT da inscrição, ver {@link #registrarPublica}), conferida em silêncio dentro da consultoria do link (o {@code @TenantId} da consulta): formato do UUID,
     * busca pelo código e aluno ativo e não anonimizado. Qualquer falha devolve nulo e a inscrição segue como se não houvesse
     * código, com o mesmo status e o mesmo corpo (nunca um erro que diga quem é aluno). O código nunca vai a log nem à auditoria.
     */
    private UUID indicadorValido(String codigo) {
        if (codigo == null || codigo.isBlank()) return null;
        UUID uuid;
        try {
            uuid = UUID.fromString(codigo.strip());
        } catch (IllegalArgumentException e) {
            return null;
        }
        return inscricoes.indicadorValido(uuid).map(Aluno::getId).orElse(null);
    }

    /** Confere a versão das perguntas e valida as respostas por ela (regras no javadoc de {@link #registrarPublica}). */
    private void responderPerguntas(Inscricao nova, Questionario q, UUID versaoEnviada, JsonNode enviadas,
                                    boolean planoEscolhido) {
        boolean temRespostas = enviadas != null && !enviadas.isNull() && !enviadas.isMissingNode()
                && !(enviadas.isObject() && enviadas.isEmpty());
        if (q.getVersaoPublicada() <= 0) {
            if (versaoEnviada != null || temRespostas) throw perguntasAlteradas();
            return;
        }
        var v = resolver.publicada(q);
        if (versaoEnviada != null ? !versaoEnviada.equals(v.versaoId()) : temRespostas) throw perguntasAlteradas();
        JsonNode modelo = json.readTree(v.conteudo());
        if (planoEscolhido) dispensarPlanoCombinado(modelo);
        // A página não recebe o destino, então o envio não pode ser recusado pelo limite da ficha: valida como texto comum.
        modelo.path("secoes").forEach(secao -> secao.path("perguntas").forEach(p -> ((ObjectNode) p).remove("destino")));
        JsonNode limpas = validadorDeRespostas.validar(modelo,
                temRespostas ? enviadas : json.createObjectNode(), false, "INSCRICAO_INVALIDA", LocalDate.now(Fuso.BRASILIA));
        // Plano escolhido vale mais que o texto de "Outro": o texto não fica gravado ao lado do plano.
        if (planoEscolhido && limpas instanceof ObjectNode objeto) {
            objeto.remove(ConfiguracaoInscricaoService.PERGUNTA_PLANO_COMBINADO);
        }
        nova.responder(v.versaoId(), json.writeValueAsString(limpas));
    }

    /** Com plano da lista, a pergunta de "Outro" deixa de ser obrigatória (só ela; o modelo é a cópia lida agora). */
    private static void dispensarPlanoCombinado(JsonNode modelo) {
        for (JsonNode secao : modelo.path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                if (p instanceof ObjectNode pergunta
                        && ConfiguracaoInscricaoService.PERGUNTA_PLANO_COMBINADO.equals(pergunta.path("id").asString())) {
                    pergunta.put("obrigatoria", false);
                }
            }
        }
    }

    private static ConflictException perguntasAlteradas() {
        return new ConflictException("A consultoria mudou as perguntas enquanto você preenchia. Confira as perguntas e envie de novo.",
                "PERGUNTAS_ALTERADAS");
    }

    /** Planos à mostra na inscrição, com preço: o perfil profissional público mostra os mesmos. */
    @Transactional(readOnly = true)
    public List<InscricaoDtos.PlanoDaPagina> planosAMostrar() {
        return planosComerciais.doFormularioPadrao();
    }

    /**
     * O menor plano mensal à mostra, para o "a partir de" da página da consultoria; nulo sem plano mensal. Quem decide mostrar é a
     * chave da própria página, não a do formulário de inscrição. Não divide plano de outro período.
     */
    @Transactional(readOnly = true)
    public Long menorPrecoMensal() {
        return planosComerciais.ativos(true).stream().filter(p -> p.periodicidade() == Periodicidade.MENSAL)
                .map(InscricaoDtos.PlanoDaPagina::valorCentavos).filter(java.util.Objects::nonNull).min(Long::compare).orElse(null);
    }

    /**
     * "Quero conversar" do perfil profissional (com a consultoria do perfil no {@code TenantContext}): vira interessado no CRM, com o
     * texto consentido e o profissional como responsável. O mesmo WhatsApp com inscrição em atendimento não duplica: só registra
     * que a pessoa pediu contato de novo, no máximo uma vez por dia. Entra no teto diário do link público. Nunca cria aluno.
     */
    @Transactional
    public void registrarInteresse(String nome, String whatsappBruto, String consentimento, UUID profissional, String nomeDoProfissional) {
        registrarInteresse(nome, whatsappBruto, consentimento, profissional,
                "Quero conversar pela busca de profissionais, no perfil de " + nomeDoProfissional, ORIGEM_DO_PERFIL);
    }

    /** O mesmo "Quero conversar", na página pública da consultoria: sem profissional escolhido, a inscrição entra sem responsável. */
    @Transactional
    public void registrarInteresseNaConsultoria(String nome, String whatsappBruto, String consentimento) {
        registrarInteresse(nome, whatsappBruto, consentimento, null, "Quero conversar pela página da consultoria", ORIGEM_DA_PAGINA);
    }

    private void registrarInteresse(String nome, String whatsappBruto, String consentimento, UUID profissional, String resumo, String origem) {
        consultorias.travar(TenantContext.get()); // de dois envios iguais, o segundo já vê o primeiro
        String whatsapp = Formatos.telefone(whatsappBruto);
        // O teto vem antes de procurar o número: com ele cheio, número conhecido e desconhecido recebem a mesma resposta.
        if (inscricoes.entradasDoLink(OrigemCadastro.LINK_PUBLICO,
                Instant.now().minus(JANELA_DO_TETO)) >= limiteDiario) {
            throw new MuitasRequisicoesException(JANELA_DO_TETO.toSeconds());
        }
        var aberta = inscricoes.findFirstByWhatsappAndSituacaoInOrderByCriadaEmDesc(whatsapp,
                List.of(SituacaoInscricao.NOVA, SituacaoInscricao.EM_CONTATO, SituacaoInscricao.EM_NEGOCIACAO));
        if (aberta.isPresent()) {
            Inscricao i = aberta.get();
            i.registrarCiencia(consentimento);
            if (!historico.registradoDesde(i.getId(), resumo, Instant.now().minus(JANELA_DO_TETO))) {
                historico.registrar(i, TipoEvento.CRIADA, null, null, resumo, null);
                historico.atividade(i.getId());
            }
            return;
        }
        Inscricao nova = new Inscricao(nome, whatsapp, null, null, null, consentimento,
                responsaveis.ativo(profissional) ? profissional : null, null);
        nova.qualificar(null, null, null, null, origem);
        Inscricao gravada = inscricoes.saveAndFlush(nova);
        avisarDepoisDoCommit(gravada, false); // só quem nasce aqui: o reenvio para no ramo de cima
        historico.registrar(gravada, TipoEvento.CRIADA, null, null, resumo, null);
    }

    // ---- Fila da equipe ----

    /** O que {@link #criarManual} fez: {@code nova} é 201; o mesmo pedido de novo é 200 com a mesma inscrição. */
    public record Cadastrada(InscricaoDetalhe inscricao, boolean nova) {
    }

    @Transactional(readOnly = true)
    public InscricaoDetalhe detalhe(UUID id) {
        return detalhes.detalhe(buscar(id));
    }

    /**
     * A inscrição que virou o aluno (vazio se ele não veio de uma; 404 se o aluno é de outra consultoria), com as
     * mesmas regras de dado sensível do {@link #detalhe}. A trava "só os próprios alunos" é da rota ({@code {alunoId}} no caminho).
     */
    @Transactional(readOnly = true)
    public java.util.Optional<InscricaoDetalhe> doAluno(UUID alunoId) {
        alunos.exigir(alunoId);
        return inscricoes.findByAlunoId(alunoId).map(detalhes::detalhe);
    }

    /**
     * Cadastro à mão de quem chegou fora do link (Direct, WhatsApp, indicação presencial). Normaliza como o envio
     * público, sem formulário, ciência nem teto diário (o teto é da página aberta ao mundo). Sem {@code responsavelId}
     * fica com quem cadastrou, se for membro ativo; informado, precisa ser (404). Duplicidade só é avisada no detalhe.
     * O mesmo {@code pedidoId} de novo devolve o que já foi cadastrado, sem gravar nem auditar.
     */
    @Transactional
    public Cadastrada criarManual(CriarInscricaoManualRequest r, UUID quem) {
        // A trava vem antes da consulta do pedido: de dois envios iguais ao mesmo tempo, o segundo espera e recebe o do primeiro.
        consultorias.travar(TenantContext.get());
        var repetida = inscricoes.findByPedidoId(r.pedidoId());
        if (repetida.isPresent()) return new Cadastrada(detalhes.detalhe(repetida.get()), false);
        String nome = r.nome().trim();
        if (nome.length() < 2) throw invalido("nome", "Informe o nome com pelo menos 2 letras.");
        SituacaoInscricao etapa = r.situacaoInicial() == null ? SituacaoInscricao.NOVA : r.situacaoInicial();
        if (etapa != SituacaoInscricao.NOVA && etapa != SituacaoInscricao.EM_CONTATO) {
            throw invalido("situacaoInicial", "A etapa inicial é Nova ou Em contato.");
        }
        UUID responsavel = r.responsavelId() != null ? responsaveis.exigirValido(r.responsavelId())
                : responsaveis.ativo(quem) ? quem : null;
        Inscricao nova = new Inscricao(nome, Formatos.telefone(r.whatsapp()), Buscas.opcional(r.email()),
                Buscas.opcional(r.objetivo()), null, null, responsavel, null);
        nova.informarInstagram(instagramDaInscricao(r.instagram()));
        nova.cadastradaManualmente(quem, r.pedidoId());
        if (r.origem() != null) nova.alterarOrigem(r.origem());
        if (etapa != nova.getSituacao()) nova.alterarSituacao(etapa);
        Inscricao gravada = inscricoes.saveAndFlush(nova);
        historico.registrar(gravada, TipoEvento.CRIADA, null, null, "Cadastrado manualmente", quem);
        String nota = Buscas.opcional(r.notaInicial());
        if (nota != null) notas.saveAndFlush(new InscricaoNota(gravada.getId(), quem, nota));
        auditoria.registrarEvento("INSCRICAO_CRIADA_MANUAL", "INSCRICAO", gravada.getId(), "Cadastrou um interessado manualmente.");
        if (responsavel != null && !responsavel.equals(quem)) avisarDepoisDoCommit(gravada, true);
        return new Cadastrada(detalhes.detalhe(gravada), true);
    }

    /**
     * Andamento: situação, pagamento manual e responsável, com a versão lida. Em atendimento, a situação só vai para
     * outra etapa aberta; encerrada ou aceita, ela não muda aqui (encerrar, reabrir e aceitar têm rota própria), mas
     * pagamento e responsável continuam editáveis. Cada mudança vira um evento. {@code PAGO_ONLINE} nunca entra nem sai por aqui
     * (422), e confirmar o pagamento à mão cancela o link de pagamento em aberto.
     */
    @Transactional
    @Auditar(acao = "INSCRICAO_ALTERADA", entidade = "INSCRICAO", resumo = "Alterou o andamento de uma inscrição.")
    public InscricaoDetalhe alterar(UUID id, AlterarInscricaoRequest r, UUID quem) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        exigirVersao(i, r.versao());
        SituacaoInscricao nova = r.situacao();
        if (nova != i.getSituacao()) {
            if (i.getSituacao() == SituacaoInscricao.ACEITA) {
                throw new ConflictException("A inscrição já foi aceita e virou aluno; a situação não muda mais.",
                        "INSCRICAO_JA_ACEITA");
            }
            exigirMudancaDeEtapa(i, nova);
            String de = i.getSituacao().name();
            i.alterarSituacao(nova);
            historico.registrar(i, TipoEvento.ETAPA, de, nova.name(), null, quem);
        }
        if (!Objects.equals(r.responsavelId(), i.getResponsavelId())) {
            UUID novo = responsaveis.exigirValido(r.responsavelId());
            i.alterarResponsavel(novo);
            String nome = novo == null ? "Sem responsável" : responsaveis.nomes(List.of(novo)).getOrDefault(novo, "Membro");
            historico.registrar(i, TipoEvento.RESPONSAVEL, null, null, nome, quem);
            // A aceita é o aluno, e o responsável do aluno não muda por aqui.
            if (i.getSituacao() != SituacaoInscricao.ACEITA) {
                push.avisarNovoResponsavel(TenantContext.get(), novo, quem, TipoDePush.INSCRICAO_RECEBIDA, List.of(i.getId()));
            }
        }
        if (r.pagamento() != i.getPagamento()) {
            if (r.pagamento() == PagamentoInscricao.PAGO_ONLINE || i.getPagamento() == PagamentoInscricao.PAGO_ONLINE) {
                throw new br.com.treinos.api.web.ValidacaoException("Confira os campos.", "PAGAMENTO_ONLINE_AUTOMATICO",
                        List.of(new br.com.plataforma.comum.web.ApiError.FieldError("pagamento",
                                "O pagamento online é confirmado pelo provedor e não muda à mão.")));
            }
            boolean confirmou = r.pagamento() == PagamentoInscricao.CONFIRMADO_MANUAL;
            if (confirmou && i.isAceitaSemCobranca()) {
                throw new ConflictException("Esta inscrição foi aceita sem cobrança (cortesia).", "INSCRICAO_CORTESIA");
            }
            String de = i.getPagamento().name();
            i.alterarPagamento(r.pagamento(), quem);
            historico.registrar(i, TipoEvento.PAGAMENTO, de, r.pagamento().name(), null, quem);
            if (confirmou) {
                cobrancaOnline.cancelarAberto(i, quem);
                auditoria.registrarEvento("INSCRICAO_PAGAMENTO_CONFIRMADO", "INSCRICAO", i.getId(),
                        "Registrou o pagamento de uma inscrição como confirmado manualmente.");
            }
        }
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    /** Só entre etapas abertas (o Kanban): não mexe em pagamento nem responsável. Mesma etapa não grava nada. */
    @Transactional
    @Auditar(acao = "INSCRICAO_ALTERADA", entidade = "INSCRICAO", resumo = "Alterou o andamento de uma inscrição.")
    public InscricaoDetalhe mudarEtapa(UUID id, EtapaRequest r, UUID quem) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        exigirNaoAceita(i);
        exigirVersao(i, r.versao());
        if (r.situacao() == i.getSituacao()) return detalhes.detalhe(i);
        exigirMudancaDeEtapa(i, r.situacao());
        String de = i.getSituacao().name();
        i.alterarSituacao(r.situacao());
        historico.registrar(i, TipoEvento.ETAPA, de, r.situacao().name(), null, quem);
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    /**
     * Recusar ou "desistiu", sempre com motivo (detalhe opcional). Só de uma etapa aberta. O link de pagamento aberto é cancelado; o
     * pago só encerra com {@code cienteDoPagamento} (409 {@code PAGAMENTO_ONLINE_RECEBIDO}), porque nada é devolvido sozinho.
     */
    @Transactional
    @Auditar(acao = "INSCRICAO_ENCERRADA", entidade = "INSCRICAO", resumo = "Encerrou uma inscrição (recusa ou desistência).")
    public InscricaoDetalhe encerrar(UUID id, EncerrarRequest r, UUID quem) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        exigirNaoAceita(i);
        exigirVersao(i, r.versao());
        if (!SituacaoInscricao.ENCERRADAS_SEM_ALUNO.contains(r.situacao())) {
            throw new BadRequestException("Encerrar é recusar ou marcar a desistência.");
        }
        if (!i.getSituacao().aberta()) {
            throw new ConflictException("Esta inscrição já está encerrada. Para mudar, reabra o atendimento.",
                    "INSCRICAO_ENCERRADA");
        }
        if (i.getPagamento() == PagamentoInscricao.PAGO_ONLINE && !Boolean.TRUE.equals(r.cienteDoPagamento())) {
            throw new ConflictException("Esta pessoa já pagou pelo link, e encerrar não devolve o dinheiro. Confirme que está ciente "
                    + "para encerrar.", "PAGAMENTO_ONLINE_RECEBIDO");
        }
        LocalDate chamar = r.chamarDeNovoEm();
        if (chamar != null) validarChamarDeNovo(r.situacao(), chamar);
        String de = i.getSituacao().name();
        String detalhe = Buscas.opcional(r.detalhe());
        i.encerrar(r.situacao(), r.motivo(), detalhe, quem);
        i.chamarDeNovo(chamar);
        historico.encerramento(i, de, r.motivo(), detalhe, quem);
        cobrancaOnline.cancelarAberto(i, quem);
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    /**
     * Só na desistência, de amanhã até 179 dias: a retenção de 180 dias roda de madrugada, e uma data mais longe poderia ser
     * apagada antes do dia. Marcar a data não estende a retenção.
     */
    private static void validarChamarDeNovo(SituacaoInscricao situacao, LocalDate dia) {
        if (situacao != SituacaoInscricao.DESISTIU) {
            throw invalido("chamarDeNovoEm", "Só a desistência pode ser chamada de novo.");
        }
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (!dia.isAfter(hoje) || dia.isAfter(hoje.plusDays(InscricaoRetencao.PRAZO.toDays() - 1))) {
            throw invalido("chamarDeNovoEm", "Escolha uma data de amanhã até 179 dias.");
        }
    }

    /**
     * Volta ao atendimento uma recusada ou desistente: ciclo novo, em contato, sem motivo (o encerramento anterior fica no
     * histórico), e com quem reabriu como responsável se não havia nenhum. O motivo da reabertura é obrigatório.
     */
    @Transactional
    @Auditar(acao = "INSCRICAO_REABERTA", entidade = "INSCRICAO", resumo = "Reabriu o atendimento de uma inscrição.")
    public InscricaoDetalhe reabrir(UUID id, ReabrirRequest r, UUID quem) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        exigirNaoAceita(i);
        exigirVersao(i, r.versao());
        if (i.getSituacao().aberta()) {
            throw new ConflictException("Esta inscrição já está em atendimento.", "INSCRICAO_ABERTA");
        }
        String de = i.getSituacao().name();
        i.reabrir(responsaveis.ativo(quem) ? quem : null);
        historico.registrar(i, TipoEvento.REABERTA, de, i.getSituacao().name(), r.motivo().trim(), quem);
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    @Transactional
    @Auditar(acao = "INSCRICAO_NOTA_ADICIONADA", entidade = "INSCRICAO", resumo = "Acrescentou uma nota a uma inscrição.")
    public InscricaoDetalhe acrescentarNota(UUID id, NotaRequest r, UUID autor) {
        // A nota renova a atividade antes de existir (achado B3): a retenção não apaga uma inscrição com nota de agora.
        historico.atividade(id);
        Inscricao i = buscar(id);
        notas.saveAndFlush(new InscricaoNota(i.getId(), autor, r.texto().trim()));
        return detalhes.detalhe(i);
    }

    /**
     * Cria o aluno com nome, e-mail e o responsável da inscrição (sem responsável ativo, quem aceitou), marca a inscrição
     * como aceita, com {@code anamneseQuestionarioId} envia ao aluno a anamnese desse questionário (a versão publicada
     * daquele momento, pendente, como em {@code POST /alunos/{id}/anamneses}) e, com {@code convidar}, gera o convite de
     * acesso (o link sai só nesta resposta). O objetivo vai para o cadastro só para quem pode escrever dados sensíveis e
     * se couber no campo do aluno. A proposta negociada não vira cobrança.
     *
     * <p>Ordem das checagens, todas antes de qualquer efeito: permissão {@code ALUNO_CONVITE} (se {@code convidar});
     * com anamnese, {@code ANAMNESE_LER}, {@code ANAMNESE_ALTERAR} e {@code ALUNO_SENSIVEL_LER} (as mesmas da rota de
     * atribuir, pois o {@code AnamneseService} não confere permissão sozinho; 403). Depois a inscrição é travada e conferida
     * (aceite repetido, versão) e só então o questionário (404 se for de outra consultoria, 409
     * {@code QUESTIONARIO_INDISPONIVEL} se não for de anamnese, estiver sem versão publicada ou arquivado): o aceite repetido
     * responde {@code INSCRICAO_JA_ACEITA} com o aluno mesmo que o questionário tenha sido arquivado depois (30/10). Por
     * último, o e-mail de aluno existente.
     *
     * <p>Antes da inscrição, trava a consultoria (achado B1, a mesma trava e a mesma ordem do limite do plano): dois aceites
     * simultâneos de inscrições diferentes com o mesmo e-mail ficam em série e o segundo vê o aluno do primeiro (409
     * {@code ALUNO_JA_EXISTE}), em vez de criar dois alunos. O e-mail do aluno não tem índice único de propósito (o
     * cadastro manual aceita e-mail repetido).
     *
     * <p>Efeitos, nesta ordem: aluno, aceite, anamnese, convite. Tudo numa transação: qualquer recusa (limite do plano,
     * {@code ALUNO_JA_EXISTE} com o id, {@code INSCRICAO_JA_ACEITA}, falha ao atribuir a anamnese) desfaz também o aluno e
     * o aceite, e nada fica pela metade. Todas as auditorias que o aceite grava (entre elas {@code ALUNO_CRIADO},
     * {@code INSCRICAO_ACEITA} e, quando houver, {@code ANAMNESE_ATRIBUIDA} e {@code ALUNO_CONVIDADO}) saem nessa mesma
     * transação: ou saem todas, ou nenhuma.
     */
    @Transactional
    public AceiteResponse aceitar(UUID id, AceitarRequest r, UUID usuarioId) {
        boolean convidar = Boolean.TRUE.equals(r.convidar());
        boolean semCobranca = Boolean.TRUE.equals(r.semCobranca());
        UUID questionarioId = r.anamneseQuestionarioId();
        if (convidar) AcessoAtual.exigir("ALUNO_CONVITE");
        if (questionarioId != null) {
            AcessoAtual.exigir("ANAMNESE_LER");
            AcessoAtual.exigir("ANAMNESE_ALTERAR");
            AcessoAtual.exigir("ALUNO_SENSIVEL_LER");
        }
        consultorias.travar(TenantContext.get());
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        exigirNaoAceita(i);
        exigirVersao(i, r.versao());
        OfertaDeInscricao oferta = ofertas.daInscricao(i);
        if (oferta != null && (oferta.getDiasDeTeste() != null || oferta.getModeloReceitaId() != null
                || oferta.getAnamneseQuestionarioId() != null)) {
            throw new ConflictException("Esta inscrição veio de uma oferta: use \"Aprovar aluno\".", "USE_APROVAR");
        }
        if (!semCobranca) {
            // Esta rota não contrata: o pagamento do link ficaria sem a cobrança do aluno. Quem vincula é o aprovar.
            if (i.getPagamento() == PagamentoInscricao.PAGO_ONLINE) {
                throw new ConflictException("Esta inscrição foi paga pelo link: use Aprovar aluno, que vincula o pagamento.",
                        "PAGAMENTO_ONLINE_USE_APROVAR");
            }
            if (i.getPagamento() != PagamentoInscricao.CONFIRMADO_MANUAL) {
                throw new ConflictException("Confirme o pagamento antes de aceitar, ou use Aceitar sem cobrança.",
                        "PAGAMENTO_NAO_CONFIRMADO");
            }
        } else if (i.getPagamento().confirmado()) {
            throw new ConflictException(i.getPagamento() == PagamentoInscricao.PAGO_ONLINE
                    ? "Esta inscrição foi paga pelo link: aprove com Pagamento confirmado."
                    : "O pagamento desta inscrição já foi confirmado; use Aceitar.",
                    "PAGAMENTO_JA_CONFIRMADO");
        }
        // Depois do estado da inscrição: o aceite repetido diz "já aceita" (com o aluno), mesmo que o questionário escolhido
        // tenha sido arquivado entretanto. Ainda antes de qualquer efeito.
        if (questionarioId != null) questionarios.exigirAnamneseUsavel(questionarioId);
        exigirEmailSemAluno(inscricoes, detalhes, i.getEmail());
        AlunoDetalhe aluno = cadastrarAluno(i, i.getEmail());
        String de = i.getSituacao().name();
        i.aceitar(aluno.id());
        conversasDoWhatsApp.interessadoVirouAluno(i.getId(), aluno.id());
        if (semCobranca) {
            i.marcarAceitaSemCobranca();
        }
        cobrancaOnline.cancelarAberto(i, usuarioId);
        inscricoes.saveAndFlush(i);
        historico.registrar(i, TipoEvento.ACEITA, de, SituacaoInscricao.ACEITA.name(),
                semCobranca ? "Aceita sem cobrança (cortesia)" : null, usuarioId);
        if (semCobranca) {
            auditoria.registrarEvento("INSCRICAO_ACEITA_SEM_COBRANCA", "INSCRICAO", i.getId(),
                    "Aceitou uma inscrição sem cobrança (cortesia) e cadastrou o aluno.");
        } else {
            auditoria.registrarEvento("INSCRICAO_ACEITA", "INSCRICAO", i.getId(),
                    "Aceitou uma inscrição e cadastrou o aluno.");
        }
        UUID anamneseId = questionarioId == null ? anamneseDasRespostas(i, aluno.id(), usuarioId)
                : anamneses.atribuir(aluno.id(), questionarioId, usuarioId).id();
        ConviteResponse convite = convidar ? convites.gerar(aluno.id()) : null;
        return new AceiteResponse(i.getId(), aluno.id(), convite, anamneseId, semCobranca, i.getPlanoComercialId(),
                planosComerciais.nome(i.getPlanoComercialId()));
    }

    // ---- Auxiliares (também usados pelos outros serviços do pacote) ----

    /**
     * Cria o aluno da inscrição pelo {@link AlunoService#criar} (nome, {@code email} de acesso, WhatsApp como telefone, objetivo
     * só para quem escreve dado sensível e se couber, profissão respondida se couber, Instagram, sexo e o responsável da
     * inscrição). O WhatsApp vai ao aluno
     * (D7a: o aceite o perdia, passava nulo); o {@code AlunoService} o guarda no cadastro e, com acesso criado, no usuário.
     * Com a trava "só os próprios alunos", quem aceita fica com o aluno (senão ele sumiria da vista de quem acabou de aceitar).
     */
    AlunoDetalhe cadastrarAluno(Inscricao i, String email) {
        UUID travado = br.com.treinos.api.alunos.AlunosDoEscopo.responsavelTravado();
        UUID responsavel = travado != null ? travado : responsaveis.ativo(i.getResponsavelId()) ? i.getResponsavelId() : null;
        String objetivo = AcessoAtual.pode("ALUNO_SENSIVEL_ALTERAR") && i.getObjetivo() != null
                && i.getObjetivo().length() <= OBJETIVO_DO_ALUNO ? i.getObjetivo() : null;
        String profissao = profissoes.escrita(i.getQuestionarioVersaoId(), i.getRespostas(), new HashMap<>());
        if (!PerguntaDeProfissao.cabeNaFicha(profissao)) profissao = null; // fica de fora, sem cortar
        // Instagram da inscrição vira o do aluno (nulo não mexe; TikTok segue nulo).
        AlunoDetalhe aluno = alunos.criar(new AlunoRequest(i.getNome(), email, i.getWhatsapp(), objetivo, null, null, null,
                null, null, responsavel, null, null, null, instagramParaOAluno(i.getInstagram()), null, null, null, null, null, null,
                profissao));
        if (i.getSexo() != null) {
            alunos.definirSexo(aluno.id(), i.getSexo().name());
        }
        return aluno;
    }

    /** Sem anamnese escolhida, as respostas que a pessoa deu na inscrição viram uma anamnese já enviada; nulo se não há respostas. */
    UUID anamneseDasRespostas(Inscricao i, UUID alunoId, UUID usuarioId) {
        if (i.getQuestionarioVersaoId() == null || i.getRespostas() == null || i.getRespostas().isBlank()
                || i.getRespostas().equals("{}")) {
            return null;
        }
        return anamneses.gravarAnamneseRespondida(alunoId, i.getQuestionarioVersaoId(), i.getRespostas(), usuarioId).getId();
    }

    /** Aluno com este e-mail na consultoria: 409 {@code ALUNO_JA_EXISTE} com o id (só para quem vê alunos); e-mail nulo não confere. */
    static void exigirEmailSemAluno(InscricaoRepository inscricoes, DetalheDaInscricao detalhes, String email) {
        if (email == null) return;
        var mesmos = inscricoes.alunosComEmail(List.of(email.toLowerCase(Locale.ROOT)));
        if (!mesmos.isEmpty()) {
            String mensagem = "Já existe um aluno com este e-mail. Abra a ficha dele.";
            UUID aluno = detalhes.alunoAlcancavel(mesmos.getFirst().id());
            if (aluno == null) throw new ConflictException(mensagem, "ALUNO_JA_EXISTE");
            throw new ConflitoComRecursoException(mensagem, "ALUNO_JA_EXISTE", "alunoId", aluno);
        }
    }

    Inscricao buscar(UUID id) {
        return inscricoes.findById(id).orElseThrow(InscricaoService::naoEncontrada);
    }

    /** De uma etapa aberta só para outra etapa aberta; encerrar, aceitar e reabrir têm rota própria. */
    private static void exigirMudancaDeEtapa(Inscricao i, SituacaoInscricao nova) {
        if (!i.getSituacao().aberta()) {
            throw new ConflictException("Esta inscrição está encerrada. Para voltar ao atendimento, use Reabrir.",
                    "INSCRICAO_ENCERRADA");
        }
        if (nova == SituacaoInscricao.ACEITA) {
            throw new BadRequestException("Para aceitar, use Aceitar: ele cadastra o aluno.");
        }
        if (!nova.aberta()) {
            throw new BadRequestException("Para recusar ou marcar a desistência, use Encerrar (com o motivo).");
        }
    }

    static void exigirVersao(Inscricao i, Long versao) {
        if (versao == null || !versao.equals(i.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta inscrição. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
    }

    /** Aceite repetido (ou qualquer mudança comercial depois do aceite): 409 com o aluno criado, sem criar outro. */
    static void exigirNaoAceita(Inscricao i) {
        if (i.getSituacao() != SituacaoInscricao.ACEITA) return;
        String mensagem = "Esta inscrição já foi aceita e virou aluno.";
        UUID aluno = DetalheDaInscricao.alunoVisivel(i.getAlunoId());
        if (aluno != null) throw new ConflitoComRecursoException(mensagem, "INSCRICAO_JA_ACEITA", "alunoId", aluno);
        throw new ConflictException(mensagem, "INSCRICAO_JA_ACEITA");
    }

    static NaoEncontradoException naoEncontrada() {
        return new NaoEncontradoException("Inscrição não encontrada.");
    }
}
