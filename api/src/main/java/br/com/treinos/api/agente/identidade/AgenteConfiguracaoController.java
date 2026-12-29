package br.com.treinos.api.agente.identidade;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

/** Identidade do assistente (estilo, tom, força e avatar): mexe quem altera a marca da consultoria. */
@RestController
@ExigeAgente
public class AgenteConfiguracaoController {

    /** Campo ausente (nulo) mantém o valor. O {@code nome} que o app antigo ainda manda é ignorado, sem erro. */
    public record ConfigurarAgente(String estiloAvatar, String tom, String forca) {
    }

    private final MemoriaDoAgente memoria;

    public AgenteConfiguracaoController(MemoriaDoAgente memoria) {
        this.memoria = memoria;
    }

    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @PutMapping("/agente/configuracao")
    public MemoriaDoAgente.Identidade configurar(@RequestBody ConfigurarAgente corpo) {
        return memoria.configurar(corpo.estiloAvatar(), corpo.tom(), corpo.forca());
    }

    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @PutMapping(value = "/agente/configuracao/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MemoriaDoAgente.Identidade enviarAvatar(@RequestParam("arquivo") MultipartFile arquivo) {
        try {
            return memoria.enviarAvatar(arquivo.getBytes());
        } catch (IOException e) {
            throw new ValidacaoException("Não foi possível ler o arquivo.", "AGENTE_INVALIDO",
                    List.of(new br.com.plataforma.comum.web.ApiError.FieldError("arquivo", "Não foi possível ler o arquivo.")));
        }
    }

    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @DeleteMapping("/agente/configuracao/avatar")
    public MemoriaDoAgente.Identidade removerAvatar() {
        return memoria.removerAvatar();
    }
}
