package br.com.treinos.api.satisfacao;

import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.Pendente;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.RespostaRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Pesquisa de satisfação, lado do aluno: sempre o aluno da sessão; o convite vem do servidor, nunca do corpo. */
@RestController
public class SatisfacaoAlunoController {

    private final SatisfacaoAlunoService satisfacao;

    public SatisfacaoAlunoController(SatisfacaoAlunoService satisfacao) {
        this.satisfacao = satisfacao;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/satisfacao/pendente")
    public ResponseEntity<Pendente> pendente(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(satisfacao.pendente(AlunoAppService.alunoDaSessao(eu)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/satisfacao/adiar")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void adiar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        satisfacao.adiar(AlunoAppService.alunoDaSessao(eu));
    }

    /** 201 na primeira vez; 200 no reenvio do mesmo convite (sem gravar de novo). */
    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/satisfacao/responder")
    public ResponseEntity<Void> responder(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody RespostaRequest r) {
        boolean criada = satisfacao.responder(AlunoAppService.alunoDaSessao(eu), r);
        return ResponseEntity.status(criada ? HttpStatus.CREATED : HttpStatus.OK).build();
    }
}
