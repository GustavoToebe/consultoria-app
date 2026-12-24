package br.com.treinos.api.aparelhos;

import br.com.treinos.api.aparelhos.AparelhoDtos.Aparelho;
import br.com.treinos.api.aparelhos.AparelhoDtos.EdicoesDeAparelhos;
import br.com.treinos.api.aparelhos.AparelhoDtos.RespostaDasEdicoes;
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

import java.util.List;

/** Os aparelhos do próprio aluno (hasRole ALUNO, sempre o aluno da sessão). O POST é rota de envio da fila offline. */
@RestController
@RequestMapping("/aluno/aparelhos")
public class AlunoAparelhosController {

    private final AparelhoService aparelhos;

    public AlunoAparelhosController(AparelhoService aparelhos) {
        this.aparelhos = aparelhos;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public List<Aparelho> listar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return aparelhos.doAluno(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    public RespostaDasEdicoes enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody EdicoesDeAparelhos r) {
        return new RespostaDasEdicoes(aparelhos.aplicar(AlunoAppService.alunoDaSessao(eu), r.aparelhos()));
    }
}
