package br.com.treinos.api.comunidade;

import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.DesafioResponse;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.FilaDeValidacao;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RecusarTentativaRequest;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.ValidarTentativaRequest;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.comunidade.dto.ComunidadeDtos.RevisaoDoDesafioRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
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

/** Campeonatos da comunidade (V218 e V245), lado da equipe; as rotas do aluno ficam no {@link AlunoComunidadeController}. */
@RestController
public class DesafiosController {

    private final DesafiosService desafios;

    private final TentativasService tentativas;

    public DesafiosController(DesafiosService desafios, TentativasService tentativas) {
        this.tentativas = tentativas;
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

    // ---- Campeonato de marca ----

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/{id}/encerrar")
    public DesafioResponse encerrar(@PathVariable UUID id) {
        return desafios.encerrarMarca(id);
    }

    /** A fila "Para validar"; {@code total} é o contador âmbar e o do Início. */
    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @GetMapping("/comunidade/desafios/tentativas")
    public FilaDeValidacao fila() {
        return tentativas.fila();
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @GetMapping("/comunidade/desafios/tentativas/{tentativaId}/link")
    public ResponseEntity<LinkDoVideo> link(@PathVariable UUID tentativaId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(tentativas.linkDaEquipe(tentativaId));
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/tentativas/{tentativaId}/validar")
    public FilaDeValidacao validar(@PathVariable UUID tentativaId, @RequestBody ValidarTentativaRequest request,
                                   @AuthenticationPrincipal UsuarioAutenticado eu) {
        return tentativas.validar(tentativaId, eu, request);
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PostMapping("/comunidade/desafios/tentativas/{tentativaId}/recusar")
    public FilaDeValidacao recusar(@PathVariable UUID tentativaId, @RequestBody RecusarTentativaRequest request,
                                   @AuthenticationPrincipal UsuarioAutenticado eu) {
        return tentativas.recusar(tentativaId, eu, request);
    }
}
