package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiaCriada;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiaLinha;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiasResponse;
import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.VideoIniciado;
import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

/**
 * Fotos e vídeo do treino concluído, lado do aluno: sempre o aluno da sessão e só de treino dele. Mídia de corpo é dado sensível:
 * nunca em cache, nunca em URL pública. Segue a chave {@code TREINOS_RETORNO_HABILITADO} das sessões concluídas e a das fotos.
 */
@ExigeRetorno
@RestController
@RequestMapping("/aluno/sessoes-concluidas/{sessaoId}/midias")
public class SessaoMidiaAlunoController {

    private final SessaoMidiaService midias;

    public SessaoMidiaAlunoController(SessaoMidiaService midias) {
        this.midias = midias;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public MidiasResponse listar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId) {
        return midias.listarDoAluno(eu, sessaoId);
    }

    /** Foto JPEG (até 1 MB, o corpo da API é limitado a 1 MiB); o {@code midiaId} nasce no aparelho e torna o envio idempotente. */
    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping(value = "/{midiaId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MidiaCriada subirFoto(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                 @PathVariable UUID midiaId, @RequestPart("arquivo") MultipartFile arquivo) {
        try {
            return midias.subirFoto(eu, sessaoId, midiaId, arquivo.getBytes());
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/{midiaId}/video/iniciar")
    public VideoIniciado iniciarVideo(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                      @PathVariable UUID midiaId, @Valid @RequestBody PedidoDeVideo pedido) {
        return midias.iniciarVideo(eu, sessaoId, midiaId, pedido);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/{midiaId}/video/confirmar")
    public MidiaLinha confirmarVideo(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                     @PathVariable UUID midiaId) {
        return midias.confirmarVideo(eu, sessaoId, midiaId);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/{midiaId}/arquivo")
    public ResponseEntity<byte[]> arquivo(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                          @PathVariable UUID midiaId) {
        return RespostaDeFoto.de(midias.arquivoDoAluno(eu, sessaoId, midiaId));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/{midiaId}/link")
    public ResponseEntity<LinkDoVideo> link(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                            @PathVariable UUID midiaId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(midias.linkDoAluno(eu, sessaoId, midiaId));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/{midiaId}")
    public ResponseEntity<Void> apagar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID sessaoId,
                                       @PathVariable UUID midiaId) {
        midias.apagar(eu, sessaoId, midiaId);
        return ResponseEntity.noContent().build();
    }
}
