package br.com.treinos.api.primeirospassos;

import br.com.treinos.api.primeirospassos.PrimeirosPassosMarca.Marca;
import br.com.treinos.api.primeirospassos.PrimeirosPassosService.Estado;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Primeiros passos do Início, sempre do usuário da sessão. Sem permissão granular: a resposta só diz "feito ou não" e omite o
 * que o perfil não pode saber (Financeiro, Contratos, alunos de outro responsável). Aluno: 403.
 */
@RestController
@RequestMapping("/primeiros-passos")
public class PrimeirosPassosController {

    private final PrimeirosPassosService passos;

    public PrimeirosPassosController(PrimeirosPassosService passos) {
        this.passos = passos;
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping
    public Estado estado(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return passos.estado(eu.usuarioId());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PutMapping("/marcas/{marca}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable Marca marca) {
        passos.marcar(eu.usuarioId(), marca);
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @DeleteMapping("/marcas/DISPENSADO")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void mostrarDeNovo(@AuthenticationPrincipal UsuarioAutenticado eu) {
        passos.mostrarDeNovo(eu.usuarioId());
    }
}
