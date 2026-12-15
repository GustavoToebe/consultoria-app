package br.com.treinos.api.painel;

import br.com.treinos.api.painel.PainelService.PainelTreinador;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class PainelTreinadorController {

    private final PainelService painel;
    private final SemRegistroService semRegistro;

    public PainelTreinadorController(PainelService painel, SemRegistroService semRegistro) {
        this.painel = painel;
        this.semRegistro = semRegistro;
    }

    @PreAuthorize("hasAuthority('PERM_PAINEL_VER')")
    @GetMapping("/painel")
    public PainelTreinador painel(@org.springframework.web.bind.annotation.RequestParam(defaultValue="false") boolean meus,
                                  @org.springframework.web.bind.annotation.RequestParam(defaultValue="7") int dias) {
        return painel.painel(meus, dias);
    }

    /** Contadores do menu lateral: quem vê um deles entra; o que não pode ver vem nulo ({@link PainelService#contadoresDoMenu}). */
    @PreAuthorize("hasAuthority('PERM_PAINEL_VER') or hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/painel/contadores-menu")
    public PainelService.ContadoresDoMenu contadoresDoMenu(@org.springframework.web.bind.annotation.RequestParam(defaultValue = "false") boolean meus,
                                                          @org.springframework.web.bind.annotation.RequestParam(defaultValue = "7") int dias) {
        return painel.contadoresDoMenu(meus, dias);
    }

    /** Tela "Sem registro": a lista inteira pela regra do cartão do Início, as mesmas permissões dele ({@link SemRegistroService}). */
    @PreAuthorize("hasAuthority('PERM_PAINEL_VER') and hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/painel/sem-registro")
    public SemRegistroService.Tela semRegistro(@org.springframework.web.bind.annotation.RequestParam(defaultValue = "false") boolean meus,
                                               @org.springframework.web.bind.annotation.RequestParam(defaultValue = "7") int dias) {
        return semRegistro.tela(meus, dias);
    }
}
