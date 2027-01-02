package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoDtos.OrientacaoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.OrientacaoResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Orientações da consultoria, no Planejamento. */
@RestController
public class OrientacaoController {

    private final OrientacaoService orientacoes;

    public OrientacaoController(OrientacaoService orientacoes) {
        this.orientacoes = orientacoes;
    }

    @PreAuthorize("hasAuthority('PERM_MODELO_LER')")
    @GetMapping("/planejamento/orientacoes")
    public List<OrientacaoResponse> listar() {
        return orientacoes.listar();
    }

    @PreAuthorize("hasAuthority('PERM_MODELO_LER') and hasAuthority('PERM_MODELO_ALTERAR')")
    @PutMapping("/planejamento/orientacoes")
    public List<OrientacaoResponse> salvar(@RequestBody @Valid OrientacaoRequest request,
                                           @AuthenticationPrincipal UsuarioAutenticado eu) {
        return orientacoes.salvar(request, eu.usuarioId());
    }
}
