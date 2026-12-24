package br.com.treinos.api.treinoaovivo;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Sinal;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Sinal de treino em andamento: sempre o aluno da sessão, nunca um id do cliente. */
@RestController
@ExigeRetorno
public class TreinoAoVivoAlunoController {

    private final TreinoAoVivoService servico;

    public TreinoAoVivoAlunoController(TreinoAoVivoService servico) {
        this.servico = servico;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/treino-ao-vivo")
    public ResponseEntity<Void> sinal(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid Sinal sinal) {
        servico.sinal(AlunoAppService.alunoDaSessao(eu), sinal);
        return ResponseEntity.noContent().build();
    }
}
