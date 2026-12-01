package br.com.treinos.api.notas;

import br.com.treinos.api.notas.NotaDeExercicioDtos.NotasDoTreinadorResponse;
import br.com.treinos.api.retorno.ExigeRetorno;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Notas que um aluno escreveu nos exercícios, vistas pelo treinador. Aluno de outra consultoria = 404. O texto é dado sensível
 * do aluno e vem nulo sem {@code ALUNO_SENSIVEL_LER}.
 */
@ExigeRetorno
@RestController
@RequestMapping("/alunos/{alunoId}/notas-de-exercicio")
public class NotasDeExercicioTreinadorController {

    private final NotaDeExercicioService notas;

    public NotasDeExercicioTreinadorController(NotaDeExercicioService notas) {
        this.notas = notas;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping
    public NotasDoTreinadorResponse notas(@PathVariable UUID alunoId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return notas.doAluno(alunoId, de, ate);
    }
}
