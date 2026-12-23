package br.com.treinos.api.gamificacao;

import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Configuracao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.DoAluno;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Regras;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** A ficha do aluno e as chaves da consultoria; as rotas do próprio aluno estão no {@link AlunoGamificacaoController}. */
@RestController
public class GamificacaoController {

    private final GamificacaoService gamificacao;

    public GamificacaoController(GamificacaoService gamificacao) {
        this.gamificacao = gamificacao;
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/alunos/{alunoId}/gamificacao")
    public ResponseEntity<DoAluno> doAluno(@PathVariable UUID alunoId) {
        return semCache(gamificacao.doAluno(alunoId, AcessoAtual.pode("ALUNO_SENSIVEL_LER")));
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @GetMapping("/consultoria/gamificacao")
    public Configuracao configuracao() {
        return gamificacao.configuracao();
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @GetMapping("/consultoria/gamificacao/regras")
    public ResponseEntity<Regras> regras() {
        return semCache(gamificacao.regrasDaEquipe(AcessoAtual.pode("ALUNO_LER")));
    }

    @PreAuthorize("hasAuthority('PERM_COMUNIDADE_MODERAR')")
    @PutMapping("/consultoria/gamificacao")
    public Configuracao alterarConfiguracao(@RequestBody @Valid Configuracao corpo) {
        return gamificacao.alterarConfiguracao(corpo);
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
