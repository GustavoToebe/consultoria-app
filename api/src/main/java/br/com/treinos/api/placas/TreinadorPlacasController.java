package br.com.treinos.api.placas;

import br.com.treinos.api.placas.PlacasDtos.PesoDaPlacaRequest;
import br.com.treinos.api.placas.PlacasDtos.Placas;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Placas dos exercícios do aluno vistas pela equipe: lê com {@code REGISTRO_LER}, ajusta o peso com {@code ALUNO_ALTERAR}. */
@RestController
public class TreinadorPlacasController {

    private final PlacasDoExercicioService placas;

    public TreinadorPlacasController(PlacasDoExercicioService placas) {
        this.placas = placas;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping("/alunos/{alunoId}/placas")
    public List<Placas> listar(@PathVariable UUID alunoId) {
        return placas.doAluno(alunoId);
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_ALTERAR')")
    @PutMapping("/alunos/{alunoId}/placas/{exercicioId}")
    public Placas ajustarPeso(@PathVariable UUID alunoId, @PathVariable UUID exercicioId, @RequestBody PesoDaPlacaRequest r) {
        return placas.ajustarPeso(alunoId, exercicioId, r.pesoDaPlacaKg());
    }
}
