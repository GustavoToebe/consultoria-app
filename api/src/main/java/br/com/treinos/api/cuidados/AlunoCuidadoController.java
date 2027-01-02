package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoDtos.CorrecaoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoDoAluno;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoDoAlunoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.DorRequest;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Os cuidados de saúde do próprio aluno (hasRole ALUNO, sempre o aluno da sessão); a equipe está no {@link CuidadoController}. */
@RestController
@RequestMapping("/aluno/cuidados")
public class AlunoCuidadoController {

    private final CuidadoService cuidados;

    public AlunoCuidadoController(CuidadoService cuidados) {
        this.cuidados = cuidados;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public List<CuidadoDoAluno> meus(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.doProprioAluno(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    public CuidadoDoAluno informar(@RequestBody @Valid CuidadoDoAlunoRequest request, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.informar(AlunoAppService.alunoDaSessao(eu), request, eu.usuarioId());
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/{id}")
    public CuidadoDoAluno editar(@PathVariable UUID id, @RequestBody @Valid CuidadoDoAlunoRequest request,
                                 @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.editarPeloAluno(AlunoAppService.alunoDaSessao(eu), id, request, eu.usuarioId());
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/{id}/correcao")
    public ResponseEntity<Void> pedirCorrecao(@PathVariable UUID id, @RequestBody @Valid CorrecaoRequest request,
                                              @AuthenticationPrincipal UsuarioAutenticado eu) {
        cuidados.pedirCorrecao(AlunoAppService.alunoDaSessao(eu), id, request.texto(), eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/dor")
    public ResponseEntity<Void> dor(@RequestBody @Valid DorRequest request, @AuthenticationPrincipal UsuarioAutenticado eu) {
        cuidados.relatarDor(AlunoAppService.alunoDaSessao(eu), request, eu.usuarioId());
        return ResponseEntity.noContent().build();
    }
}
