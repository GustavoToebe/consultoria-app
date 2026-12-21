package br.com.treinos.api.marcacaodieta;

import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.MarcacoesDaDieta;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/** Alimentos que um aluno marcou, vistos pela equipe. Dado de dieta: exige também a permissão sensível. Outra consultoria = 404. */
@RestController
@RequestMapping("/alunos/{alunoId}/marcacoes-da-dieta")
public class MarcacaoDaDietaTreinadorController {

    private final MarcacaoDaDietaService marcacoes;

    public MarcacaoDaDietaTreinadorController(MarcacaoDaDietaService marcacoes) {
        this.marcacoes = marcacoes;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping
    public MarcacoesDaDieta marcacoes(@PathVariable UUID alunoId,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return marcacoes.doAluno(alunoId, de, ate);
    }
}
