package br.com.treinos.api.posts;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** "Com a sua marca": vídeo e papel de parede animado. O pedido entra numa fila; a tela consulta a lista até ficar pronto. */
@RestController
public class VideosDaMarcaController {

    public record PedidoRequest(ArteDaLogo.Modelo modelo) {
    }

    private final VideosDaMarcaService videos;

    public VideosDaMarcaController(VideosDaMarcaService videos) {
        this.videos = videos;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/videos")
    public List<VideosDaMarcaService.VideoResponse> listar() {
        return videos.listar();
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/videos/{id}/pedido")
    public VideosDaMarcaService.Versao pedir(@PathVariable UUID id, @RequestBody PedidoRequest request) {
        return videos.pedir(id, request.modelo());
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/videos/{id}/arquivo")
    public ResponseEntity<Resource> arquivo(@PathVariable UUID id, @RequestParam(required = false) ArteDaLogo.Modelo modelo) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("video/mp4"))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + (modelo == null ? "papel-de-parede" : "video-da-marca") + ".mp4\"")
                .body(new FileSystemResource(videos.arquivo(id, modelo)));
    }
}
