package br.com.treinos.api.cardio;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Cardio de um aluno, visto pela equipe. Aluno de outra consultoria = 404. */
@RestController
@RequestMapping("/alunos/{alunoId}/cardios")
public class CardiosTreinadorController {

    private final CardioService cardios;

    public CardiosTreinadorController(CardioService cardios) {
        this.cardios = cardios;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping
    public List<CardioDtos.DoTreinador> listar(@PathVariable UUID alunoId,
                                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                               @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return cardios.paraTreinador(alunoId, de, ate);
    }
}
