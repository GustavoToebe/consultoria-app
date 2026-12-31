package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasAPagar;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PaginaDoExtrato;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/** Extrato e contas a pagar, com a permissão de leitura dos lançamentos; o extrato traz o nome do aluno e pede também ALUNO_LER. */
@RestController
@ExigePagamentos
public class ExtratoController {

    private final ExtratoService extrato;

    public ExtratoController(ExtratoService extrato) {
        this.extrato = extrato;
    }

    /** {@code conta}: id da conta ou {@code SEM}. */
    @PreAuthorize(LancamentoController.LER + " and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/financeiro/extrato")
    public PaginaDoExtrato listar(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                  @RequestParam(required = false) String conta,
                                  @RequestParam(required = false) UUID categoria,
                                  @RequestParam(required = false) String tipo,
                                  @RequestParam(required = false) String busca,
                                  @RequestParam(defaultValue = "0") int pagina) {
        return extrato.listar(de, ate, conta, categoria, tipo, busca, pagina);
    }

    @PreAuthorize(LancamentoController.LER)
    @GetMapping("/financeiro/a-pagar")
    public ContasAPagar aPagar() {
        return extrato.aPagar();
    }
}
