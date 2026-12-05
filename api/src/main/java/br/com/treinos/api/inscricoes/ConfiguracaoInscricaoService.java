package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditar;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.inscricoes.InscricaoDtos.CamposOcultosRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConfiguracaoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.ConfiguracaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.CriarFichaRapidaRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.LinkDeInscricaoResponse;
import br.com.treinos.api.inscricoes.InscricaoDtos.NovoLinkRequest;
import br.com.treinos.api.questionarios.ConteudoQuestionario;
import br.com.treinos.api.questionarios.ConteudoQuestionario.Pergunta;
import br.com.treinos.api.questionarios.ConteudoQuestionario.Secao;
import br.com.treinos.api.questionarios.Finalidade;
import br.com.treinos.api.questionarios.Questionario;
import br.com.treinos.api.questionarios.QuestionarioRepository;
import br.com.treinos.api.questionarios.QuestionarioVersao;
import br.com.treinos.api.questionarios.QuestionarioVersaoRepository;
import br.com.treinos.api.questionarios.TipoPergunta;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Link público do formulário de inscrição: a ÚNICA fonte é o próprio {@link Questionario} (código, aberto/fechado,
 * responsável, texto de apresentação e campos fixos escondidos). O código nasce sempre aqui, no servidor
 * ({@link CodigoDeInscricao#novo()}, 144 bits), nunca vem do cliente; "Gerar novo link" e fechar agem na mesma coluna que o
 * resolvedor público lê, então o código antigo dá 404 na hora. Só questionário de INSCRICAO tem link (a anamnese se
 * responde logada). Lock otimista pelo {@code linkVersao}, separado da {@code versao} do editor.
 */
@Service
public class ConfiguracaoInscricaoService {

    /** Id da pergunta de texto "Outro" da ficha rápida: o plano escolhido na lista a descarta ({@code InscricaoService}). */
    static final String PERGUNTA_PLANO_COMBINADO = "plano_combinado";
    private static final int NOME_MAXIMO = 120;
    private static final int FORMATO_QUESTIONARIO = 2;

    private final QuestionarioRepository questionarios;
    private final QuestionarioVersaoRepository versoes;
    private final PerguntarPlanoDoLinkRepository perguntarPlano;
    private final ResponsaveisDaInscricao responsaveis;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final String appUrl;

    public ConfiguracaoInscricaoService(QuestionarioRepository questionarios, QuestionarioVersaoRepository versoes,
                                        PerguntarPlanoDoLinkRepository perguntarPlano, ResponsaveisDaInscricao responsaveis, Auditoria auditoria, JsonMapper json,
                                        @Value("${treinos.app-url}") String appUrl) {
        this.questionarios = questionarios;
        this.versoes = versoes;
        this.perguntarPlano = perguntarPlano;
        this.responsaveis = responsaveis;
        this.auditoria = auditoria;
        this.json = json;
        this.appUrl = appUrl.endsWith("/") ? appUrl.substring(0, appUrl.length() - 1) : appUrl;
    }

    /** Todos os formulários de inscrição ativos da consultoria (padrão primeiro, depois por nome). */
    @Transactional(readOnly = true)
    public List<LinkDeInscricaoResponse> listarLinks() {
        Set<UUID> semPerguntarPlano = perguntarPlano.semPerguntar();
        return questionarios.findByArquivadoAndFinalidadeOrderByNomeAsc(false, Finalidade.INSCRICAO).stream()
                .sorted(Comparator.comparing((Questionario q) -> !q.isPadrao()))
                .map(q -> linkResponse(q, !semPerguntarPlano.contains(q.getId())))
                .toList();
    }

    /**
     * Cria um formulário secundário de ficha rápida pós-WhatsApp: publicado (v1 com pergunta única opcional de plano
     * combinado), escondendo os campos extras (mantém Nome, WhatsApp e E-mail, que a página pede como obrigatório: o aluno já
     * chega com o e-mail de acesso, V138) e já com link público aberto.
     */
    @Transactional
    public LinkDeInscricaoResponse criarFichaRapida(CriarFichaRapidaRequest req, UUID usuarioId) {
        String nomeBase = req == null || req.nome() == null || req.nome().isBlank() ? "Ficha rápida" : req.nome().trim();
        String nome = nomeDisponivel(nomeBase);
        ConteudoQuestionario conteudo = new ConteudoQuestionario(FORMATO_QUESTIONARIO, List.of(), List.of(
                new Secao("plano_combinado_secao", "Plano combinado", List.of(
                        new Pergunta(PERGUNTA_PLANO_COMBINADO, TipoPergunta.TEXTO, "Qual plano combinou?", false,
                                null, null, null, null, null, null, null, null, null, null)))));
        String conteudoJson = json.writeValueAsString(conteudo);
        Questionario novo = new Questionario(nome, null, conteudoJson, Finalidade.INSCRICAO);
        novo.setCamposOcultos(CampoDaInscricao.escrever(EnumSet.of(
                CampoDaInscricao.SEXO, CampoDaInscricao.OBJETIVO, CampoDaInscricao.INTERESSE,
                CampoDaInscricao.MODALIDADE, CampoDaInscricao.PREVISAO_INICIO, CampoDaInscricao.ORIGEM,
                CampoDaInscricao.INSTAGRAM)));
        novo.setCodigoPublico(CodigoDeInscricao.novo());
        novo.setPublicoAberto(true);
        novo.subirLinkVersao();
        Questionario gravado = gravar(novo);
        versoes.saveAndFlush(new QuestionarioVersao(gravado.getId(), 1, conteudoJson, usuarioId));
        gravado.publicar(1, Instant.now());
        gravado = gravar(gravado);
        auditoria.registrarEvento("INSCRICAO_FICHA_RAPIDA_CRIADA", "QUESTIONARIO", gravado.getId(),
                "Criou um formulário de ficha rápida de inscrição.");
        return linkResponse(gravado, true); // perguntar_plano nasce true (default da coluna)
    }

    /** O formulário de inscrição padrão da consultoria da sessão (o que o cartão "Link" do Interessados controla). */
    @Transactional(readOnly = true)
    public UUID idDoPadrao() {
        return questionarios.findByPadraoTrueAndFinalidade(Finalidade.INSCRICAO).map(Questionario::getId)
                .orElseThrow(() -> new NaoEncontradoException("Formulário de inscrição não encontrado."));
    }

    @Transactional(readOnly = true)
    public ConfiguracaoResponse ler(UUID questionarioId) {
        return resposta(questionarios.findById(questionarioId)
                .orElseThrow(() -> new NaoEncontradoException("Questionário não encontrado.")));
    }

    @Transactional
    @Auditar(acao = "INSCRICAO_CONFIGURACAO_ALTERADA", entidade = "QUESTIONARIO", resumo = "Alterou o link de inscrição.")
    public ConfiguracaoResponse alterar(UUID questionarioId, ConfiguracaoRequest r) {
        String texto = textoDaApresentacao(r.texto());
        UUID responsavel = r.responsavelId() == null || r.responsavelId().isNull() ? null : uuidDoResponsavel(r.responsavelId());
        Questionario q = paraAlterar(questionarioId, r.versao());
        if (r.aberta() && q.isArquivado()) {
            throw new ConflictException("Questionário arquivado não recebe inscrição. Desarquive antes de abrir o link.",
                    "QUESTIONARIO_ARQUIVADO");
        }
        q.setPublicoAberto(r.aberta());
        if (r.responsavelId() != null) q.setResponsavelPadraoId(responsaveis.exigirValido(responsavel));
        if (r.texto() != null) q.setTextoApresentacao(texto);
        if (r.mostrarPrecoDosPlanos() != null) q.setMostrarPrecoDosPlanos(r.mostrarPrecoDosPlanos());
        if (r.aberta() && q.getCodigoPublico() == null) {
            q.setCodigoPublico(CodigoDeInscricao.novo());
        }
        q.subirLinkVersao();
        Questionario gravado = gravar(q);
        // A coluna é do pacote das inscrições só por esta consulta dirigida (a entidade Questionario não a mapeia).
        if (r.perguntarPlano() != null) perguntarPlano.gravar(gravado.getId(), r.perguntarPlano());
        return resposta(gravado);
    }

    /**
     * Esconde da página os campos fixos da lista (sempre a lista inteira; vazia = todos visíveis). Nome, WhatsApp e a
     * ciência do texto não estão no {@link CampoDaInscricao} e nunca se escondem.
     */
    @Transactional
    @Auditar(acao = "INSCRICAO_CONFIGURACAO_ALTERADA", entidade = "QUESTIONARIO",
            resumo = "Alterou os campos da página de inscrição.")
    public ConfiguracaoResponse esconderCampos(UUID questionarioId, CamposOcultosRequest r) {
        Questionario q = paraAlterar(questionarioId, r.versao());
        q.setCamposOcultos(CampoDaInscricao.escrever(
                r.camposOcultos().isEmpty() ? EnumSet.noneOf(CampoDaInscricao.class) : EnumSet.copyOf(r.camposOcultos())));
        q.subirLinkVersao();
        return resposta(gravar(q));
    }

    @Transactional
    @Auditar(acao = "INSCRICAO_LINK_RENOVADO", entidade = "QUESTIONARIO",
            resumo = "Gerou um novo link de inscrição; o anterior parou de valer.")
    public ConfiguracaoResponse novoLink(UUID questionarioId, NovoLinkRequest r) {
        Questionario q = paraAlterar(questionarioId, r == null ? null : r.versao());
        q.setCodigoPublico(CodigoDeInscricao.novo());
        q.subirLinkVersao();
        return resposta(gravar(q));
    }

    /**
     * Texto a gravar (ausente ou JSON {@code null} = nulo; quem chama separa o ausente). Não texto ou acima de 2000 caracteres é o
     * mesmo 400 {@code DADOS_INVALIDOS} que o {@code @Size} dava, sem repetir o valor.
     */
    private static String textoDaApresentacao(tools.jackson.databind.JsonNode valor) {
        if (valor == null || valor.isNull()) {
            return null;
        }
        if (!valor.isString() || valor.asString().length() > 2000) {
            throw new BadRequestException("O texto da página pode ter até 2000 caracteres.", "DADOS_INVALIDOS");
        }
        return Buscas.opcional(valor.asString());
    }

    /** UUID do responsável enviado (texto que não é UUID = 400 {@code DADOS_INVALIDOS}, sem repetir o valor). */
    private static UUID uuidDoResponsavel(tools.jackson.databind.JsonNode valor) {
        try {
            if (valor.isString()) return UUID.fromString(valor.asString());
        } catch (IllegalArgumentException e) {
            // cai no 400 abaixo
        }
        throw new BadRequestException("Responsável inválido.", "DADOS_INVALIDOS");
    }

    /** Trava a linha, exige formulário de inscrição (404 de outra consultoria pelo filtro de tenant) e confere a versão. */
    private Questionario paraAlterar(UUID id, Long versao) {
        Questionario q = questionarios.buscarParaAlterar(id)
                .orElseThrow(() -> new NaoEncontradoException("Questionário não encontrado."));
        if (q.getFinalidade() != Finalidade.INSCRICAO) {
            throw new ConflictException("Só o formulário de inscrição tem link público.", "LINK_SO_DA_INSCRICAO");
        }
        if (!Objects.equals(versao, q.getLinkVersao())) {
            throw conflito();
        }
        return q;
    }

    private Questionario gravar(Questionario q) {
        try {
            return questionarios.saveAndFlush(q);
        } catch (DataIntegrityViolationException colisao) {
            // Código já usado (chave única global, praticamente impossível com 144 bits) ou CHECK do link.
            throw conflito();
        }
    }

    private ConfiguracaoResponse resposta(Questionario q) {
        boolean inscricao = q.getFinalidade() == Finalidade.INSCRICAO;
        String codigo = inscricao ? q.getCodigoPublico() : null;
        return new ConfiguracaoResponse(q.isLinkPublicoAberto(), codigo, codigo == null ? null : appUrl + "/inscricao/" + codigo,
                q.getResponsavelPadraoId(), q.getTextoApresentacao(), List.copyOf(CampoDaInscricao.ler(q.getCamposOcultos())),
                q.getLinkVersao(), q.isMostrarPrecoDosPlanos(), perguntarPlano.doLink(q.getId()).orElse(true));
    }

    private LinkDeInscricaoResponse linkResponse(Questionario q, boolean perguntaPlano) {
        String codigo = q.getCodigoPublico();
        return new LinkDeInscricaoResponse(q.getId(), q.getNome(), q.isPadrao(), q.isLinkPublicoAberto(), codigo,
                codigo == null ? null : appUrl + "/inscricao/" + codigo, q.getResponsavelPadraoId(),
                q.getProximoQuestionarioId(), q.getTextoApresentacao(),
                List.copyOf(CampoDaInscricao.ler(q.getCamposOcultos())), q.getLinkVersao(), q.isMostrarPrecoDosPlanos(),
                perguntaPlano);
    }

    private String nomeDisponivel(String base) {
        for (int n = 1; ; n++) {
            String sufixo = n == 1 ? "" : " " + n;
            String truncado = base.length() + sufixo.length() > NOME_MAXIMO
                    ? base.substring(0, NOME_MAXIMO - sufixo.length()) : base;
            String candidato = truncado + sufixo;
            if (!questionarios.existsByNomeIgnoreCaseAndArquivadoFalse(candidato)) {
                return candidato;
            }
        }
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou o link de inscrição. Recarregue para ver a versão atual.",
                "CONFLITO_EDICAO");
    }
}
