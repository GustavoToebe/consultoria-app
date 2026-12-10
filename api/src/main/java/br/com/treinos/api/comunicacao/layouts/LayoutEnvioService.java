package br.com.treinos.api.comunicacao.layouts;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.LayoutRequest;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.LayoutResponse;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.PreVisualizarLayoutRequest;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.PreVisualizarLayoutResponse;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.TagLayoutResponse;
import br.com.treinos.api.comunicacao.tags.CatalogoDeTags;
import br.com.treinos.api.comunicacao.tags.ContextoDeEnvio;
import br.com.treinos.api.comunicacao.tags.RenderizadorDeTags;
import br.com.treinos.api.comunicacao.tags.SanitizadorHtmlRico;
import br.com.treinos.api.comunicacao.tags.TipoEnvio;
import br.com.treinos.api.comunicacao.tags.TipoLayout;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import br.com.treinos.api.whatsapp.WhatsAppConexaoService;
import br.com.treinos.api.whatsapp.WhatsAppDtos.CatalogoMetaResponse;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Layouts de comunicação da consultoria (WhatsApp, WhatsApp Oficial, E-mail e Impressão).
 * Validação rigorosa sem repetir conteúdo do usuário em erros ou logs; auditoria com frases fixas.
 */
@Service
public class LayoutEnvioService {

    static final int NOME_MAXIMO = 120;
    static final int ASSUNTO_MAXIMO = 200;
    static final int CONTEUDO_WHATSAPP_MAXIMO = 4_096;
    static final int CONTEUDO_LONGO_MAXIMO = 50_000;
    /** Teto do texto bruto antes de sanitizar ou renderizar: folga para a marcação que o sanitizador tira. */
    static final int CONTEUDO_BRUTO_MAXIMO = 2 * CONTEUDO_LONGO_MAXIMO;
    static final int TAGS_NA_MENSAGEM = 10;
    private static final String MENSAGEM_CONTEUDO_LONGO = "O conteúdo pode ter até 50.000 caracteres.";

    private static final Pattern NOME_MODELO_META = Pattern.compile("^[a-z0-9_]{1,512}$");
    private static final Pattern IDIOMA_MODELO_META = Pattern.compile("^[a-z]{2,3}(_[A-Z]{2})?$");
    private static final Pattern PLACEHOLDER_META = Pattern.compile("\\{\\{([1-9][0-9]*)\\}\\}");

    private final LayoutEnvioRepository layouts;
    private final ConsultoriaRepository consultorias;
    private final WhatsAppConexaoService whatsAppConexaoService;
    private final Auditoria auditoria;
    private final JsonMapper json = new JsonMapper();

