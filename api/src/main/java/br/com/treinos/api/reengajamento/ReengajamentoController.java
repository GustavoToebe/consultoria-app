package br.com.treinos.api.reengajamento;

import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.reengajamento.ReengajamentoService.ConfiguracaoRequest;
import br.com.treinos.api.reengajamento.ReengajamentoService.ConfiguracaoResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Reengajamento automático: o texto vai a todos os alunos e não é assunto do financeiro, então segue a regra da Marca
 * ({@code MARCA_ALTERAR} e perfil Administrador, para ler e para mudar; decisão do Gustavo em 05/12, sem permissão nova).
 * Sem {@code @ExigePagamentos}: não depende do Financeiro ligado.
 */
@RestController
public class ReengajamentoController {

    private static final String PERMISSAO = "hasAuthority('PERM_MARCA_ALTERAR')";

    private final ReengajamentoService reengajamento;
    private final MarcaService marcas;

    public ReengajamentoController(ReengajamentoService reengajamento, MarcaService marcas) {
        this.reengajamento = reengajamento;
        this.marcas = marcas;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/reengajamento/configuracao")
    public ConfiguracaoResponse obter(@AuthenticationPrincipal UsuarioAutenticado eu) {
        marcas.exigirAdministrador(eu.usuarioId());
        return reengajamento.obter();
    }

    @PreAuthorize(PERMISSAO)
    @PutMapping("/reengajamento/configuracao")
    public ConfiguracaoResponse salvar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody ConfiguracaoRequest r) {
        marcas.exigirAdministrador(eu.usuarioId());
        return reengajamento.salvar(r);
    }
}
