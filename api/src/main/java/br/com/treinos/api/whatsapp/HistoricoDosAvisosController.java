package br.com.treinos.api.whatsapp;

import br.com.treinos.api.whatsapp.WhatsAppDtos.AvisosDaFicha;
import br.com.treinos.api.whatsapp.WhatsAppDtos.PaginaDeAvisos;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/**
 * O histórico dos avisos para quem já vê a tela do WhatsApp ({@code WHATSAPP_ALTERAR}); como a resposta traz nome de aluno, exige
 * também {@code ALUNO_LER}.
 */
@RestController
@ExigeWhatsApp
public class HistoricoDosAvisosController {

    private static final String PERMISSAO = "hasAuthority('PERM_WHATSAPP_ALTERAR') and hasAuthority('PERM_ALUNO_LER')";

    private final HistoricoDosAvisosService historico;

    public HistoricoDosAvisosController(HistoricoDosAvisosService historico) {
        this.historico = historico;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/whatsapp/avisos")
    public ResponseEntity<PaginaDeAvisos> listar(
            @RequestParam(required = false) String situacao, @RequestParam(required = false) String tipo,
            @RequestParam(required = false) UUID alunoId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
            @RequestParam(defaultValue = "0") int pagina, @RequestParam(defaultValue = "20") int tamanho) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(historico.listar(situacao, tipo, alunoId, de, ate, pagina, tamanho));
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/alunos/{alunoId}/avisos-pelo-whatsapp")
    public ResponseEntity<AvisosDaFicha> daFicha(@PathVariable UUID alunoId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(historico.daFicha(alunoId));
    }
}
