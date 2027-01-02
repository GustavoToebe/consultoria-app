package br.com.treinos.api.conversas;

import br.com.treinos.api.conversas.ConversasDtos.ArquivarRequest;
import br.com.treinos.api.conversas.ConversasDtos.BuscarRequest;
import br.com.treinos.api.conversas.ConversasDtos.ContadoresResponse;
import br.com.treinos.api.conversas.ConversasDtos.ConversaResumo;
import br.com.treinos.api.conversas.ConversasDtos.CriarInteressadoRequest;
import br.com.treinos.api.conversas.ConversasDtos.EnviarRequest;
import br.com.treinos.api.conversas.ConversasDtos.Filtro;
import br.com.treinos.api.conversas.ConversasDtos.ListaResponse;
import br.com.treinos.api.conversas.ConversasDtos.MensagemResponse;
import br.com.treinos.api.conversas.ConversasDtos.MensagensResponse;
import br.com.treinos.api.conversas.ConversasDtos.PorCadastroRequest;
import br.com.treinos.api.conversas.ConversasDtos.PorCadastroResponse;
import br.com.treinos.api.conversas.ConversasDtos.SituacaoResponse;
import br.com.treinos.api.conversas.ConversasDtos.SobreResponse;
import br.com.treinos.api.conversas.ConversasDtos.VincularRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

/** Lista, conversa e resposta. Nada de texto, telefone ou nome no endereço; nada em cache. */
@RestController
@ExigeConversas
public class ConversasController {

    private static final String VER = "hasAuthority('PERM_WHATSAPP_CONVERSAS_VER')";
    private static final String RESPONDER = "hasAuthority('PERM_WHATSAPP_CONVERSAS_RESPONDER')";

    private final ConversasService servico;
    private final SobreAConversaService sobre;

    public ConversasController(ConversasService servico, SobreAConversaService sobre) {
        this.servico = servico;
        this.sobre = sobre;
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas")
    public ResponseEntity<ListaResponse> listar(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                @RequestParam(defaultValue = "TODAS") Filtro filtro,
                                                @RequestParam(required = false) String cursor) {
        return semCache(servico.listar(eu.usuarioId(), filtro, cursor));
    }

    @PreAuthorize(VER)
    @PostMapping("/whatsapp/conversas/buscar")
    public ResponseEntity<ListaResponse> buscar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody BuscarRequest r) {
        return semCache(servico.buscar(eu.usuarioId(), r.termo()));
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/contadores")
    public ResponseEntity<ContadoresResponse> contadores(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return semCache(servico.contadores(eu.usuarioId()));
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/situacao")
    public ResponseEntity<SituacaoResponse> situacao() {
        return semCache(servico.situacao());
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/{id}")
    public ResponseEntity<ConversaResumo> obter(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return semCache(servico.obter(eu.usuarioId(), id));
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/{id}/mensagens")
    public ResponseEntity<MensagensResponse> mensagens(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                       @RequestParam(required = false) String antes,
                                                       @RequestParam(required = false) Instant depois) {
        return semCache(servico.mensagens(eu.usuarioId(), id, antes, depois));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/mensagens")
    public ResponseEntity<MensagemResponse> enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                   @Valid @RequestBody EnviarRequest r) {
        return semCache(servico.enviar(eu.usuarioId(), id, r));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/mensagens/{mensagemId}/reenviar")
    public ResponseEntity<MensagemResponse> reenviar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                     @PathVariable UUID mensagemId) {
        return semCache(servico.reenviar(eu.usuarioId(), id, mensagemId));
    }

    @PreAuthorize(VER)
    @PutMapping("/whatsapp/conversas/{id}/lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void lida(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        servico.marcarLida(eu.usuarioId(), id, true);
    }

    @PreAuthorize(VER)
    @PutMapping("/whatsapp/conversas/{id}/nao-lida")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void naoLida(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        servico.marcarLida(eu.usuarioId(), id, false);
    }

    @PreAuthorize(RESPONDER)
    @PutMapping("/whatsapp/conversas/{id}/arquivada")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void arquivada(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                          @Valid @RequestBody ArquivarRequest r) {
        servico.arquivar(eu.usuarioId(), id, r.arquivada());
    }

    /** Liga à mão (aluno ou interessado) ou, com o corpo vazio, desfaz; devolve a conversa como ficou. */
    @PreAuthorize(RESPONDER)
    @PutMapping("/whatsapp/conversas/{id}/vinculo")
    public ResponseEntity<ConversaResumo> vincular(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                   @RequestBody VincularRequest r) {
        return semCache(servico.vincular(eu.usuarioId(), id, r.alunoId(), r.inscricaoId()));
    }

    @PreAuthorize(VER)
    @GetMapping("/whatsapp/conversas/{id}/sobre")
    public ResponseEntity<SobreResponse> sobre(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return semCache(sobre.de(eu.usuarioId(), id));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/whatsapp/conversas/{id}/esconder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void esconder(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        servico.esconder(eu.usuarioId(), id);
    }

    @PreAuthorize(RESPONDER)
    @DeleteMapping("/whatsapp/conversas/{id}/esconder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void trazerDeVolta(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        servico.trazerDeVolta(eu.usuarioId(), id);
    }

    @PreAuthorize(RESPONDER)
    @DeleteMapping("/whatsapp/conversas/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void apagar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        servico.apagar(eu.usuarioId(), id);
    }

    @PreAuthorize(RESPONDER + " and hasAuthority('PERM_INSCRICAO_ALTERAR') and hasAuthority('PERM_INSCRICAO_LER')")
    @PostMapping("/whatsapp/conversas/{id}/interessado")
    public ResponseEntity<ConversaResumo> criarInteressado(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                                           @Valid @RequestBody CriarInteressadoRequest r) {
        return semCache(servico.criarInteressado(eu.usuarioId(), id, r.nome()));
    }

    @PreAuthorize(VER)
    @PostMapping("/whatsapp/conversas/por-cadastro")
    public ResponseEntity<PorCadastroResponse> porCadastro(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                           @RequestBody PorCadastroRequest r) {
        return semCache(servico.porCadastro(eu.usuarioId(), r.alunoId(), r.inscricaoId()));
    }

    private static <T> ResponseEntity<T> semCache(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