    public LayoutEnvioService(LayoutEnvioRepository layouts, ConsultoriaRepository consultorias,
                              WhatsAppConexaoService whatsAppConexaoService, Auditoria auditoria) {
        this.layouts = layouts;
        this.consultorias = consultorias;
        this.whatsAppConexaoService = whatsAppConexaoService;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public List<LayoutResponse> listar(TipoLayout tipoLayout, TipoEnvio tipoEnvio, Boolean ativo, String busca) {
        String termo = busca == null ? "" : busca.trim().toLowerCase(Locale.ROOT);
        return layouts.listarTodos().stream()
                .filter(l -> tipoLayout == null || l.getTipoLayout() == tipoLayout)
                .filter(l -> tipoEnvio == null || l.getTipoEnvio() == tipoEnvio)
                .filter(l -> ativo == null || l.isAtivo() == ativo)
                .filter(l -> termo.isEmpty() || l.getNome().toLowerCase(Locale.ROOT).contains(termo))
                .map(this::resposta)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<LayoutResponse> listarAtivos(TipoLayout tipoLayout, TipoEnvio tipoEnvio) {
        return layouts.listarAtivos().stream()
                .filter(l -> tipoLayout == null || l.getTipoLayout() == tipoLayout)
                .filter(l -> tipoEnvio == null || l.getTipoEnvio() == tipoEnvio)
                .map(this::resposta)
                .toList();
    }

    @Transactional(readOnly = true)
    public LayoutResponse obterPorId(UUID id) {
        return resposta(layouts.findById(id).orElseThrow(LayoutEnvioService::naoEncontrado));
    }

    @Transactional
    public LayoutResponse criar(LayoutRequest r) {
        if (r != null && r.tipoEnvio() == TipoEnvio.WHATSAPP_OFICIAL) {
            AcessoAtual.exigir("WHATSAPP_ALTERAR");
        }
        DadosValidados d = validar(r);
        if (layouts.existsByNomeIgnoreCase(d.nome())) {
            throw nomeEmUso();
        }
        Instant agora = agora();
        if (d.padrao() && d.ativo()) {
            desmarcarPadraoAnterior(d.tipoLayout(), d.tipoEnvio(), null, agora);
        }
        LayoutEnvio novo = new LayoutEnvio(
                d.nome(), d.tipoLayout(), d.tipoEnvio(), d.assunto(), d.conteudo(),
                d.metaModeloNome(), d.metaModeloIdioma(), serializarVariaveis(d.metaVariaveis()),
                d.ativo(), d.padrao(), agora);
        try {
            novo = layouts.saveAndFlush(novo);
        } catch (DataIntegrityViolationException e) {
            throw traduzir(e);
        }
        auditoria.registrarEvento("LAYOUT_CRIADO", "LAYOUT_ENVIO", novo.getId(), "Criou um layout de comunicação.");
        return resposta(novo);
    }

    @Transactional
    public LayoutResponse atualizar(UUID id, LayoutRequest r) {
        LayoutEnvio existente = layouts.findById(id).orElseThrow(LayoutEnvioService::naoEncontrado);
        if (existente.getTipoEnvio() == TipoEnvio.WHATSAPP_OFICIAL
                || (r != null && r.tipoEnvio() == TipoEnvio.WHATSAPP_OFICIAL)) {
            AcessoAtual.exigir("WHATSAPP_ALTERAR");
        }
        DadosValidados d = validar(r);
        if (r.versao() == null || !r.versao().equals(existente.getVersao())) {
            throw conflitoDeEdicao();
        }
        if (layouts.existsByNomeIgnoreCaseAndIdNot(d.nome(), id)) {
            throw nomeEmUso();
        }
        Instant agora = agora();
        if (d.padrao() && d.ativo()) {
            desmarcarPadraoAnterior(d.tipoLayout(), d.tipoEnvio(), id, agora);
        }
        boolean mudou = existente.alterar(
                d.nome(), d.tipoLayout(), d.tipoEnvio(), d.assunto(), d.conteudo(),
                d.metaModeloNome(), d.metaModeloIdioma(), serializarVariaveis(d.metaVariaveis()),
                d.ativo(), d.padrao(), agora);
        try {
            existente = layouts.saveAndFlush(existente);
        } catch (DataIntegrityViolationException e) {
            throw traduzir(e);
        } catch (ObjectOptimisticLockingFailureException e) {
            throw conflitoDeEdicao();
        }
        if (mudou) {
            auditoria.registrarEvento("LAYOUT_ALTERADO", "LAYOUT_ENVIO", existente.getId(),
                    "Alterou um layout de comunicação.");
        }
        return resposta(existente);
    }

    @Transactional
    public LayoutResponse definirPadrao(UUID id, Long versao) {
        LayoutEnvio existente = layouts.findById(id).orElseThrow(LayoutEnvioService::naoEncontrado);
        if (existente.getTipoEnvio() == TipoEnvio.WHATSAPP_OFICIAL) {
            AcessoAtual.exigir("WHATSAPP_ALTERAR");
        }
        if (versao != null && !versao.equals(existente.getVersao())) {
            throw conflitoDeEdicao();
        }
        if (!existente.isAtivo()) {
            throw new ValidacaoException("Confira o layout de comunicação.", "LAYOUT_INVALIDO",
                    List.of(new ApiError.FieldError("ativo", "Ative o layout antes de defini-lo como padrão.")));
        }
        if (!existente.isPadrao()) {
            Instant agora = agora();
            desmarcarPadraoAnterior(existente.getTipoLayout(), existente.getTipoEnvio(), id, agora);
            existente.definirPadrao(true, agora);
            try {
                existente = layouts.saveAndFlush(existente);
            } catch (DataIntegrityViolationException e) {
                throw traduzir(e);
            } catch (ObjectOptimisticLockingFailureException e) {
                throw conflitoDeEdicao();
            }
            auditoria.registrarEvento("LAYOUT_ALTERADO", "LAYOUT_ENVIO", existente.getId(),
                    "Definiu um layout de comunicação como padrão.");
        }
        return resposta(existente);
    }

    @Transactional
    public void excluir(UUID id, Long versao) {
        LayoutEnvio existente = layouts.findById(id).orElseThrow(LayoutEnvioService::naoEncontrado);
        if (existente.getTipoEnvio() == TipoEnvio.WHATSAPP_OFICIAL) {
            AcessoAtual.exigir("WHATSAPP_ALTERAR");
        }
        if (versao != null && !versao.equals(existente.getVersao())) {
            throw conflitoDeEdicao();
        }
        try {
            layouts.delete(existente);
            layouts.flush();
        } catch (ObjectOptimisticLockingFailureException e) {
            throw conflitoDeEdicao();
        }
        auditoria.registrarEvento("LAYOUT_EXCLUIDO", "LAYOUT_ENVIO", id, "Excluiu um layout de comunicação.");
    }

    public List<TagLayoutResponse> tags(TipoLayout tipoLayout) {
        if (tipoLayout == null) {
            throw new ValidacaoException("Confira o layout de comunicação.", "LAYOUT_INVALIDO",
                    List.of(new ApiError.FieldError("tipoLayout", "Informe o tipo de layout.")));
        }
        return CatalogoDeTags.tagsDo(tipoLayout).stream()
                .map(t -> new TagLayoutResponse(t.codigo(), t.descricao()))
                .toList();
    }

    @Transactional(readOnly = true)
    public PreVisualizarLayoutResponse preVisualizar(PreVisualizarLayoutRequest r) {
        List<ApiError.FieldError> problemas = new ArrayList<>();
        if (r == null || r.tipoLayout() == null) {
            problemas.add(new ApiError.FieldError("tipoLayout", "Informe o tipo de layout."));
        }
        if (r == null || r.tipoEnvio() == null) {
            problemas.add(new ApiError.FieldError("tipoEnvio", "Informe o canal de envio."));
        }
        if (r != null && brutoGrandeDemais(r.conteudo())) {
            problemas.add(new ApiError.FieldError("conteudo", MENSAGEM_CONTEUDO_LONGO));
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira os dados da pré-visualização.", "LAYOUT_INVALIDO", problemas);
        }
        ContextoDeEnvio ctx = contextoDeExemplo();
        String conteudoBruto = r.conteudo() == null ? "" : r.conteudo();
        return switch (r.tipoEnvio()) {
            case WHATSAPP -> new PreVisualizarLayoutResponse(null,
                    RenderizadorDeTags.renderizar(conteudoBruto, TipoEnvio.WHATSAPP, ctx));
            case EMAIL -> {
                String assuntoBruto = Buscas.opcional(r.assunto());
                String assuntoRenderizado = assuntoBruto == null ? null
                        : RenderizadorDeTags.renderizar(assuntoBruto, TipoEnvio.WHATSAPP, ctx);
                String htmlSanitizado = SanitizadorHtmlRico.sanitizar(conteudoBruto, true);
                String htmlRenderizado = RenderizadorDeTags.renderizar(htmlSanitizado, TipoEnvio.EMAIL, ctx);
                yield new PreVisualizarLayoutResponse(assuntoRenderizado, htmlRenderizado);
            }
            case IMPRESSAO -> {
                String htmlSanitizado = SanitizadorHtmlRico.sanitizar(conteudoBruto, false);
                String htmlRenderizado = RenderizadorDeTags.renderizar(htmlSanitizado, TipoEnvio.IMPRESSAO, ctx);
                yield new PreVisualizarLayoutResponse(null, htmlRenderizado);
            }
            case WHATSAPP_OFICIAL -> {
                String comVariaveis = substituirPlaceholdersMeta(conteudoBruto, r.metaVariaveis(), ctx);
                String renderizado = RenderizadorDeTags.renderizar(comVariaveis, TipoEnvio.WHATSAPP_OFICIAL, ctx);
                yield new PreVisualizarLayoutResponse(null, renderizado);
            }
        };
    }

    /** Catálogo de templates aprovados na Meta Cloud API: sempre fora de transação. */
    public CatalogoMetaResponse templatesWhatsAppOficial() {
        AcessoAtual.exigir("WHATSAPP_ALTERAR");
        return whatsAppConexaoService.catalogoTemplatesAprovados();
    }

    // ---- Helpers privados ----

    private void desmarcarPadraoAnterior(TipoLayout tipoLayout, TipoEnvio tipoEnvio, UUID ignorarId, Instant agora) {
        layouts.findByTipoLayoutAndTipoEnvioAndPadraoTrue(tipoLayout, tipoEnvio).ifPresent(anterior -> {
            if (!anterior.getId().equals(ignorarId)) {
                anterior.definirPadrao(false, agora);
                layouts.saveAndFlush(anterior);
            }
        });
    }

    private ContextoDeEnvio contextoDeExemplo() {
        UUID consultoriaId = TenantContext.get();
        Consultoria consultoria = consultoriaId == null ? null : consultorias.findById(consultoriaId).orElse(null);
        return ContextoDeEnvio.exemplo(
                consultoria == null ? null : consultoria.getNome(),
                consultoria == null ? null : consultoria.getWhatsapp(),
                consultoria == null ? null : consultoria.getEmailResponderPara());
    }

    private static String substituirPlaceholdersMeta(String corpo, List<String> variaveis, ContextoDeEnvio ctx) {
        if (corpo == null || corpo.isEmpty() || variaveis == null || variaveis.isEmpty()) {
            return corpo == null ? "" : corpo;
        }
        Matcher m = PLACEHOLDER_META.matcher(corpo);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            int indice;
            try {
                indice = Integer.parseInt(m.group(1));
            } catch (NumberFormatException e) {
                m.appendReplacement(sb, Matcher.quoteReplacement(m.group()));
                continue;
            }
            String substituicao = m.group();
            if (indice >= 1 && indice <= variaveis.size()) {
                String tag = variaveis.get(indice - 1);
                if (tag != null && !tag.isBlank()) {
                    String valor = RenderizadorDeTags.valorDaTag(tag.trim(), ctx);
                    substituicao = valor == null ? "" : valor;
                }
            }
            m.appendReplacement(sb, Matcher.quoteReplacement(substituicao));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    private record DadosValidados(String nome, TipoLayout tipoLayout, TipoEnvio tipoEnvio, String assunto,
                                  String conteudo, String metaModeloNome, String metaModeloIdioma,
                                  List<String> metaVariaveis, boolean ativo, boolean padrao) {
        @Override
        public String toString() {
            return "DadosValidados[...]";
        }
    }

    private static DadosValidados validar(LayoutRequest r) {
        List<ApiError.FieldError> problemas = new ArrayList<>();
        if (r == null) {
            throw new ValidacaoException("Confira o layout de comunicação.", "LAYOUT_INVALIDO",
                    List.of(new ApiError.FieldError("nome", "Informe os dados do layout.")));
        }
        String nome = r.nome() == null ? "" : r.nome().strip();
        if (nome.isEmpty()) {
            problemas.add(new ApiError.FieldError("nome", "Informe o nome do layout."));
        } else if (nome.length() > NOME_MAXIMO) {
            problemas.add(new ApiError.FieldError("nome", "O nome pode ter até " + NOME_MAXIMO + " caracteres."));
        }
        TipoLayout tipoLayout = r.tipoLayout();
        if (tipoLayout == null) {
            problemas.add(new ApiError.FieldError("tipoLayout", "Informe o tipo de layout."));
        }
        TipoEnvio tipoEnvio = r.tipoEnvio();
        if (tipoEnvio == null) {
            problemas.add(new ApiError.FieldError("tipoEnvio", "Informe o canal de envio."));
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira o layout de comunicação.", "LAYOUT_INVALIDO", problemas);
        }

        String assunto = null;
        String conteudo = "";
        String metaModeloNome = null;
        String metaModeloIdioma = null;
        List<String> metaVariaveis = null;

        switch (tipoEnvio) {
            case WHATSAPP -> {
                conteudo = r.conteudo() == null ? "" : r.conteudo().strip();
                if (conteudo.isEmpty()) {
                    problemas.add(new ApiError.FieldError("conteudo", "Escreva o conteúdo da mensagem."));
                } else if (conteudo.length() > CONTEUDO_WHATSAPP_MAXIMO) {
                    problemas.add(new ApiError.FieldError("conteudo",
                            "O conteúdo pode ter até 4.096 caracteres."));
                } else {
                    var desconhecidas = RenderizadorDeTags.tagsDesconhecidas(conteudo, tipoLayout);
                    if (!desconhecidas.isEmpty()) {
                        problemas.add(new ApiError.FieldError("conteudo",
                                mensagemTagsDesconhecidas("neste tipo", desconhecidas)));
                    }
                }
            }
            case EMAIL -> {
                assunto = Buscas.opcional(r.assunto());
                if (assunto != null) {
                    if (assunto.length() > ASSUNTO_MAXIMO) {
                        problemas.add(new ApiError.FieldError("assunto",
                                "O assunto pode ter até " + ASSUNTO_MAXIMO + " caracteres."));
                    } else {
                        var desconhecidasAssunto = RenderizadorDeTags.tagsDesconhecidas(assunto, tipoLayout);
                        if (!desconhecidasAssunto.isEmpty()) {
                            problemas.add(new ApiError.FieldError("assunto",
                                    mensagemTagsDesconhecidas("no assunto", desconhecidasAssunto)));
                        }
                    }
                }
                boolean brutoGrande = brutoGrandeDemais(r.conteudo());
                conteudo = brutoGrande ? "" : SanitizadorHtmlRico.sanitizar(r.conteudo(), true);
                if (brutoGrande) {
                    problemas.add(new ApiError.FieldError("conteudo", MENSAGEM_CONTEUDO_LONGO));
                } else if (conteudo.isBlank()) {
                    problemas.add(new ApiError.FieldError("conteudo", "Escreva o conteúdo do e-mail."));
                } else if (conteudo.length() > CONTEUDO_LONGO_MAXIMO) {
                    problemas.add(new ApiError.FieldError("conteudo",
                            "O conteúdo pode ter até 50.000 caracteres."));
                } else {
                    var desconhecidas = RenderizadorDeTags.tagsDesconhecidas(conteudo, tipoLayout);
                    if (!desconhecidas.isEmpty()) {
                        problemas.add(new ApiError.FieldError("conteudo",
                                mensagemTagsDesconhecidas("neste tipo", desconhecidas)));
                    }
                }
            }
            case IMPRESSAO -> {
                boolean brutoGrande = brutoGrandeDemais(r.conteudo());
                conteudo = brutoGrande ? "" : SanitizadorHtmlRico.sanitizar(r.conteudo(), false);
                if (brutoGrande) {
                    problemas.add(new ApiError.FieldError("conteudo", MENSAGEM_CONTEUDO_LONGO));
                } else if (conteudo.isBlank()) {
                    problemas.add(new ApiError.FieldError("conteudo", "Escreva o conteúdo do documento."));
                } else if (conteudo.length() > CONTEUDO_LONGO_MAXIMO) {
                    problemas.add(new ApiError.FieldError("conteudo",
                            "O conteúdo pode ter até 50.000 caracteres."));
                } else {
                    var desconhecidas = RenderizadorDeTags.tagsDesconhecidas(conteudo, tipoLayout);
                    if (!desconhecidas.isEmpty()) {
                        problemas.add(new ApiError.FieldError("conteudo",
                                mensagemTagsDesconhecidas("neste tipo", desconhecidas)));
                    }
                }
            }
            case WHATSAPP_OFICIAL -> {
                metaModeloNome = r.metaModeloNome() == null ? "" : r.metaModeloNome().trim();
                if (!NOME_MODELO_META.matcher(metaModeloNome).matches()) {
                    problemas.add(new ApiError.FieldError("metaModeloNome",
                            "Use o nome do modelo como está na Meta: minúsculas, números e sublinhado."));
                }
                metaModeloIdioma = r.metaModeloIdioma() == null ? "" : r.metaModeloIdioma().trim();
                if (!IDIOMA_MODELO_META.matcher(metaModeloIdioma).matches()) {
                    problemas.add(new ApiError.FieldError("metaModeloIdioma",
                            "Use o código do idioma do modelo, como pt_BR."));
                }
                if (r.metaVariaveis() == null) {
                    problemas.add(new ApiError.FieldError("metaVariaveis",
                            "Informe a lista de variáveis do modelo."));
                } else {
                    Set<String> permitidas = CatalogoDeTags.tagsDo(tipoLayout).stream()
                            .map(CatalogoDeTags.Tag::codigo)
                            .collect(Collectors.toSet());
                    List<String> limpas = new ArrayList<>(r.metaVariaveis().size());
                    boolean invalida = false;
                    for (String v : r.metaVariaveis()) {
                        String tag = CatalogoDeTags.normalizarCodigo(v);
                        if (!permitidas.contains(tag)) {
                            invalida = true;
                            break;
                        }
                        limpas.add(tag);
                    }
                    if (invalida) {
                        problemas.add(new ApiError.FieldError("metaVariaveis",
                                "Selecione apenas tags permitidas para este tipo de layout."));
                    } else {
                        metaVariaveis = limpas;
                    }
                }
                conteudo = r.conteudo() == null ? "" : r.conteudo();
                if (conteudo.length() > CONTEUDO_LONGO_MAXIMO) {
                    problemas.add(new ApiError.FieldError("conteudo",
                            "A prévia pode ter até 50.000 caracteres."));
                }
            }
        }

        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira o layout de comunicação.", "LAYOUT_INVALIDO", problemas);
        }
        boolean ativo = r.ativo();
        boolean padrao = ativo && r.padrao();
        return new DadosValidados(nome, tipoLayout, tipoEnvio, assunto, conteudo, metaModeloNome, metaModeloIdioma,
                metaVariaveis, ativo, padrao);
    }

    /** Recusa antes de sanitizar: o custo do sanitizador cresce com o texto bruto, não com o que sobra dele. */
    private static boolean brutoGrandeDemais(String bruto) {
        return bruto != null && bruto.length() > CONTEUDO_BRUTO_MAXIMO;
    }

    /**
     * Diz quais tags (a mesma frase do editor do app): o padrão da tag só deixa passar {@code #[A-Z0-9_.]#}, então o que volta é
     * código de tag, nunca outro trecho do texto. Até {@value #TAGS_NA_MENSAGEM} na frase, o resto vira contagem.
     */
    private static String mensagemTagsDesconhecidas(String onde, List<String> tags) {
        String lista = String.join(", ", tags.subList(0, Math.min(tags.size(), TAGS_NA_MENSAGEM)));
        int resto = tags.size() - TAGS_NA_MENSAGEM;
        return "Tags não permitidas " + onde + ": " + lista + (resto > 0 ? " e mais " + resto : "") + ".";
    }

    private String serializarVariaveis(List<String> variaveis) {
        if (variaveis == null) {
            return null;
        }
        return json.writeValueAsString(variaveis);
    }

    private List<String> desserializarVariaveis(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        JsonNode node = json.readTree(raw);
        if (!node.isArray()) {
            return null;
        }
        List<String> lista = new ArrayList<>(node.size());
        for (JsonNode item : node) {
            lista.add(item.asString(""));
        }
        return lista;
    }

    private LayoutResponse resposta(LayoutEnvio l) {
        return new LayoutResponse(
                l.getId(), l.getNome(), l.getTipoLayout(), l.getTipoEnvio(), l.getAssunto(), l.getConteudo(),
                l.getMetaModeloNome(), l.getMetaModeloIdioma(), desserializarVariaveis(l.getMetaVariaveis()),
                l.isAtivo(), l.isPadrao(), l.getVersao(), l.getAtualizadoEm());
    }

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    private static RuntimeException traduzir(DataIntegrityViolationException e) {
        for (Throwable t = e; t != null; t = t.getCause()) {
            if (t instanceof org.hibernate.exception.ConstraintViolationException c) {
                String nome = c.getConstraintName();
                if ("ux_layout_envio_nome".equals(nome)) {
                    return nomeEmUso();
                }
                if ("ux_layout_envio_padrao".equals(nome)) {
                    return conflitoDeEdicao();
                }
            }
        }
        return e;
    }

    private static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException("Layout de comunicação não encontrado.");
    }

    private static ConflictException nomeEmUso() {
        return new ConflictException("Já existe um layout com este nome.", "LAYOUT_NOME_EM_USO");
    }

    private static ConflictException conflitoDeEdicao() {
        return new ConflictException(
                "Outra pessoa ou aba alterou este layout. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
    }
}
