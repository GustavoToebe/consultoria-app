package br.com.treinos.api.marcacaodieta;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.LoteMarcacaoRequest;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.MarcacoesDaDieta;
import br.com.treinos.api.marcacaodieta.MarcacaoDaDietaDtos.PreferenciaRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

/**
 * O aluno marca os alimentos da dieta que comeu no dia, inclusive sem internet (o app envia na mesma fila da água), e liga
 * ou desliga a marcação. Sempre o aluno da sessão. A rota não depende da dieta publicada (o dia já marcado continua seu).
 */
@RestController
@RequestMapping("/aluno/marcacoes-da-dieta")
public class AlunoMarcacaoDaDietaController {

    private final MarcacaoDaDietaService marcacoes;

    public AlunoMarcacaoDaDietaController(MarcacaoDaDietaService marcacoes) {
        this.marcacoes = marcacoes;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    public LoteResponse lote(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid LoteMarcacaoRequest request) {
        return marcacoes.receber(eu.consultoriaId(), AlunoAppService.alunoDaSessao(eu), request.registros());
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public MarcacoesDaDieta marcacoes(@AuthenticationPrincipal UsuarioAutenticado eu,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return marcacoes.doAlunoDaSessao(AlunoAppService.alunoDaSessao(eu), de, ate);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/preferencia")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void preferencia(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid PreferenciaRequest request) {
        marcacoes.definirPreferencia(eu.consultoriaId(), AlunoAppService.alunoDaSessao(eu), request.ativa(),
                request.alteradoNoAparelhoEm());
    }
}
