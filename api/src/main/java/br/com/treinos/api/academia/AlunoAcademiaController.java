package br.com.treinos.api.academia;

import br.com.treinos.api.academia.AcademiaDtos.Academia;
import br.com.treinos.api.academia.AcademiaDtos.Envio;
import br.com.treinos.api.academia.AcademiaDtos.Resposta;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A academia do próprio aluno (hasRole ALUNO, sempre o aluno da sessão). */
@RestController
@RequestMapping("/aluno/academia")
public class AlunoAcademiaController {

    private final AcademiaService academia;

    public AlunoAcademiaController(AcademiaService academia) {
        this.academia = academia;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public Academia ver(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return academia.doAluno(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    public Resposta enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody Envio envio) {
        return academia.gravar(AlunoAppService.alunoDaSessao(eu), envio);
    }
}
