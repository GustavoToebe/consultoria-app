package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.sessoesconcluidas.TreinosConcluidosService.Filtros;
import br.com.treinos.api.sessoesconcluidas.TreinosConcluidosService.PaginaDeTreinosConcluidos;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Lista do quadro "Concluídos" do Início (Frente 5): os treinos concluídos dos últimos 7 dias dos alunos ativos do escopo
 * ({@code meus=true} só os de quem pede; com a trava "só os próprios alunos", sempre). A guarda é a do bloco Treinos do
 * Início ({@code REGISTRO_LER} + {@code ALUNO_LER}); só com {@code TREINOS_RETORNO_HABILITADO}. Página começa em 0.
 */
@ExigeRetorno
@RestController
public class TreinosConcluidosController {

    private final TreinosConcluidosService treinos;

    public TreinosConcluidosController(TreinosConcluidosService treinos) {
        this.treinos = treinos;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/treinos-concluidos")
    public ResponseEntity<PaginaDeTreinosConcluidos> listar(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                            @RequestParam(defaultValue = "false") boolean meus,
                                                            @RequestParam(required = false) UUID alunoId,
                                                            @RequestParam(required = false) UUID tagId,
                                                            @RequestParam(defaultValue = "false") boolean comRecorde,
                                                            @RequestParam(defaultValue = "false") boolean comObservacao,
                                                            @RequestParam(defaultValue = "0") int pagina,
                                                            @RequestParam(defaultValue = "" + TreinosConcluidosService.TAMANHO_PADRAO) int tamanho) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(treinos.listar(AlunosDoEscopo.responsavel(meus, eu.usuarioId()),
                new Filtros(alunoId, tagId, comRecorde, comObservacao), pagina, tamanho));
    }
}
