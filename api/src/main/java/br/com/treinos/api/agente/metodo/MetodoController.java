package br.com.treinos.api.agente.metodo;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.identidade.Secao;
import br.com.treinos.api.agente.metodo.MetodoDtos.Aceitar;
import br.com.treinos.api.agente.metodo.MetodoDtos.ComoEuTrabalho;
import br.com.treinos.api.agente.metodo.MetodoDtos.LigarSugestoes;
import br.com.treinos.api.agente.metodo.MetodoDtos.SalvarSecao;
import br.com.treinos.api.agente.metodo.MetodoDtos.Sugestao;
import br.com.treinos.api.agente.metodo.MetodoDtos.Sugestoes;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** "Como eu trabalho" e "O que o Over percebeu". Mesmas permissões das fontes: quem edita vê; gravar é de quem altera a marca. */
@RestController
@ExigeAgente
public class MetodoController {

    private static final String VER = "hasAuthority('PERM_TREINO_ALTERAR') or hasAuthority('PERM_DIETA_ALTERAR') "
            + "or hasAuthority('PERM_MARCA_ALTERAR')";
    private static final String GRAVAR = "hasAuthority('PERM_MARCA_ALTERAR') and hasAuthority('PERM_AGENTE_USAR')";

    private final MemoriaDoAgente memoria;
    private final SugestoesDoAgente sugestoes;

    public MetodoController(MemoriaDoAgente memoria, SugestoesDoAgente sugestoes) {
        this.memoria = memoria;
        this.sugestoes = sugestoes;
    }

    @PreAuthorize(VER)
    @GetMapping("/agente/como-eu-trabalho")
    public ComoEuTrabalho comoEuTrabalho() {
        var secoes = memoria.comoEuTrabalho();
        int total = (int) secoes.stream().mapToLong(s -> s.texto().lines().count()).sum();
        return new ComoEuTrabalho(secoes, total, MemoriaDoAgente.PREFERENCIAS_MAXIMAS, ComecoRapido.PERGUNTAS);
    }

    @PreAuthorize(GRAVAR)
    @PutMapping("/agente/como-eu-trabalho/{secao}")
    public MemoriaDoAgente.TextoDaSecao salvarSecao(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable Secao secao,
                                                    @RequestBody @Valid SalvarSecao corpo) {
        return memoria.salvarSecao(secao, corpo.texto(), corpo.versao(), eu.usuarioId());
    }

    @PreAuthorize(VER)
    @GetMapping("/agente/sugestoes")
    public Sugestoes sugestoes() {
        return sugestoes.listar();
    }

    @PreAuthorize(GRAVAR)
    @PutMapping("/agente/sugestoes/ativas")
    public Sugestoes ligar(@RequestBody @Valid LigarSugestoes corpo) {
        memoria.ligarSugestoes(corpo.ativas());
        return sugestoes.listar();
    }

    @PreAuthorize(GRAVAR)
    @PostMapping("/agente/sugestoes/{id}/aceitar")
    public Sugestao aceitar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                            @RequestBody(required = false) @Valid Aceitar corpo) {
        return sugestoes.aceitar(id, corpo == null ? null : corpo.secao(), corpo == null ? null : corpo.texto(), eu.usuarioId());
    }

    @PreAuthorize(GRAVAR)
    @PostMapping("/agente/sugestoes/{id}/recusar")
    public ResponseEntity<Void> recusar(@PathVariable UUID id) {
        sugestoes.recusar(id);
        return ResponseEntity.noContent().build();
    }
}
