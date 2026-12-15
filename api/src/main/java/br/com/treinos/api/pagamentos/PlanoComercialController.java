package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.PagamentosDtos.PlanoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.PlanoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.VersaoRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Planos comerciais: ler com {@code FINANCEIRO_LER}, criar, editar, arquivar e desarquivar com {@code FINANCEIRO_ALTERAR}. */
@RestController
@ExigePagamentos
public class PlanoComercialController {

    private static final String LER = "hasAuthority('PERM_FINANCEIRO_LER')";
    private static final String ALTERAR = LER + " and hasAuthority('PERM_FINANCEIRO_ALTERAR')";

    private final PlanoComercialService planos;
    private final AlunosDoPlanoComercial alunosDoPlano;

    public PlanoComercialController(PlanoComercialService planos, AlunosDoPlanoComercial alunosDoPlano) {
        this.planos = planos;
        this.alunosDoPlano = alunosDoPlano;
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/planos")
    public List<PlanoResponse> listar(@RequestParam(defaultValue = "false") boolean arquivados) {
        return planos.listar(arquivados);
    }

    /** Alunos ativos de cada plano (o "N ativos" da tabela); plano sem nenhum fica fora da lista. */
    @PreAuthorize(LER + " and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/financeiro/planos/alunos-ativos")
    public List<AlunosDoPlanoComercial.Contagem> alunosAtivos() {
        return alunosDoPlano.contar();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/planos")
    public PlanoResponse criar(@Valid @RequestBody PlanoRequest r) {
        return planos.criar(r);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/planos/{id}")
    public PlanoResponse alterar(@PathVariable UUID id, @Valid @RequestBody PlanoRequest r) {
        return planos.alterar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/planos/{id}/arquivar")
    public PlanoResponse arquivar(@PathVariable UUID id, @Valid @RequestBody VersaoRequest r) {
        return planos.arquivar(id, r.versao());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/planos/{id}/desarquivar")
    public PlanoResponse desarquivar(@PathVariable UUID id, @Valid @RequestBody VersaoRequest r) {
        return planos.desarquivar(id, r.versao());
    }
}
