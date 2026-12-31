package br.com.treinos.api.biblioteca;

import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.EnvioDeVideoIniciado;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.LinkDoVideoDoExercicio;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.UsoDosVideos;
import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Vídeo próprio do exercício, lado da equipe. O aluno toca pela rota dele, só o dos exercícios do plano. */
@RestController
public class ExercicioVideoController {

    private final ExercicioVideoService videos;

    public ExercicioVideoController(ExercicioVideoService videos) {
        this.videos = videos;
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/exercicios/videos/uso")
    public UsoDosVideos uso() {
        return videos.uso();
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/exercicios/{id}/video/iniciar")
    public EnvioDeVideoIniciado iniciar(@PathVariable UUID id, @RequestBody @Valid PedidoDeVideo pedido) {
        return videos.iniciar(id, pedido);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/exercicios/{id}/video/{videoId}/confirmar")
    public ExercicioResponse confirmar(@PathVariable UUID id, @PathVariable UUID videoId) {
        return videos.confirmar(id, videoId);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @DeleteMapping("/exercicios/{id}/video")
    public ExercicioResponse remover(@PathVariable UUID id) {
        return videos.remover(id);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/exercicios/{id}/video/link")
    public LinkDoVideoDoExercicio link(@PathVariable UUID id) {
        return videos.linkDaEquipe(id);
    }
}
