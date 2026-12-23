package br.com.treinos.api.automacoes;

import br.com.treinos.api.automacoes.AutomacoesDtos.Mensagem;
import br.com.treinos.api.automacoes.AutomacoesDtos.ResponderRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** As mensagens das Automações que o próprio aluno recebeu (sempre o da sessão) e as respostas dele, que só a equipe vê. */
@RestController
public class AlunoAutomacoesController {

    private final AutomacoesService automacoes;

    public AlunoAutomacoesController(AutomacoesService automacoes) {
        this.automacoes = automacoes;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/mensagens")
    public List<Mensagem> mensagens(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return automacoes.mensagens(eu.usuarioId());
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/mensagens/{id}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void lida(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        automacoes.lida(eu.usuarioId(), id);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/mensagens/{id}/respostas")
    public Mensagem responder(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                              @Valid @RequestBody ResponderRequest r) {
        return automacoes.responderComoAluno(eu.usuarioId(), id, r);
    }
}
