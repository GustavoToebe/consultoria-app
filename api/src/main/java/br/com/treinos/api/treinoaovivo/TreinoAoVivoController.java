package br.com.treinos.api.treinoaovivo;

import br.com.treinos.api.retorno.ExigeRetorno;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Agora;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.DoAluno;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** "Treinando agora": a leitura da equipe (o sinal do aluno é o {@link TreinoAoVivoAlunoController}). */
@RestController
@ExigeRetorno
public class TreinoAoVivoController {

    private final TreinoAoVivoService servico;

    public TreinoAoVivoController(TreinoAoVivoService servico) {
        this.servico = servico;
    }

    @PreAuthorize("hasAuthority('PERM_PAINEL_VER') and hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/painel/treinando-agora")
    public Agora treinandoAgora(@RequestParam(defaultValue = "false") boolean meus, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return servico.agora(meus, eu.usuarioId());
    }

    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/alunos/{alunoId}/treino-ao-vivo")
    public DoAluno doAluno(@PathVariable UUID alunoId) {
        return servico.doAluno(alunoId);
    }
}
