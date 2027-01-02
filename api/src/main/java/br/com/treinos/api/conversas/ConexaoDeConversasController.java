package br.com.treinos.api.conversas;

import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.conversas.ConversasDtos.CadastroRequest;
import br.com.treinos.api.conversas.ConversasDtos.ConexaoRequest;
import br.com.treinos.api.conversas.ConversasDtos.ConexaoResponse;
import br.com.treinos.api.conversas.ConversasDtos.InicioDoCadastro;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** A conexão do WhatsApp das conversas: só o perfil Administrador (ter {@code WHATSAPP_ALTERAR} não basta). */
@RestController
@ExigeConversas
public class ConexaoDeConversasController {

    private static final String PERMISSAO = "hasAuthority('PERM_WHATSAPP_ALTERAR')";

    private final ConexaoDeConversasService servico;
    private final MarcaService marcas;

    public ConexaoDeConversasController(ConexaoDeConversasService servico, MarcaService marcas) {
        this.servico = servico;
        this.marcas = marcas;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/whatsapp/conversas/conexao")
    public ResponseEntity<ConexaoResponse> conexao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        marcas.exigirAdministrador(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.obter());
    }

    @PreAuthorize(PERMISSAO)
    @PutMapping("/whatsapp/conversas/conexao")
    public ResponseEntity<ConexaoResponse> conectar(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                    @Valid @RequestBody ConexaoRequest r) {
        marcas.exigirAdministrador(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.conectarComToken(eu.usuarioId(), r));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/whatsapp/conversas/conexao/inicio")
    public ResponseEntity<InicioDoCadastro> iniciarCadastro(@AuthenticationPrincipal UsuarioAutenticado eu) {
        marcas.exigirAdministrador(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.iniciarCadastro(eu.usuarioId()));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/whatsapp/conversas/conexao/cadastro")
    public ResponseEntity<ConexaoResponse> concluirCadastro(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                            @Valid @RequestBody CadastroRequest r) {
        marcas.exigirAdministrador(eu.usuarioId());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(servico.concluirCadastro(eu.usuarioId(), r));
    }

    @PreAuthorize(PERMISSAO)
    @DeleteMapping("/whatsapp/conversas/conexao")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void desconectar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam(required = false) Long versao) {
        marcas.exigirAdministrador(eu.usuarioId());
        servico.desconectar(versao);
    }
}
