package br.com.treinos.api.gamificacao;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Avisos;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Comemoracao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.ComemoracaoDeTemporada;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Historico;
import br.com.treinos.api.gamificacao.GamificacaoDtos.UsarEstiloDoElo;
import br.com.treinos.api.gamificacao.GamificacaoDtos.UsarMoldura;
import br.com.treinos.api.gamificacao.GamificacaoDtos.EmblemaDto;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Novidades;
import br.com.treinos.api.gamificacao.GamificacaoDtos.PaginaDoExtrato;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Participacao;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Ranking;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Regras;
import br.com.treinos.api.gamificacao.GamificacaoDtos.Resumo;
import br.com.treinos.api.security.AcessoPausadoInterceptor;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** As rotas do próprio aluno (sempre o da sessão); a equipe usa o {@link GamificacaoController}. */
@RestController
public class AlunoGamificacaoController {

    private final GamificacaoService gamificacao;

    private final AcessoPausadoInterceptor travas;

    public AlunoGamificacaoController(GamificacaoService gamificacao, AcessoPausadoInterceptor travas) {
        this.gamificacao = gamificacao;
        this.travas = travas;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao")
    public ResponseEntity<Resumo> resumo(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.resumo(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/regras")
    public ResponseEntity<Regras> regras(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.regrasDoAluno(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/emblemas")
    public ResponseEntity<List<EmblemaDto>> emblemas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.emblemas(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/extrato")
    public ResponseEntity<PaginaDoExtrato> extrato(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                   @RequestParam(defaultValue = "0") int pagina) {
        return semCache(gamificacao.extrato(AlunoAppService.alunoDaSessao(eu), pagina));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/novidades")
    public ResponseEntity<Novidades> novidades(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.novidades(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/gamificacao/novidades/vistas")
    public ResponseEntity<Void> vistas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        gamificacao.marcarVistas(AlunoAppService.alunoDaSessao(eu));
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/gamificacao/patente/comemorada")
    public ResponseEntity<Comemoracao> comemorada(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.comemorarPatente(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/ranking")
    public ResponseEntity<Ranking> ranking(@AuthenticationPrincipal UsuarioAutenticado eu,
                                           @RequestParam(required = false) String periodo,
                                           @RequestParam(required = false) String mes) {
        return semCache(gamificacao.ranking(AlunoAppService.alunoDaSessao(eu), periodo, mes));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/gamificacao/temporadas")
    public ResponseEntity<Historico> temporadas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.temporadas(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/gamificacao/temporada/comemorada")
    public ResponseEntity<ComemoracaoDeTemporada> temporadaComemorada(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(gamificacao.comemorarTemporada(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/gamificacao/moldura")
    public ResponseEntity<Void> moldura(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid UsarMoldura corpo) {
        gamificacao.usarMolduraDaTemporada(AlunoAppService.alunoDaSessao(eu), corpo.usar());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/gamificacao/estilo-do-elo")
    public ResponseEntity<Void> estiloDoElo(@AuthenticationPrincipal UsuarioAutenticado eu,
                                            @RequestBody @Valid UsarEstiloDoElo corpo) {
        gamificacao.usarEstiloDoElo(AlunoAppService.alunoDaSessao(eu), corpo.estilo());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/gamificacao/ranking/participacao")
    public ResponseEntity<Void> participar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid Participacao corpo) {
        if (corpo.participa()) {
            travas.exigirSemTrava(eu); // a rota passa nas travas só para sair
        }
        gamificacao.participar(AlunoAppService.alunoDaSessao(eu), corpo.participa());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/gamificacao/ranking/aviso/visto")
    public ResponseEntity<Void> avisoDoRankingVisto(@AuthenticationPrincipal UsuarioAutenticado eu) {
        gamificacao.verAvisoDoRanking(AlunoAppService.alunoDaSessao(eu));
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/gamificacao/avisos")
    public ResponseEntity<Void> avisos(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid Avisos corpo) {
        gamificacao.avisar(AlunoAppService.alunoDaSessao(eu), corpo.avisar());
        return ResponseEntity.noContent().build();
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
