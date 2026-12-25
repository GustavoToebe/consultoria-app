package br.com.treinos.api.agente.identidade;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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

/**
 * Preferências do assistente, por consultoria: quem edita treino, dieta ou a marca as vê; gravar, mudar e apagar
 * exige {@code MARCA_ALTERAR} e {@code AGENTE_USAR}. Só a tela grava.
 */
@RestController
@ExigeAgente
public class AgentePreferenciasController {

    public record PreferenciaRequest(String categoria, Secao secao, @NotBlank @Size(max = MemoriaDoAgente.TEXTO_MAXIMO) String texto) {
    }

    private static final String PERMISSAO = "hasAuthority('PERM_TREINO_ALTERAR') or hasAuthority('PERM_DIETA_ALTERAR') "
            + "or hasAuthority('PERM_MARCA_ALTERAR')";
    private static final String GRAVAR = "hasAuthority('PERM_MARCA_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')";

    private final MemoriaDoAgente memoria;

    public AgentePreferenciasController(MemoriaDoAgente memoria) {
        this.memoria = memoria;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/agente/preferencias")
    public List<MemoriaDoAgente.Preferencia> listar() {
        return memoria.preferencias();
    }

    @PreAuthorize(GRAVAR)
    @PostMapping("/agente/preferencias")
    public MemoriaDoAgente.Preferencia criar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid PreferenciaRequest corpo) {
        return memoria.guardar(corpo.categoria(), corpo.secao(), corpo.texto(), eu.usuarioId());
    }

    @PreAuthorize(GRAVAR)
    @PutMapping("/agente/preferencias/{id}")
    public MemoriaDoAgente.Preferencia alterar(@PathVariable UUID id, @RequestBody @Valid PreferenciaRequest corpo) {
        return memoria.alterar(id, corpo.categoria(), corpo.secao(), corpo.texto());
    }

    @PreAuthorize(GRAVAR)
    @DeleteMapping("/agente/preferencias/{id}")
    public ResponseEntity<Void> apagar(@PathVariable UUID id) {
        memoria.apagar(id);
        return ResponseEntity.noContent().build();
    }
}
