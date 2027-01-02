package br.com.treinos.api.ligacoes;

import br.com.treinos.api.ligacoes.LigacaoDtos.DesfazerRequest;
import br.com.treinos.api.ligacoes.LigacaoDtos.Desfeitos;
import br.com.treinos.api.ligacoes.LigacaoDtos.ExercicioDoCatalogo;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligacoes;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligados;
import br.com.treinos.api.ligacoes.LigacaoDtos.LigarRequest;
import br.com.treinos.api.ligacoes.LigacaoDtos.Pendentes;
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

/**
 * Ligar à biblioteca o exercício digitado no treino, sem publicar versão nova (item 52). Quem pode é quem publica treino,
 * porque a ligação chega direto ao aluno; a trava "só os próprios alunos" é conferida no serviço.
 */
@RestController
@RequestMapping("/ligacoes-de-exercicio")
public class LigacaoController {

    private final LigacaoService ligacoes;

    public LigacaoController(LigacaoService ligacoes) {
        this.ligacoes = ligacoes;
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_PUBLICAR')")
    @GetMapping("/pendentes")
    public Pendentes pendentes(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ligacoes.pendentes(eu.consultoriaId());
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_PUBLICAR')")
    @GetMapping("/catalogo")
    public List<ExercicioDoCatalogo> catalogo() {
        return ligacoes.catalogo();
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_PUBLICAR')")
    @GetMapping
    public Ligados ligados() {
        return ligacoes.ligados();
    }

    /** Item com {@code catalogoId} exige também {@code BIBLIOTECA_ALTERAR}. */
    @PreAuthorize("hasAuthority('PERM_TREINO_PUBLICAR')")
    @PostMapping
    public Ligacoes ligar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid LigarRequest r) {
        return ligacoes.ligar(eu, r);
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_PUBLICAR')")
    @PostMapping("/desfazer")
    public Desfeitos desfazer(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid DesfazerRequest r) {
        return ligacoes.desfazer(eu, r);
    }
}
