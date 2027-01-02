package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.fotos.FotoException;
import br.com.treinos.api.fotos.JpegSemMetadados;
import br.com.treinos.api.posts.DocumentoDoPost.Estilo;
import br.com.treinos.api.posts.PostDtos.Alerta;
import br.com.treinos.api.posts.PostDtos.Geracao;
import br.com.treinos.api.posts.PostDtos.PostRequest;
import br.com.treinos.api.posts.PostDtos.PostResponse;
import br.com.treinos.api.posts.PostDtos.PostResumo;
import br.com.treinos.api.posts.PostDtos.Situacao;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Rascunhos de post da consultoria e as imagens deles ({@code POST_ALTERAR}, conferida na rota). Post de outra consultoria some
 * pelo filtro do tenant (404). Salvar e apagar levam a {@code versao} (409 {@code CONFLITO_EDICAO}). Nada aqui publica em rede
 * social. A auditoria leva um resumo fixo, nunca o texto do post.
 */
@Service
public class PostsService {

    static final int POSTS = 100;
    static final int IMAGENS_POR_POST = 30;
    static final int IMAGENS_POR_DIA = 100;
    static final int IMAGENS_POR_CONSULTORIA = 300;
    static final int BYTES_DA_IMAGEM = 700_000;
    static final int LADO_DA_IMAGEM = 1920;
    private static final Duration ATE_APAGAR = Duration.ofDays(1);
    private static final String ENTIDADE = "POST_EDITORIAL";

    private final PostEditorialRepository posts;
    private final PostImagemRepository imagens;
    private final ConsultoriaRepository consultorias;
    private final LimiteTentativas limite;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final CreditosDoAgente creditos;
    private final FeedbackEmPostService feedback;

    public PostsService(PostEditorialRepository posts, PostImagemRepository imagens, ConsultoriaRepository consultorias,
                        LimiteTentativas limite, Auditoria auditoria, JsonMapper json, CreditosDoAgente creditos,
                        FeedbackEmPostService feedback) {
        this.feedback = feedback;
        this.posts = posts;
        this.imagens = imagens;
        this.consultorias = consultorias;
        this.limite = limite;
        this.auditoria = auditoria;
        this.json = json;
        this.creditos = creditos;
    }

    /** O estilo em que os posts novos da consultoria começam; os que já existem não mudam. O "Post de texto" não entra. */
    @Transactional
    public void definirEstiloPadrao(String estilo) {
        if (Arrays.stream(Estilo.values()).noneMatch(e -> e != Estilo.TEXTO && e.name().equals(estilo))) {
            throw new ValidacaoException("Escolha um dos estilos.", "POST_INVALIDO",
                    List.of(new ApiError.FieldError("estilo", "Escolha um dos estilos.")));
        }
        Consultoria consultoria = consultorias.findById(TenantContext.get())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
        if (!consultoria.getEstiloDosPosts().equals(estilo)) {
            consultoria.definirEstiloDosPosts(estilo);
            auditoria.registrarEvento("CONSULTORIA_ESTILO_DOS_POSTS_ALTERADO", "CONSULTORIA", consultoria.getId(),
                    "Alterou o estilo padrão dos posts.");
        }
    }

    /** Do mais recente para o mais antigo. Cabe numa resposta: o teto é {@link #POSTS}. */
    @Transactional(readOnly = true)
    public List<PostResumo> listar() {
        return posts.todos().stream().map(p -> {
            DocumentoDoPost d = documento(p);
            return new PostResumo(p.getId(), p.getTitulo(), d.paginas().size(),
                    feedback.visivel(d.comPaginas(d.paginas().subList(0, 1))), p.getAtualizadoEm(), p.getVersao());
        }).toList();
    }

    /** A leitura encerra a geração que morreu sem ninguém fechar: devolve a reserva e o conteúdo que o post tinha. */
    @Transactional
    public PostResponse buscar(UUID id) {
        if (posts.geracaoParada(id, Situacao.GERANDO, PostEditorial.limiteDeVida())) {
            PostEditorial post = travado(id);
            if (post.morta()) {
                fechar(post, Situacao.FALHOU, "POST_IA_FALHOU", true);
                posts.flush();
            }
            return resposta(post);
        }
        return resposta(posts.findById(id).orElseThrow(PostsService::naoEncontrado));
    }

