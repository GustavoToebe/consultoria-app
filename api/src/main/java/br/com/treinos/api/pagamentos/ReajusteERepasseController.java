package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.LinhaDoRepasse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.PercentualRequest;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteRequest;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteResponse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.RepasseResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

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

    public ReajusteERepasseController(ReajusteDoPlanoService reajuste, RepasseService repasse) {
        this.reajuste = reajuste;
        this.repasse = repasse;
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
    public LinhaDoRepasse previaDoRepasse(@PathVariable UUID usuarioId, @RequestParam(required = false) String mes,
                                          @RequestBody PercentualRequest r) {
        return repasse.previa(usuarioId, mes, r.percentual());
    }

    @PreAuthorize(DEFINIR_REPASSE)
    @PutMapping("/financeiro/repasse/{usuarioId}")
    public ResponseEntity<Void> definirRepasse(@PathVariable UUID usuarioId, @RequestBody PercentualRequest r) {
        repasse.definir(usuarioId, r.percentual());
        return ResponseEntity.noContent().build();
    }
}
