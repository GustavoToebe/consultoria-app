package br.com.treinos.api.atencao;

import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Avisos;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Marcadas;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.MarcarVistas;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Avisos de nota no treino (D7): o que o aluno escreveu num treino; com {@code ALUNO_SENSIVEL_LER} vem um trecho curto da nota e se ela
 * menciona dor (sem ela os dois são nulos); o texto inteiro só em {@code GET /alunos/{id}/notas-de-exercicio}.
 * Desligado com a chave das regras de atenção, 503.
 */
@RestController
@ExigeRegrasAtencao
public class AvisosDeNotaNoTreinoController {

    private final AvisosDeNotaNoTreinoService avisos;

    public AvisosDeNotaNoTreinoController(AvisosDeNotaNoTreinoService avisos) {
        this.avisos = avisos;
    }

    /** Dos últimos 14 dias (ou dos últimos {@code dias}, de 1 a 14), de alunos ativos, até 50 (os não vistos com dor primeiro), com o total para ver; {@code meus=true} só os alunos do responsável autenticado. */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping("/notas-de-exercicio/avisos")
    public Avisos avisos(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam(defaultValue = "false") boolean meus,
                         @RequestParam(defaultValue = "14") int dias) {
        return avisos.listar(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()), dias);
    }

    /** "Marcar como vista" para a equipe toda (idempotente; guarda quem deu). A mesma permissão de reagir ao registro do aluno. */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_REAGIR')")
    @PutMapping("/notas-de-exercicio/avisos/{id}/visto")
    public ResponseEntity<Void> marcarVista(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        avisos.marcarVista(id, eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    /** Desfaz o "visto". */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_REAGIR')")
    @DeleteMapping("/notas-de-exercicio/avisos/{id}/visto")
    public ResponseEntity<Void> desmarcarVista(@PathVariable UUID id) {
        avisos.desmarcarVista(id);
        return ResponseEntity.noContent().build();
    }

    /**
     * "Marcar todas como vistas": os avisos da lista (até 100), menos os de nota que menciona dor (voltam em {@code mantidasPorDor}).
     * A resposta diz quais falam em dor, dado de saúde: exige também {@code ALUNO_SENSIVEL_LER}.
     */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_REAGIR') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @PostMapping("/notas-de-exercicio/avisos/vistas")
    public Marcadas marcarVistas(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid MarcarVistas corpo) {
        return avisos.marcarVistas(corpo.ids(), eu.usuarioId());
    }
}
