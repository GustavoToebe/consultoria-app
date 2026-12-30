package br.com.treinos.api.googleagenda;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.googleagenda.GoogleAgendaOutrasService.AgendaDaPessoa;
import br.com.treinos.api.googleagenda.GoogleAgendaOutrasService.Eventos;
import br.com.treinos.api.googleagenda.GoogleAgendaTelaService.ConexaoNaTela;
import br.com.treinos.api.googleagenda.GoogleAgendaTelaService.Itens;
import br.com.treinos.api.googleagenda.GoogleAgendaTelaService.Mudanca;
import br.com.treinos.api.googleagenda.GoogleAgendaTelaService.Recusa;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** O Google Agenda do próprio membro (sempre o da sessão): quem vê a agenda liga a sua; qualquer membro desliga a sua. */
@RestController
@ExigeGoogleAgenda
public class GoogleAgendaController {

    private static final String PERMISSAO = "hasAuthority('PERM_AGENDA_LER')";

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

    public record PreferenciasRequest(@NotNull Boolean mostrarTitulo) { }

    /** Os {@code id} de {@code GET /agenda/google/outras/agendas} que a pessoa quer ver; vazio = nenhuma. */
    public record EscolhaRequest(
            @NotNull @Size(max = GoogleAgendaOutrasService.ESCOLHIDAS_MAXIMO) List<@NotBlank @Size(max = 64) String> escolhidas) { }

    /** O {@code error} que o Google devolveu no endereço de retorno. */
    public record RecusaRequest(@NotNull @Pattern(regexp = "[a-z_]{1,33}") String motivo) { }

    private final GoogleAgendaService servico;
    private final GoogleAgendaTelaService tela;
    private final GoogleAgendaOutrasService outras;
    private final LimiteTentativas limites;

    public GoogleAgendaController(GoogleAgendaService servico, GoogleAgendaTelaService tela, GoogleAgendaOutrasService outras,
                                  LimiteTentativas limites) {
        this.servico = servico;
        this.tela = tela;
        this.outras = outras;
        this.limites = limites;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google")
    public ResponseEntity<ConexaoNaTela> situacao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(tela.conexao(eu.consultoriaId(), eu.usuarioId()));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/autorizacao")
    public ResponseEntity<AutorizacaoResponse> autorizar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AutorizacaoResponse(servico.autorizar(eu.consultoriaId(), eu.usuarioId())));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/conexao")
    public ConexaoNaTela conectar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody ConectarRequest r) {
        servico.conectar(eu.consultoriaId(), eu.usuarioId(), r.codigo(), r.estado());
        return tela.conexao(eu.consultoriaId(), eu.usuarioId());
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/recusa")
    public Recusa recusa(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody RecusaRequest r) {
        return tela.recusa(eu.consultoriaId(), eu.usuarioId(), r.motivo());
    }

    @PreAuthorize(PERMISSAO)
    @PutMapping("/agenda/google/preferencias")
    public ConexaoNaTela preferir(@AuthenticationPrincipal UsuarioAutenticado eu,
                                  @Valid @RequestBody PreferenciasRequest r) {
        return tela.preferir(eu.consultoriaId(), eu.usuarioId(), r.mostrarTitulo());
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/sincronizar")
    public ConexaoNaTela sincronizar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return tela.sincronizar(eu.consultoriaId(), eu.usuarioId());
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google/mudancas")
    public ResponseEntity<List<Mudanca>> mudancas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(tela.mudancas(eu.consultoriaId(), eu.usuarioId()));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/mudancas/{itemId}/manter")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void manter(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID itemId) {
        tela.manter(eu.consultoriaId(), eu.usuarioId(), itemId);
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google/itens")
    public ResponseEntity<Itens> itens(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(tela.itens(eu.consultoriaId(), eu.usuarioId()));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/agenda/google/outras/autorizacao")
    public ResponseEntity<AutorizacaoResponse> autorizarOutras(@AuthenticationPrincipal UsuarioAutenticado eu) {
        limites.outrasAgendasDoGoogle(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AutorizacaoResponse(servico.autorizarOutras(eu.consultoriaId(), eu.usuarioId())));
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google/outras/agendas")
    public ResponseEntity<List<AgendaDaPessoa>> agendas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        limites.outrasAgendasDoGoogle(eu.usuarioId());
        return semCache(outras.agendas(eu.consultoriaId(), eu.usuarioId()));
    }

    @PreAuthorize(PERMISSAO)
    @PutMapping("/agenda/google/outras/agendas")
    public ResponseEntity<List<AgendaDaPessoa>> escolher(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                         @Valid @RequestBody EscolhaRequest r) {
        limites.outrasAgendasDoGoogle(eu.usuarioId());
        return semCache(outras.escolher(eu.consultoriaId(), eu.usuarioId(), r.escolhidas()));
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agenda/google/outras/eventos")
    public ResponseEntity<Eventos> eventos(@AuthenticationPrincipal UsuarioAutenticado eu,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        limites.outrasAgendasDoGoogle(eu.usuarioId());
        return semCache(outras.eventos(eu.consultoriaId(), eu.usuarioId(), de, ate));
    }

    @PreAuthorize(PERMISSAO)
    @DeleteMapping("/agenda/google/outras")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desligarOutras(@AuthenticationPrincipal UsuarioAutenticado eu) {
        servico.desligarOutras(eu.consultoriaId(), eu.usuarioId());
    }

    /** Sem exigir a permissão da agenda: quem a perdeu ainda desliga a própria conta. */
    @PreAuthorize("hasRole('TREINADOR')")
    @DeleteMapping("/agenda/google/conexao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desconectar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        servico.desconectar(eu.consultoriaId(), eu.usuarioId());
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
