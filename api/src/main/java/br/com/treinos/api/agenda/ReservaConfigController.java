package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.ReservaDtos.Configuracao;
import br.com.treinos.api.agenda.ReservaDtos.Disponibilidade;
import br.com.treinos.api.agenda.ReservaDtos.DisponibilidadeRequest;
import br.com.treinos.api.agenda.ReservaDtos.Link;
import br.com.treinos.api.agenda.ReservaDtos.LinkRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** A reserva online de quem está logado (nunca a de outro membro): horários de atendimento e links. */
@RestController
@RequestMapping("/agenda/reservas")
public class ReservaConfigController {

    private final ReservaConfigService service;

    public ReservaConfigController(ReservaConfigService service) {
        this.service = service;
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_LER')")
    @GetMapping
    public Configuracao configuracao(@AuthenticationPrincipal UsuarioAutenticado usuario) {
        return service.configuracao(usuario.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PutMapping("/disponibilidade")
    public Disponibilidade salvarDisponibilidade(@Valid @RequestBody DisponibilidadeRequest request,
                                                 @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return service.salvarDisponibilidade(usuario.usuarioId(), request);
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PostMapping("/links")
    @ResponseStatus(HttpStatus.CREATED)
    public Link criar(@Valid @RequestBody LinkRequest request, @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return service.criarLink(usuario.usuarioId(), request);
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PutMapping("/links/{id}")
    public Link alterar(@PathVariable UUID id, @Valid @RequestBody LinkRequest request,
                        @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return service.alterarLink(usuario.usuarioId(), id, request);
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PostMapping("/links/{id}/revogar")
    public Link revogar(@PathVariable UUID id, @AuthenticationPrincipal UsuarioAutenticado usuario) {
        return service.revogar(usuario.usuarioId(), id);
    }
}
