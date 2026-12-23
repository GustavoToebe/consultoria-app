package br.com.treinos.api.novidades;

import br.com.treinos.api.novidades.NovidadesService.Estado;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Novidades do painel: estado da própria conta da equipe (as vistas e o "Ver amanhã"), sempre o usuário da sessão. Sem
 * permissão granular: o app filtra as novidades por permissão; o estado "visto" é só de quem está logado. Aluno: 403.
 */
@RestController
public class NovidadesController {

    /** Até 200 ids por chamada; cada um no formato do nome do arquivo da novidade. Inválido = 400, sem repetir o valor. */
    public record MarcarVistas(
            @NotNull @Size(max = 200, message = "Envie no máximo 200 novidades.")
            List<@NotNull @Pattern(regexp = "^[a-z0-9][a-z0-9-]{2,79}$", message = "Novidade inválida.") String> ids) { }

    private final NovidadesService novidades;

    public NovidadesController(NovidadesService novidades) {
        this.novidades = novidades;
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping("/novidades/estado")
    public Estado estado(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return novidades.estado(eu.usuarioId());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping("/novidades/vistas")
    public Estado marcarVistas(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid MarcarVistas corpo) {
        return novidades.marcarVistas(eu.usuarioId(), corpo.ids());
    }

    /** "Marcar como não lida" no sino: tira as vistas do próprio usuário. Idempotente. */
    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping("/novidades/nao-vistas")
    public Estado desmarcarVistas(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid MarcarVistas corpo) {
        return novidades.desmarcarVistas(eu.usuarioId(), corpo.ids());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping("/novidades/adiar")
    public Estado adiar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return novidades.adiar(eu.usuarioId());
    }
}
