package br.com.treinos.api.notas;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.notas.NotaDeExercicioDtos.LoteNotasRequest;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotasDoAlunoResponse;
import br.com.treinos.api.notas.NotaDeExercicioDtos.UltimasNotasResponse;
import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * O aluno escreve (e apaga) notas nos exercícios do treino, inclusive sem internet (o app envia na mesma fila das séries).
 * Sempre o aluno da sessão. Como as sessões concluídas, só responde com {@code TREINOS_RETORNO_HABILITADO=true}.
 */
@ExigeRetorno
@RestController
@RequestMapping("/aluno/notas-de-exercicio")
public class AlunoNotasDeExercicioController {

    private final NotaDeExercicioService notas;

    public AlunoNotasDeExercicioController(NotaDeExercicioService notas) {
        this.notas = notas;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    public LoteResponse lote(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid LoteNotasRequest request) {
        return notas.receber(eu.consultoriaId(), AlunoAppService.alunoDaSessao(eu), request.registros());
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public NotasDoAlunoResponse notas(@AuthenticationPrincipal UsuarioAutenticado eu,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return notas.doAlunoDaSessao(AlunoAppService.alunoDaSessao(eu), de, ate);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/ultimas")
    public UltimasNotasResponse ultimas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return notas.ultimasDoAlunoDaSessao(AlunoAppService.alunoDaSessao(eu));
    }
}
