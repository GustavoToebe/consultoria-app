package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** "Respostas da inscrição" na ficha do aluno: só leitura. */
@RestController
public class InscricaoDaFichaController {

    private final InscricaoService inscricoes;
    private final AlunoRepository alunos;

    public InscricaoDaFichaController(InscricaoService inscricoes, AlunoRepository alunos) {
        this.inscricoes = inscricoes;
        this.alunos = alunos;
    }

    @PreAuthorize("hasAuthority('PERM_INSCRICAO_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/alunos/{alunoId}/inscricao")
    public ResponseEntity<InscricaoDetalhe> inscricaoDoAluno(@PathVariable UUID alunoId) {
        if (alunos.findById(alunoId).isEmpty()) throw InscricaoService.naoEncontrada();
        // Aluno sem inscrição não é erro: 204, para a ficha não registrar 404 em todo cadastro feito à mão.
        return inscricoes.doAluno(alunoId).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }
}
