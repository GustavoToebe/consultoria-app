package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** "Respostas da inscrição" na ficha do aluno: só leitura. */
@RestController
public class InscricaoDaFichaController {

    private final InscricaoService inscricoes;

    public InscricaoDaFichaController(InscricaoService inscricoes) {
        this.inscricoes = inscricoes;
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/alunos/{alunoId}/inscricao")
    public InscricaoDetalhe inscricaoDoAluno(@PathVariable UUID alunoId) {
        return inscricoes.doAluno(alunoId);
    }
}
