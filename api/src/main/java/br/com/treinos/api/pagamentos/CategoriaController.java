package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.CategoriaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.CategoriaResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.UsoDasCategorias;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Categorias do financeiro: criar, renomear e arquivar (não se apagam). */
@RestController
@ExigePagamentos
public class CategoriaController {

    private static final String LER = LancamentoController.LER;
    private static final String ALTERAR = LancamentoController.ALTERAR;

    private final CategoriaService categorias;

    public CategoriaController(CategoriaService categorias) {
        this.categorias = categorias;
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/categorias")
    public List<CategoriaResponse> listar() {
        return categorias.listar();
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/categorias/uso")
    public UsoDasCategorias uso() {
        return categorias.uso();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/categorias")
    public CategoriaResponse criar(@Valid @RequestBody CategoriaRequest r) {
        return categorias.criar(r);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/categorias/{id}")
    public CategoriaResponse alterar(@PathVariable UUID id, @Valid @RequestBody CategoriaRequest r) {
        return categorias.alterar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/categorias/{id}/arquivar")
    public CategoriaResponse arquivar(@PathVariable UUID id) {
        return categorias.arquivar(id, true);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/categorias/{id}/desarquivar")
    public CategoriaResponse desarquivar(@PathVariable UUID id) {
        return categorias.arquivar(id, false);
    }
}
