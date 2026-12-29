package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.InscricaoDtos.ContatoRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.Destaques;
import br.com.treinos.api.inscricoes.InscricaoDtos.DestaquesRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * "Para fazer agora", resultado do contato e perguntas em destaque. Ler com {@code INSCRICAO_LER}; registrar e escolher
 * com {@code INSCRICAO_ALTERAR}.
 */
@RestController
@RequestMapping("/inscricoes")
public class CrmDoDiaController {

    private final ParaFazerAgoraService paraFazer;
    private final ContatosService contatos;
    private final DestaquesDaInscricao destaques;

    CrmDoDiaController(ParaFazerAgoraService paraFazer, ContatosService contatos, DestaquesDaInscricao destaques) {
        this.paraFazer = paraFazer;
        this.contatos = contatos;
        this.destaques = destaques;
    }

    /** {@code tamanho} padrão 5 (o bloco no topo); "Ver todos" pede páginas maiores (até 100). */
    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/para-fazer")
    public ParaFazerAgoraService.ParaFazer paraFazer(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                     @RequestParam(defaultValue = "false") boolean meus,
                                                     @RequestParam(defaultValue = "0") int pagina,
                                                     @RequestParam(defaultValue = "5") int tamanho) {
        return paraFazer.listar(meus ? eu.usuarioId() : null, pagina, tamanho);
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PostMapping("/{id}/contatos")
    public InscricaoDetalhe contato(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                    @RequestBody @Valid ContatoRequest request) {
        return contatos.registrar(id, request, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER')")
    @GetMapping("/destaques")
    public Destaques destaques() {
        return destaques.ler();
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_ALTERAR')")
    @PutMapping("/destaques")
    public Destaques escolherDestaques(@RequestBody @Valid DestaquesRequest request) {
        return destaques.escolher(request.perguntaIds());
    }
}
