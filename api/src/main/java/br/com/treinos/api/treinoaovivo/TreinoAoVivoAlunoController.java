package br.com.treinos.api.treinoaovivo;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Preferencia;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Sinal;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Sinal de treino em andamento e a escolha de enviá-lo: sempre o aluno da sessão, nunca um id do cliente. */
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

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/treino-ao-vivo/preferencia")
    public Preferencia preferencia(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return servico.preferencia(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/treino-ao-vivo/preferencia")
    public Preferencia definirPreferencia(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid Preferencia pedido) {
        return servico.definirPreferencia(AlunoAppService.alunoDaSessao(eu), pedido.ligado());
    }
}
