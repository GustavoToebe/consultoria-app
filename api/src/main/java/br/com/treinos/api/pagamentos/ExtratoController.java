package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasAPagar;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PaginaDoExtrato;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.Resultado;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Extrato, resultado e contas a pagar, com a permissão de leitura dos lançamentos; o extrato traz o nome do aluno e pede também
 * ALUNO_LER.
 */
@RestController
@ExigePagamentos
public class ExtratoController {

    private final ExtratoService extrato;
    private final ResultadoService resultado;

    public ExtratoController(ExtratoService extrato, ResultadoService resultado) {
        this.extrato = extrato;
        this.resultado = resultado;
    }

    /** {@code mes}: {@code AAAA-MM}; sem ele, o corrente. {@code comparar}: um mês antes dele; sem ele, o anterior. */
    @PreAuthorize(LancamentoController.LER)
    @GetMapping("/financeiro/resultado")
    public Resultado resultado(@RequestParam(required = false) String mes, @RequestParam(required = false) String comparar) {
        return resultado.doMes(mes, comparar);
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
