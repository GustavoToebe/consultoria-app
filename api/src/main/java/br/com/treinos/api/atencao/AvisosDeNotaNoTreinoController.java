package br.com.treinos.api.atencao;

import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Avisos;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Avisos de nota no treino (D7): o que o aluno escreveu num treino, sem o texto inteiro da nota (que continua em
 * {@code GET /alunos/{id}/notas-de-exercicio}); com {@code ALUNO_SENSIVEL_LER} vem um trecho curto, sem ela o trecho é nulo.
 * Desligado com a chave das regras de atenção, 503.
 */
@RestController
@ExigeRegrasAtencao
public class AvisosDeNotaNoTreinoController {

    private final AvisosDeNotaNoTreinoService avisos;

    public AvisosDeNotaNoTreinoController(AvisosDeNotaNoTreinoService avisos) {
        this.avisos = avisos;
    }

    /** Dos últimos 14 dias, de alunos ativos, até 50; {@code meus=true} só os alunos do responsável autenticado. */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping("/notas-de-exercicio/avisos")
    public Avisos avisos(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam(defaultValue = "false") boolean meus) {
        return avisos.listar(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }
}
