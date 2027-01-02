package br.com.treinos.api.notificacoes;

import br.com.treinos.api.notificacoes.NotificacaoService.Contagem;
import br.com.treinos.api.notificacoes.NotificacaoService.Lista;
import br.com.treinos.api.notificacoes.NotificacaoService.PreferenciasDoSino;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

/**
 * O sino do treinador e do aluno: sempre o usuário da sessão, nunca um id de usuário vindo do cliente. Sem permissão granular (é a caixa
 * de entrada da própria conta); o item de outro usuário ou de outra consultoria responde 404. Nada de log com texto.
 */
@RestController
public class NotificacoesController {

    private final NotificacaoService notificacoes;

    public NotificacoesController(NotificacaoService notificacoes) {
        this.notificacoes = notificacoes;
    }

    /** {@code limite} 1 a 100 (padrão 30); cursor = {@code antes} e {@code antesId} (data e id do último item da página anterior). */
    @PreAuthorize("hasAnyRole('TREINADOR','ALUNO')")
    @GetMapping("/notificacoes")
    public Lista listar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam(required = false) Integer limite,
                        @RequestParam(required = false) Instant antes,
                        @RequestParam(required = false) UUID antesId) {
        return notificacoes.listar(eu.usuarioId(), eu.papel(), eu.suporte(), limite, antes, antesId);
    }

    @PreAuthorize("hasAnyRole('TREINADOR','ALUNO')")
    @GetMapping("/notificacoes/contagem")
    public Contagem contar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return notificacoes.contar(eu.usuarioId(), eu.papel(), eu.suporte());
    }

    @PreAuthorize("hasAnyRole('TREINADOR','ALUNO')")
    @PostMapping("/notificacoes/{id}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarLida(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        notificacoes.marcarLida(eu.usuarioId(), eu.papel(), eu.suporte(), id);
    }

    /** "Marcar como não lida": desfaz a leitura do próprio item. Idempotente, com o mesmo 404 de marcar. */
    @PreAuthorize("hasAnyRole('TREINADOR','ALUNO')")
    @DeleteMapping("/notificacoes/{id}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desmarcarLida(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        notificacoes.desmarcarLida(eu.usuarioId(), eu.papel(), eu.suporte(), id);
    }

    /** O que a própria conta quer ver no sino (os avisos da equipe que dá para desligar). */
    @PreAuthorize("hasRole('TREINADOR')")
    @GetMapping("/notificacoes/preferencias")
    public PreferenciasDoSino preferencias(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return notificacoes.preferencias(eu.usuarioId());
    }

    @PreAuthorize("hasRole('TREINADOR')")
    @PutMapping("/notificacoes/preferencias")
    public PreferenciasDoSino salvarPreferencias(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                 @RequestBody PreferenciasDoSino corpo) {
        return notificacoes.alterarPreferencias(eu.usuarioId(), corpo);
    }

    @PreAuthorize("hasAnyRole('TREINADOR','ALUNO')")
    @PostMapping("/notificacoes/lidas")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void marcarTodas(@AuthenticationPrincipal UsuarioAutenticado eu) {
        notificacoes.marcarTodas(eu.usuarioId(), eu.papel(), eu.suporte());
    }
}
