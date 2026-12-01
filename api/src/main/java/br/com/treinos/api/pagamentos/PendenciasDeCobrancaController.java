package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.PendenciasDeCobrancaDtos.PendenciasDeCobranca;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Pendências de cobrança do Início (atraso e sem pagamento depois do último lembrete); mostra aluno, por isso pede ALUNO_LER. */
@RestController
@ExigePagamentos
public class PendenciasDeCobrancaController {

    private final PendenciasDeCobrancaService pendencias;

    public PendenciasDeCobrancaController(PendenciasDeCobrancaService pendencias) {
        this.pendencias = pendencias;
    }

    @PreAuthorize("hasAuthority('PERM_FINANCEIRO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/financeiro/pendencias-de-cobranca")
    public PendenciasDeCobranca listar(@RequestParam(defaultValue = "false") boolean meus,
                                       @AuthenticationPrincipal UsuarioAutenticado eu) {
        return pendencias.listar(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }
}
