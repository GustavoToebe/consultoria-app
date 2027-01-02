package br.com.treinos.api.tarefas;

import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tarefas.TarefaDtos.TarefaRequest;
import br.com.treinos.api.tarefas.TarefaDtos.TarefaResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Tarefas do membro da sessão (app de computador). Todo membro da equipe tem as suas; não há permissão própria. */
@RestController
@RequestMapping("/tarefas")
public class TarefaController {

    private final TarefaService tarefas;

    public TarefaController(TarefaService tarefas) {
        this.tarefas = tarefas;
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping
    public List<TarefaResponse> listar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return tarefas.listar(eu.usuarioId());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping
    public TarefaResponse criar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody TarefaRequest request) {
        return tarefas.criar(eu.usuarioId(), request);
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PutMapping("/{id}")
    public TarefaResponse alterar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                  @RequestBody TarefaRequest request) {
        return tarefas.alterar(eu.usuarioId(), id, request);
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping("/{id}/concluir")
    public TarefaResponse concluir(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return tarefas.concluir(eu.usuarioId(), id);
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PostMapping("/{id}/reabrir")
    public TarefaResponse reabrir(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return tarefas.reabrir(eu.usuarioId(), id);
    }
}
