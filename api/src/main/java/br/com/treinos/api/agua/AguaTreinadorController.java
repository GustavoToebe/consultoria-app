package br.com.treinos.api.agua;

import br.com.treinos.api.agua.AguaDoDiaDtos.AguaRegistrada;
import br.com.treinos.api.agua.AguaDoDiaDtos.MetaDoTreinador;
import br.com.treinos.api.agua.AguaDoDiaDtos.MetaDoTreinadorRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Água que um aluno marcou, vista pela equipe (dado de dieta: exige também a permissão sensível), e a meta de água que o
 * treinador define para ele sem precisar de dieta (lê com {@code DIETA_LER}, escreve com {@code DIETA_ALTERAR}). Outra consultoria = 404.
 */
@RestController
@RequestMapping("/alunos/{alunoId}/agua")
public class AguaTreinadorController {

    private final AguaDoDiaService agua;
    private final MetaDeAguaDoTreinadorService metas;

    public AguaTreinadorController(AguaDoDiaService agua, MetaDeAguaDoTreinadorService metas) {
        this.agua = agua;
        this.metas = metas;
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping
    public List<AguaRegistrada> registros(@PathVariable UUID alunoId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return agua.doAluno(alunoId, de, ate);
    }

    @PreAuthorize("hasAuthority('PERM_DIETA_LER')")
    @GetMapping("/meta")
    public MetaDoTreinador meta(@PathVariable UUID alunoId) {
        return metas.doAluno(alunoId);
    }

    /** Define ou troca a meta (100 a 20.000 ml); repetir o mesmo valor não muda nada. */
    @PreAuthorize("hasAuthority('PERM_DIETA_ALTERAR')")
    @PutMapping("/meta")
    public MetaDoTreinador definirMeta(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID alunoId,
                                       @RequestBody MetaDoTreinadorRequest request) {
        // Sessão de suporte da Central não é um usuário do banco: fica sem autor gravado.
        return metas.definir(alunoId, request.metaMl(), eu.suporteId() == null ? eu.usuarioId() : null);
    }

    @PreAuthorize("hasAuthority('PERM_DIETA_ALTERAR')")
    @DeleteMapping("/meta")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removerMeta(@PathVariable UUID alunoId) {
        metas.remover(alunoId);
    }
}
