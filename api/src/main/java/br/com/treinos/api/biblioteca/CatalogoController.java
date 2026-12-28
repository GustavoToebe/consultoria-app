package br.com.treinos.api.biblioteca;

import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoAlimentoResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoPagina;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.MedidasDoCatalogoRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Catálogo público de leitura, com ajustes de medidas caseiras por consultoria. A busca ignora acento e
 * maiúsculas; {@code limite} vale 50 por padrão (máximo 200) e {@code total} diz quantos itens casaram.
 * {@code grupo} pode vir repetido ({@code ?grupo=A&grupo=B}) e vale "ou"; sem ele não filtra. Não se usa
 * {@code List<String>} no parâmetro porque o Spring separa um valor único por vírgula e há grupos com vírgula
 * ("Verduras, hortaliças e derivados"). Nos exercícios, {@code modalidade} (repetível, "ou"; fora do enum = 400
 * {@code FILTRO_INVALIDO}) e {@code imagem} (true = só com foto, false = só sem); nos alimentos, {@code unidade} (repetível, "ou"); nos dois, {@code naBiblioteca}
 * (true = só os que já estão na biblioteca da consultoria, false = só os que faltam; nulo = todos). Cada item traz
 * {@code naBiblioteca}, pela mesma comparação de nome que a importação usa para ignorar os repetidos.
 */
@RestController
@RequestMapping("/catalogo")
public class CatalogoController {

    private final BibliotecaService biblioteca;

    public CatalogoController(BibliotecaService biblioteca) {
        this.biblioteca = biblioteca;
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/exercicios")
    public CatalogoPagina<CatalogoExercicioResponse> exercicios(@RequestParam(required = false) String busca,
                                                                @RequestParam(name = "modalidade", required = false) List<String> modalidades,
                                                                @RequestParam(required = false) Boolean imagem,
                                                                @RequestParam(required = false) Boolean naBiblioteca,
                                                                @RequestParam(required = false) Integer limite,
                                                                HttpServletRequest http) {
        return biblioteca.catalogoExercicios(busca, gruposDe(http), modalidades, imagem, naBiblioteca, limite);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/exercicios/grupos")
    public List<String> gruposDeExercicios() {
        return biblioteca.gruposDoCatalogoDeExercicios();
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/alimentos")
    public CatalogoPagina<CatalogoAlimentoResponse> alimentos(@RequestParam(required = false) String busca,
                                                              @RequestParam(name = "unidade", required = false) List<String> unidades,
                                                              @RequestParam(required = false) Boolean naBiblioteca,
                                                              @RequestParam(required = false) Integer limite,
                                                              HttpServletRequest http) {
        return biblioteca.catalogoAlimentos(busca, gruposDe(http), unidades, naBiblioteca, limite);
    }

    /** Até 3 da TACO parecidos com o nome, para o "Criar alimento" da montagem. */
    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/alimentos/similares")
    public List<CatalogoAlimentoResponse> alimentosSimilares(@RequestParam String nome, @RequestParam(required = false) String grupo) {
        return biblioteca.similaresDaTaco(nome.strip(), grupo);
    }

    /**
     * Itens do catálogo pelos ids ({@code ?ids=a,b,...}, até 100 distintos), para o editor da dieta mostrar o item que
     * aponta direto para a TACO (V161). Mesma autorização de {@code /alimentos/fatores}: o catálogo não é dado do aluno.
     */
    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER') or hasAuthority('PERM_DIETA_LER') or hasAuthority('PERM_MODELO_LER')")
    @GetMapping("/alimentos/por-ids")
    public List<CatalogoAlimentoResponse> alimentosPorIds(@RequestParam(required = false) List<UUID> ids) {
        return biblioteca.catalogoAlimentosPorIds(ids);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @PutMapping("/alimentos/{id}/medidas")
    public CatalogoAlimentoResponse ajustarMedidas(@PathVariable UUID id, @Valid @RequestBody MedidasDoCatalogoRequest pedido) {
        return biblioteca.ajustarMedidasDoCatalogo(id, pedido);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_ALTERAR')")
    @DeleteMapping("/alimentos/{id}/medidas")
    public CatalogoAlimentoResponse restaurarMedidas(@PathVariable UUID id, @RequestParam(required = false) UUID versao) {
        return biblioteca.restaurarMedidasDoCatalogo(id, versao);
    }

    @PreAuthorize("hasAuthority('PERM_BIBLIOTECA_LER')")
    @GetMapping("/alimentos/grupos")
    public List<String> gruposDeAlimentos() {
        return biblioteca.gruposDoCatalogoDeAlimentos();
    }

    private static List<String> gruposDe(HttpServletRequest http) {
        String[] valores = http.getParameterValues("grupo");
        return valores == null ? List.of() : List.of(valores);
    }
}
