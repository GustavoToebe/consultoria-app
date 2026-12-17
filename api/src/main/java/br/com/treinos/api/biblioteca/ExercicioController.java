package br.com.treinos.api.biblioteca;

import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExerciciosPagina;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ImportacaoResultado;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ImportarCatalogoRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.InativarEmLoteRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.UnirGruposRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.UnirGruposResultado;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/exercicios")
public class ExercicioController {

    private final BibliotecaService biblioteca;
    private final GruposMuscularesService grupos;

    public ExercicioController(BibliotecaService biblioteca, GruposMuscularesService grupos) {
        this.biblioteca = biblioteca;
        this.grupos = grupos;
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping
    public List<ExercicioResponse> listar(@RequestParam(required = false) String busca) {
        return biblioteca.listarExercicios(busca);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/pagina")
    public ExerciciosPagina pagina(@RequestParam(required = false) String busca,
                                   @RequestParam(name = "grupo", required = false) List<String> grupos,
                                   @RequestParam(required = false) Boolean video,
                                   @RequestParam(required = false) Boolean imagem,
                                   @RequestParam(name = "modalidade", required = false) List<String> modalidades,
                                   @RequestParam(required = false) Integer pagina,
                                   @RequestParam(required = false) Integer tamanho) {
        return biblioteca.paginaDeExercicios(busca, grupos, video, imagem, modalidades, pagina, tamanho);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/similares")
    public List<ExercicioResponse> similares(@RequestParam String nome, @RequestParam(required = false) Boolean cardio,
                                                @RequestParam(required = false) String grupo) {
        return biblioteca.exerciciosSimilares(nome.strip(), cardio, grupo);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping
    public ExercicioResponse criar(@RequestBody @Valid ExercicioRequest request,
                             @RequestParam(defaultValue = "false") boolean criadoNaMontagem,
                             @RequestParam(required = false) Exercicio.Finalidade finalidade) {
        return biblioteca.criarExercicio(request, criadoNaMontagem, finalidade);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PutMapping("/{id}")
    public ExercicioResponse alterar(@PathVariable UUID id, @RequestBody @Valid ExercicioRequest request) {
        return biblioteca.alterarExercicio(id, request);
    }

    /** Inativa: planos já montados continuam com a cópia do nome. */
    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> inativar(@PathVariable UUID id) {
        biblioteca.inativarExercicio(id);
        return ResponseEntity.noContent().build();
    }

    /** Inativa vários de uma vez, tudo ou nada: um id que não é exercício ativo da consultoria recusa o lote (404). */
    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/inativar-em-lote")
    public ResponseEntity<Void> inativarEmLote(@RequestBody @Valid InativarEmLoteRequest request) {
        biblioteca.inativarExercicios(request.ids());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/importar-catalogo")
    public ImportacaoResultado importarCatalogo(@RequestBody @Valid ImportarCatalogoRequest request) {
        return biblioteca.importarCatalogoExercicios(request.ids());
    }

    /** Só leitura: quantos exercícios (ativos e arquivados) a união alteraria. */
    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/grupos-musculares/unir/previa")
    public UnirGruposResultado previaDeUnirGrupos(@RequestBody UnirGruposRequest request) {
        return grupos.previa(request);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PostMapping("/grupos-musculares/unir")
    public UnirGruposResultado unirGrupos(@RequestBody UnirGruposRequest request) {
        return grupos.unir(request);
    }
}
