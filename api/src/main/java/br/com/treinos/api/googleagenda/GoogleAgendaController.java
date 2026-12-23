package br.com.treinos.api.googleagenda;

import br.com.treinos.api.googleagenda.GoogleAgendaService.Situacao;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** O Google Agenda do próprio membro (sempre o da sessão): quem vê a agenda liga a sua; qualquer membro desliga a sua. */
@RestController
@ExigeGoogleAgenda
public class GoogleAgendaController {

    private static final String PERMISSAO = "hasAuthority('PERM_AGENDA_LER')";

    public record ConexaoResponse(Situacao situacao) { }

    public record AutorizacaoResponse(String url) {
        @Override
        public String toString() {
            return "AutorizacaoResponse[***]";
        }
    }

    public record ConectarRequest(@NotBlank @Size(max = 2048) String codigo, @NotBlank @Size(max = 200) String estado) {
        @Override
        public String toString() {
            return "ConectarRequest[***]";
        }
    }

    private final GoogleAgendaService servico;

    public GoogleAgendaController(GoogleAgendaService servico) {
        this.servico = servico;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google")
    public ResponseEntity<ConexaoResponse> situacao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new ConexaoResponse(servico.situacao(eu.consultoriaId(), eu.usuarioId())));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/autorizacao")
    public ResponseEntity<AutorizacaoResponse> autorizar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AutorizacaoResponse(servico.autorizar(eu.consultoriaId(), eu.usuarioId())));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/conexao")
    public ConexaoResponse conectar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody ConectarRequest r) {
        return new ConexaoResponse(servico.conectar(eu.consultoriaId(), eu.usuarioId(), r.codigo(), r.estado()));
    }

    /** Sem exigir a permissão da agenda: quem a perdeu ainda desliga a própria conta. */
    @PreAuthorize("hasRole('TREINADOR')")
    @DeleteMapping("/agenda/google/conexao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desconectar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        servico.desconectar(eu.consultoriaId(), eu.usuarioId());
    }
}