    /** Trava a consultoria: dois pedidos juntos não passam do teto. */
    @Transactional
    public PostResponse criar(PostRequest r) {
        ValidacaoDoPost.Valido v = comJson(ValidacaoDoPost.validar(r));
        conferirImagens(v.documento(), Set.of());
        Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Consultoria não encontrada."));
        // Depois da trava: a anonimização a segura enquanto varre os posts, e um post novo não pode escapar dela.
        feedback.exigirAutorizado(v.documento());
        feedback.exigirConferencia(v.documento(), Set.of(), r.trechoConferido());
        if (posts.count() >= POSTS) {
            throw new ConflictException("A consultoria pode guardar até " + POSTS + " posts. Apague um antes.", "POSTS_LIMITE");
        }
        PostEditorial post = posts.saveAndFlush(new PostEditorial(v));
        auditoria.registrarEvento("POST_EDITORIAL_CRIADO", ENTIDADE, post.getId(), "Criou um post.");
        return resposta(post);
    }

    /** Ordem das recusas: 404, 409 de geração em andamento, 409 de versão, 422. */
    @Transactional
    public PostResponse alterar(UUID id, PostRequest r) {
        // Consultoria antes do post, na ordem da anonimização (que segura a consultoria e depois trava os posts).
        Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Consultoria não encontrada."));
        PostEditorial post = travado(id);
        exigirParado(post);
        exigirVersao(post, r.versao());
        DocumentoDoPost salvo = documento(post);
        ValidacaoDoPost.Valido v = comJson(ValidacaoDoPost.validar(r, salvo.paginas()));
        feedback.exigirAutorizado(v.documento());
        feedback.exigirLeitura(salvo);
        feedback.exigirConferencia(v.documento(), FeedbackEmPostService.origens(salvo), r.trechoConferido());
        manterSeMorreu(post);
        Set<UUID> usadas = conferirImagens(v.documento(), new HashSet<>(imagens.idsDoPost(id)));
        post.alterar(v);
        posts.saveAndFlush(post);
        // "not in ()" não é SQL válido: um id que nenhuma imagem tem faz o papel da lista vazia.
        imagens.apagarSemUso(id, usadas.isEmpty() ? Set.of(id) : usadas, Instant.now().minus(ATE_APAGAR));
        auditoria.registrarEvento("POST_EDITORIAL_ALTERADO", ENTIDADE, id, "Alterou um post.");
        return resposta(post);
    }

    @Transactional
    public void excluir(UUID id, Long versao) {
        PostEditorial post = travado(id);
        exigirVersao(post, versao);
        posts.delete(post);
        posts.flush();
        auditoria.registrarEvento("POST_EDITORIAL_EXCLUIDO", ENTIDADE, id, "Excluiu um post.");
    }

    /** "Conferi": libera o download do texto da IA. Recusa enquanto houver número sem fonte. Não muda a versão. */
    @Transactional
    public PostResponse revisar(UsuarioAutenticado eu, UUID id, Long versao) {
        if (eu.suporte()) {
            throw new AccessDeniedException("A revisão é de quem publica o post.");
        }
        PostEditorial post = travado(id);
        exigirParado(post);
        exigirVersao(post, versao);
        manterSeMorreu(post);
        if (post.isEscritoPorIa()) {
            if (alertas(post).stream().anyMatch(Alerta::bloqueia)) {
                throw PostException.numeroSemFonte();
            }
            post.revisar(eu.usuarioId());
            auditoria.registrarEvento("POST_EDITORIAL_REVISADO", ENTIDADE, id, "Conferiu o texto da IA de um post.");
        }
        return resposta(post);
    }

    List<Alerta> alertas(PostEditorial post) {
        return alertas(post, documento(post));
    }

