package br.com.treinos.api.ciclo;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Leitura da equipe, cortada no serviço pelo que a aluna escolheu mostrar. */
@RestController
@ExigeCiclo
public class CicloTreinadorController {

    private final CicloMenstrualService ciclo;

    public CicloTreinadorController(CicloMenstrualService ciclo) {
        this.ciclo = ciclo;
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping("/alunos/{id}/ciclo")
    public CicloDtos.CicloDoTreinador ler(@PathVariable UUID id) {
        return ciclo.doTreinador(id);
    }
}
