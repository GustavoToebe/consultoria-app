package br.com.treinos.api.pagamentos;

import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.PreviaDoRepasse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteRequest;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteResponse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.RepasseResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import tools.jackson.databind.JsonNode;

import java.util.UUID;

/** Reajuste em lote e repasse por membro. Fechadas para "só os próprios alunos": as duas olham a consultoria inteira. */
@RestController
@ExigePagamentos
public class ReajusteERepasseController {

    private static final String REAJUSTAR = LancamentoController.ALTERAR + " and hasAuthority('PERM_ALUNO_LER')";
    private static final String VER_REPASSE = LancamentoController.LER + " and hasAuthority('PERM_EQUIPE_LER')";
    private static final String DEFINIR_REPASSE = LancamentoController.ALTERAR + " and hasAuthority('PERM_EQUIPE_LER')";

    private final ReajusteDoPlanoService reajuste;
    private final RepasseService repasse;
    private final MarcaService marcas;

    public ReajusteERepasseController(ReajusteDoPlanoService reajuste, RepasseService repasse, MarcaService marcas) {
        this.reajuste = reajuste;
        this.repasse = repasse;
        this.marcas = marcas;
    }

    @PreAuthorize(REAJUSTAR)
    @PostMapping("/financeiro/planos/{id}/reajustar/previa")
    public ReajusteResponse previaDoReajuste(@PathVariable UUID id) {
        return reajuste.previa(id);
    }

    @PreAuthorize(REAJUSTAR)
    @PostMapping("/financeiro/planos/{id}/reajustar")
    public ReajusteResponse reajustar(@PathVariable UUID id, @RequestBody ReajusteRequest r) {
        return reajuste.aplicar(id, r);
    }

    @PreAuthorize(VER_REPASSE)
    @GetMapping("/financeiro/repasse")
    public RepasseResponse repasse(@RequestParam(required = false) String mes) {
        return repasse.doMes(mes);
    }

    @PreAuthorize(DEFINIR_REPASSE)
    @PostMapping("/financeiro/repasse/{usuarioId}/previa")
    public PreviaDoRepasse previaDoRepasse(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID usuarioId,
                                            @RequestParam(required = false) String mes, @RequestBody JsonNode corpo) {
        marcas.exigirAdministrador(eu.usuarioId());
        return repasse.previa(usuarioId, mes, RepasseService.percentualDoCorpo(corpo));
    }

    @PreAuthorize(DEFINIR_REPASSE)
    @PutMapping("/financeiro/repasse/{usuarioId}")
    public ResponseEntity<Void> definirRepasse(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID usuarioId,
                                               @RequestBody JsonNode corpo) {
        // Só o Administrador define (senão quem altera o financeiro definiria a própria porcentagem).
        marcas.exigirAdministrador(eu.usuarioId());
        repasse.definir(usuarioId, RepasseService.percentualDoCorpo(corpo), RepasseService.mesDoCorpo(corpo));
        return ResponseEntity.noContent().build();
    }
}