    private List<Alerta> alertas(PostEditorial post, DocumentoDoPost d) {
        return post.isEscritoPorIa() ? RevisaoDoPost.alertas(d, post.getLegenda(), textosDaIa(post)) : List.of();
    }

    void exigirLeitura(PostEditorial post) {
        feedback.exigirLeitura(documento(post));
    }

    /** Salvar ou conferir o que está na tela decide pelo que está nela: a geração morta fecha sem desfazer nada. */
    private void manterSeMorreu(PostEditorial post) {
        if (post.morta()) {
            fechar(post, Situacao.FALHOU, "POST_IA_FALHOU", false);
        }
    }

    /**
     * Encerra, com o post travado, a geração que não deu certo e devolve a reserva. Com {@code restaurar}, o post que já tinha
     * conteúdo volta a ele; o que estava em branco fica com as páginas que chegaram.
     */
    void fechar(PostEditorial post, Situacao situacao, String codigo, boolean restaurar) {
        EstadoDaGeracao e = estado(post);
        EstadoDaGeracao.Anterior a = restaurar && e.prontas() > 0 ? e.anterior() : null;
        if (a != null) {
            DocumentoDoPost d = documento(post);
            post.restaurar(json.writeValueAsString(new DocumentoDoPost(d.estilo(), d.formato(), d.fonte(), d.cores(), d.comMarca(),
                    d.tamanhoDaMarca(), d.autor(), a.hashtags(), a.paginas())), a);
        }
        if (e.reserva() != null) {
            creditos.devolverReserva(e.reserva());
        }
        post.andamento(situacao, json.writeValueAsString(e.encerrada(a == null ? e.prontas() : 0, codigo)));
    }

    EstadoDaGeracao estado(PostEditorial post) {
        return json.readValue(post.getGeracao(), EstadoDaGeracao.class);
    }

    /** O que a IA escreveu com número, como ela escreveu. */
    Set<String> textosDaIa(PostEditorial post) {
        return post.getTextosDaIa() == null ? new LinkedHashSet<>()
                : new LinkedHashSet<>(Arrays.asList(json.readValue(post.getTextosDaIa(), String[].class)));
    }

    /** Guarda a imagem no post; ela só aparece quando o rascunho salvo apontar para ela. */
    @Transactional
    public UUID enviarImagem(UUID id, byte[] recebido) {
        // Consultoria antes do post (ordem da anonimização); ela também impede que envios juntos passem do teto.
        Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Consultoria não encontrada."));
        Exigir.existe(posts.buscarParaAlterar(id), PostsService::naoEncontrado);
        byte[] jpeg = limpar(recebido);
        if (imagens.idsDoPost(id).size() >= IMAGENS_POR_POST) {
            throw PostException.imagensDemais(IMAGENS_POR_POST);
        }
        if (imagens.count() >= IMAGENS_POR_CONSULTORIA) {
            throw PostException.imagensDaConsultoria(IMAGENS_POR_CONSULTORIA);
        }
        if (!limite.imagemDePostCabe(Objects.requireNonNull(TenantContext.get()), IMAGENS_POR_DIA)) {
            throw FotoException.limiteDoDia();
        }
        return imagens.saveAndFlush(new PostImagem(id, jpeg)).getId();
    }

    @Transactional(readOnly = true)
    public byte[] lerImagem(UUID id, UUID imagemId) {
        return imagens.doPost(id, imagemId).map(PostImagem::getJpeg)
                .orElseThrow(() -> new NaoEncontradoException("Imagem não encontrada."));
    }

    DocumentoDoPost documento(PostEditorial post) {
        return json.readValue(post.getDocumento(), DocumentoDoPost.class);
    }

    private ValidacaoDoPost.Valido comJson(ValidacaoDoPost.Valido v) {
        return v.comJson(json.writeValueAsString(v.documento()));
    }

