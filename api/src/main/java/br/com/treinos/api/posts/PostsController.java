package br.com.treinos.api.posts;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.posts.PostDtos.EmAltaResponse;
import br.com.treinos.api.posts.PostDtos.EstiloPadraoRequest;
import br.com.treinos.api.posts.PostDtos.ImagemResponse;
import br.com.treinos.api.posts.PostDtos.PostRequest;
import br.com.treinos.api.posts.PostDtos.PostResponse;
import br.com.treinos.api.posts.PostDtos.PostResumo;
import br.com.treinos.api.posts.PostDtos.RevisarRequest;
import br.com.treinos.api.posts.PostDtos.TemasResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/** Editor de posts da consultoria: rascunhos, imagens e o arquivo para baixar. A escrita com IA é o {@link GeracaoDePostController}. */
@RestController
public class PostsController {

    private final PostsService posts;
    private final ExportacaoDePostService exportacao;
    private final TemasDoDia temas;
    private final EmAlta emAlta;

    private final FeedbackEmPostService feedback;

    public PostsController(PostsService posts, ExportacaoDePostService exportacao, TemasDoDia temas, EmAlta emAlta,
                           FeedbackEmPostService feedback) {
        this.feedback = feedback;
        this.emAlta = emAlta;
        this.posts = posts;
        this.exportacao = exportacao;
        this.temas = temas;
    }

    /** Para a revisão da atualização: dá para usar em um post o que este aluno escreveu? */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_ATUALIZACAO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping("/atualizacoes/{id}/feedback-em-post")
    public FeedbackEmPostService.NaAtualizacao feedbackDaAtualizacao(@PathVariable UUID id) {
        return feedback.daAtualizacao(id);
    }

    /** Fora do {@code @ExigeAgente}: com o assistente desligado ou a busca falhando, vêm os últimos guardados. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/temas")
    public TemasResponse temas() {
        return temas.ultimos();
    }

    /** Fora do {@code @ExigeAgente}, como os temas: o que já foi guardado continua à vista. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/em-alta")
    public EmAltaResponse emAlta() {
        return emAlta.ler();
    }

    /** "Usar este estilo em tudo". */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PutMapping("/posts/estilo-padrao")
    public ResponseEntity<Void> definirEstiloPadrao(@RequestBody EstiloPadraoRequest request) {
        posts.definirEstiloPadrao(request.estilo());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts")
    public List<PostResumo> listar() {
        return posts.listar();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts")
    public PostResponse criar(@RequestBody PostRequest request) {
        return posts.criar(request);
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/{id}")
    public PostResponse buscar(@PathVariable UUID id) {
        return posts.buscar(id);
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PutMapping("/posts/{id}")
    public PostResponse alterar(@PathVariable UUID id, @RequestBody PostRequest request) {
        return posts.alterar(id, request);
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @DeleteMapping("/posts/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID id, @RequestParam(required = false) Long versao) {
        posts.excluir(id, versao);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping(value = "/posts/{id}/imagens", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ImagemResponse enviarImagem(@PathVariable UUID id, @RequestPart("arquivo") MultipartFile arquivo) {
        try {
            return new ImagemResponse(posts.enviarImagem(id, arquivo.getBytes()));
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/{id}/imagens/{imagemId}")
    public ResponseEntity<byte[]> verImagem(@PathVariable UUID id, @PathVariable UUID imagemId) {
        return RespostaDeFoto.de(posts.lerImagem(id, imagemId));
    }

    /** Fora do {@code @ExigeAgente}: com o assistente desligado, o que já foi escrito ainda se confere e baixa. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/{id}/revisao")
    public PostResponse revisar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                @RequestBody RevisarRequest request) {
        return posts.revisar(eu, id, request.versao());
    }

    /** Sem {@code formato}, os três. POST porque desenha, conta no limite e audita. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/{id}/exportar")
    public ResponseEntity<byte[]> exportar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                           @RequestParam(required = false) FormatoDaArte formato) {
        ExportacaoDePostService.Arquivo arquivo = exportacao.exportar(eu, id, formato);
        return ResponseEntity.ok()
                .contentType(arquivo.nome().endsWith(".zip") ? MediaType.parseMediaType("application/zip") : MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + arquivo.nome() + "\"")
                .body(arquivo.bytes());
    }
}
