package br.com.treinos.api.posts;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Aba Materiais dos Posts: só leitura do que a equipe publicou na Central. */
@RestController
public class MateriaisController {

    private final MateriaisService materiais;

    public MateriaisController(MateriaisService materiais) {
        this.materiais = materiais;
    }

    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/materiais")
    public List<MateriaisService.MaterialResponse> listar() {
        return materiais.listar();
    }

    /**
     * Pela API, e não pela URL do bucket: a política de conteúdo da web só carrega imagem da própria origem e de blob.
     * Sem cache: a capa pode ter um rosto, e arquivar na Central tem de valer.
     */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @GetMapping("/posts/materiais/{id}/capa")
    public ResponseEntity<ByteArrayResource> capa(@PathVariable UUID id) {
        MateriaisService.Capa capa = materiais.capa(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(capa.tipoDeConteudo()))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .body(capa.corpo());
    }

    /** POST porque emite uma credencial de leitura. */
    @PreAuthorize("hasAuthority('PERM_POST_ALTERAR')")
    @PostMapping("/posts/materiais/{id}/arquivos/{arquivoId}/link")
    public MateriaisService.LinkDoMaterial link(@PathVariable UUID id, @PathVariable UUID arquivoId) {
        return materiais.link(id, arquivoId);
    }
}
