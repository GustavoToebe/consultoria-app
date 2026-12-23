package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.AgendaDtos.CompromissoDoAluno;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import jakarta.validation.Valid;
import java.util.UUID;
import br.com.treinos.api.agenda.AgendaDtos.ConfirmacaoRequest;
import java.util.List;

/** Os próximos compromissos do aluno da sessão: ele só lê e responde "Vou" / "Não posso" (não marca nem escolhe horário). */
@RestController
public class AlunoCompromissosController {

    private final AgendaService agenda;

    public AlunoCompromissosController(AgendaService agenda) {
        this.agenda = agenda;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/compromissos")
    public List<CompromissoDoAluno> proximos(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return agenda.doAluno(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/compromissos/{id}/confirmacao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                          @RequestBody @Valid ConfirmacaoRequest request) {
        agenda.confirmar(AlunoAppService.alunoDaSessao(eu), id, request.resposta(), request.inicio());
    }
}
