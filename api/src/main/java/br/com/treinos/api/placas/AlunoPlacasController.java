package br.com.treinos.api.placas;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.placas.PlacasDtos.Placas;
import br.com.treinos.api.placas.PlacasDtos.PlacasDoAlunoRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Escolha kg ⇄ placas e peso da placa do próprio aluno (hasRole ALUNO, sempre o aluno da sessão). */
@RestController
@RequestMapping("/aluno/placas")
public class AlunoPlacasController {

    private final PlacasDoExercicioService placas;

    public AlunoPlacasController(PlacasDoExercicioService placas) {
        this.placas = placas;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public List<Placas> listar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return placas.doAluno(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/{exercicioId}")
    public Placas alterar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exercicioId,
                          @RequestBody PlacasDoAlunoRequest r) {
        return placas.doAlunoAlterar(AlunoAppService.alunoDaSessao(eu), exercicioId, r);
    }
}
