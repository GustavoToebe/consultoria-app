package br.com.treinos.api.comunidade;

import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RevisaoDoDesafioRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Desafios da comunidade (V218), lado da equipe; as rotas do aluno ficam no {@link AlunoComunidadeController}. */
@RestController
public class DesafiosController {

    private final DesafiosService desafios;

    public DesafiosController(DesafiosService desafios) {
        this.desafios = desafios;
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_LER')")
    @GetMapping("/comunidade/desafios")
    public List<DesafioResponse> listar() {
        return desafios.listar();
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios")
    public DesafioResponse criar(@RequestBody DesafioRequest request) {
        return desafios.criar(request);
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PutMapping("/comunidade/desafios/{id}")
    public DesafioResponse alterar(@PathVariable UUID id, @RequestBody DesafioRequest request) {
        return desafios.alterar(id, request);
    }

    /** Só rascunho. */
    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @DeleteMapping("/comunidade/desafios/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID id) {
        desafios.excluir(id);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/{id}/publicar")
    public DesafioResponse publicar(@PathVariable UUID id, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return desafios.publicar(id, eu);
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/{id}/cancelar")
    public DesafioResponse cancelar(@PathVariable UUID id) {
        return desafios.cancelar(id);
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/{id}/premio-entregue")
    public DesafioResponse premioEntregue(@PathVariable UUID id) {
        return desafios.entregarPremio(id);
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PutMapping("/comunidade/desafios/{id}/revisao")
    public DesafioResponse revisar(@PathVariable UUID id, @RequestBody RevisaoDoDesafioRequest request) {
        return desafios.revisar(id, request.texto());
    }
}
