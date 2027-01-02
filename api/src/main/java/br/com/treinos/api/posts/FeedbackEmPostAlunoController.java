package br.com.treinos.api.posts;

import br.com.treinos.api.security.AcessoPausadoInterceptor;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** A autorização é do aluno: só ele a lê e grava, sempre a dele. */
@RestController
public class FeedbackEmPostAlunoController {

    /** {@code versao}: a do texto que o aluno leu; só pesa para autorizar. */
    public record Pedido(@NotNull Boolean autorizado, Integer versao) {
    }

    private final FeedbackEmPostService servico;
    private final AcessoPausadoInterceptor travas;

    public FeedbackEmPostAlunoController(FeedbackEmPostService servico, AcessoPausadoInterceptor travas) {
        this.servico = servico;
        this.travas = travas;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/feedback-em-post")
    public FeedbackEmPostService.Autorizacao doAluno(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return servico.doAluno(eu);
    }

    /** Retirar passa mesmo com o acesso pausado ou encerrado; autorizar, não. */
    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/feedback-em-post")
    public FeedbackEmPostService.Autorizacao definir(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody Pedido pedido) {
        if (pedido.autorizado()) {
            travas.exigirSemTrava(eu);
        }
        return servico.definir(eu, pedido.autorizado(), pedido.versao());
    }
}