    PostResponse resposta(PostEditorial p) {
        DocumentoDoPost d = documento(p);
        // O alerta leva o trecho: sai do mesmo documento que a pessoa pode ver.
        DocumentoDoPost visivel = feedback.visivel(d);
        List<Integer> escondidas = feedback.escondidas(d);
        return new PostResponse(p.getId(), p.getTitulo(), p.getObjetivo(), p.getPublico(), p.getLegenda(), visivel,
                p.getAtualizadoEm(), p.getVersao(), geracao(p), p.isEscritoPorIa(), p.getRevisadoEm(), alertas(p, visivel),
                escondidas.isEmpty() && feedback.semAutorizacao(d), escondidas);
    }

    private Geracao geracao(PostEditorial p) {
        Situacao situacao = p.situacao();
        if (situacao == null) {
            return null;
        }
        EstadoDaGeracao e = estado(p);
        // Morta no meio: a situação é falha e o motivo nunca foi gravado.
        String codigo = situacao != Situacao.FALHOU && situacao != Situacao.RECUSADA ? null
                : e.codigo() == null ? "POST_IA_FALHOU" : e.codigo();
        return new Geracao(situacao, p.getGeracaoChave(), e.pagina(), e.paginas(), e.prontas(), e.creditos(), codigo,
                codigo == null ? null : PostException.mensagemDaIa(codigo), e.forca());
    }

    private static void exigirParado(PostEditorial post) {
        if (post.situacao() == Situacao.GERANDO) {
            throw emAndamento();
        }
    }

    static ConflictException emAndamento() {
        return new ConflictException("A IA ainda está escrevendo este post. Espere terminar.", "POST_GERACAO_EM_ANDAMENTO");
    }

    /** Toda imagem usada é do próprio post: nem de outro, nem de outra consultoria. Devolve as usadas. */
    private static Set<UUID> conferirImagens(DocumentoDoPost d, Set<UUID> doPost) {
        Set<UUID> usadas = new HashSet<>();
        List<ApiError.FieldError> erros = new ArrayList<>();
        UUID doAutor = d.autor().imagemId();
        if (doAutor != null) {
            usadas.add(doAutor);
            if (!doPost.contains(doAutor)) {
                erros.add(new ApiError.FieldError("documento.autor.imagemId", "Envie a imagem de novo."));
            }
        }
        for (int i = 0; i < d.paginas().size(); i++) {
            UUID imagem = d.paginas().get(i).imagemId();
            if (imagem == null) {
                continue;
            }
            usadas.add(imagem);
            if (!doPost.contains(imagem)) {
                erros.add(new ApiError.FieldError("documento.paginas[" + i + "].imagemId", "Envie a imagem de novo."));
            }
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Uma das imagens não está mais no post.", "POST_INVALIDO", erros);
        }
        return usadas;
    }

    private PostEditorial travado(UUID id) {
        return posts.buscarParaAlterar(id).orElseThrow(PostsService::naoEncontrado);
    }

    static void exigirVersao(PostEditorial post, Long versao) {
        if (versao == null || !versao.equals(post.getVersao())) {
            throw new ConflictException("Este post foi alterado em outro aparelho ou por outra pessoa.", "CONFLITO_EDICAO");
        }
    }

    static NaoEncontradoException naoEncontrado() {
        return new NaoEncontradoException("Post não encontrado.");
    }

    private static byte[] limpar(byte[] recebido) {
        if (recebido == null || recebido.length == 0) {
            throw FotoException.invalida();
        }
        if (recebido.length > BYTES_DA_IMAGEM) {
            throw FotoException.grandeDemais();
        }
        byte[] jpeg;
        try {
            jpeg = JpegSemMetadados.limpar(recebido, LADO_DA_IMAGEM);
        } catch (IllegalArgumentException e) {
            throw FotoException.invalida();
        }
        // CMYK e varreduras demais custam caro (ou falham) só na hora de desenhar: recusa já no envio.
        if (JpegSemMetadados.componentes(jpeg) == 4 || JpegSemMetadados.varreduras(jpeg) > JpegSemMetadados.VARREDURAS_MAXIMAS) {
            throw FotoException.invalida();
        }
        return jpeg;
    }
}
