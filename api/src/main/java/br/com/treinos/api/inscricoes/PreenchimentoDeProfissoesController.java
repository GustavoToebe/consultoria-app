package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.PreenchimentoDeProfissoes.ProfissoesPreenchidas;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** Lê anamnese (dado sensível) e inscrição e grava no cadastro: pede o que cada uma pede para ser lida. Fica aqui porque lê dos dois módulos. */
@RestController
public class PreenchimentoDeProfissoesController {

    private final PreenchimentoDeProfissoes preenchimento;

    public PreenchimentoDeProfissoesController(PreenchimentoDeProfissoes preenchimento) {
        this.preenchimento = preenchimento;
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_ALTERAR') and hasAuthority('PERM_ANAMNESE_LER') "
            + "and hasAuthority('PERM_ALUNO_SENSIVEL_LER') and hasAuthority('PERM_INSCRICAO_LER')")
    @PostMapping("/alunos/profissoes/preencher")
    public ProfissoesPreenchidas preencher() {
        return preenchimento.preencher();
    }
}
