package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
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
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Fontes do assistente, por consultoria. Mesmas permissões das preferências: quem edita treino, dieta ou a marca vê; enviar, mudar e
 * apagar exige {@code MARCA_ALTERAR} e {@code AGENTE_USAR}. Um arquivo por chamada.
 */
@RestController
@ExigeAgente
public class FontesController {

    private static final String VER = "hasAuthority('PERM_TREINO_ALTERAR') or hasAuthority('PERM_DIETA_ALTERAR') "
            + "or hasAuthority('PERM_MARCA_ALTERAR')";
    private static final String GRAVAR = "hasAuthority('PERM_MARCA_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')";

    private final FontesDoAgente fontes;

    public FontesController(FontesDoAgente fontes) {
        this.fontes = fontes;
    }

    @PreAuthorize(GRAVAR)
    @PostMapping(value = "/agente/fontes/previsao", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public FontesDtos.Previsao prever(@RequestPart("arquivo") MultipartFile arquivo) throws IOException {
        return fontes.prever(arquivo.getOriginalFilename(), arquivo.getBytes());
    }

    @PreAuthorize(GRAVAR)
    @PostMapping(value = "/agente/fontes", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public FontesDtos.Fonte enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestPart("arquivo") MultipartFile arquivo,
                                   @RequestParam UUID pedidoId, @RequestParam(defaultValue = "false") boolean possoUsar,
                                   @RequestParam(required = false) Boolean usarEmTreinos,
                                   @RequestParam(required = false) Boolean usarEmDietas,
                                   @RequestParam(required = false) Boolean usarEmPosts) throws IOException {
        return fontes.enviarArquivo(pedidoId, arquivo.getOriginalFilename(), arquivo.getBytes(), possoUsar,
                new FontesDtos.Usos(usarEmTreinos, usarEmDietas, usarEmPosts), eu.usuarioId());
    }

    @PreAuthorize(GRAVAR)
    @PostMapping("/agente/fontes/texto")
    public FontesDtos.Fonte colar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid FontesDtos.TextoRequest corpo) {
        return fontes.enviarTexto(corpo, eu.usuarioId());
    }

    @PreAuthorize(VER)
    @GetMapping("/agente/fontes")
    public List<FontesDtos.Fonte> listar() {
        return fontes.listar();
    }

    @PreAuthorize(VER)
    @GetMapping("/agente/fontes/{id}")
    public FontesDtos.Detalhe detalhar(@PathVariable UUID id) {
        return fontes.detalhar(id);
    }

    @PreAuthorize(GRAVAR)
    @PutMapping("/agente/fontes/{id}")
    public FontesDtos.Fonte alterar(@PathVariable UUID id, @RequestBody @Valid FontesDtos.AlterarRequest corpo) {
        return fontes.alterar(id, corpo);
    }

    @PreAuthorize(GRAVAR)
    @PutMapping("/agente/fontes/{id}/trechos/{trechoId}")
    public FontesDtos.Trecho corrigir(@PathVariable UUID id, @PathVariable UUID trechoId,
                                      @RequestBody @Valid FontesDtos.TrechoRequest corpo) {
        return fontes.corrigir(id, trechoId, corpo);
    }

    @PreAuthorize(GRAVAR)
    @DeleteMapping("/agente/fontes/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID id) {
        fontes.excluir(id);
        return ResponseEntity.noContent().build();
    }
}
