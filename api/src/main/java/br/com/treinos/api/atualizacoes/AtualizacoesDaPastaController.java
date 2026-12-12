package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.pastas.PastaDtos.PastaResumo;
import br.com.treinos.api.pastas.PastaService;
import br.com.treinos.api.questionarios.dto.QuestionarioDtos.EscolhaRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * A lista de atualizações da pasta (plano atualizacoes-recorrentes-11-12.md, 2.5). Sob {@code /pastas/{id}}: a trava "só os
 * próprios alunos" e o 404 de outra consultoria vêm da pasta. As escritas devolvem o resumo da pasta, com os itens.
 */
@RestController
public class AtualizacoesDaPastaController {
    private final AtualizacoesDaPasta atualizacoes;
    private final PastaService pastas;

    public AtualizacoesDaPastaController(AtualizacoesDaPasta atualizacoes, PastaService pastas) {
        this.atualizacoes = atualizacoes;
        this.pastas = pastas;
    }

    @PreAuthorize("hasAuthority('PERM_PASTA_ALTERAR')")
    @PostMapping("/pastas/{id}/atualizacoes/itens")
    public PastaResumo adicionar(@PathVariable UUID id, @RequestBody AtualizacoesDaPasta.ItemRequest r) {
        atualizacoes.adicionar(id, r);
        return pastas.resumo(id);
    }

    @PreAuthorize("hasAuthority('PERM_PASTA_ALTERAR')")
    @PutMapping("/pastas/{id}/atualizacoes/itens/{itemId}")
    public PastaResumo trocarQuestionario(@PathVariable UUID id, @PathVariable UUID itemId,
                                          @RequestBody AtualizacoesDaPasta.TrocaDeQuestionario r) {
        atualizacoes.trocarQuestionario(id, itemId, r.questionarioId());
        return pastas.resumo(id);
    }

    @PreAuthorize("hasAuthority('PERM_PASTA_ALTERAR')")
    @DeleteMapping("/pastas/{id}/atualizacoes/itens/{itemId}")
    public PastaResumo remover(@PathVariable UUID id, @PathVariable UUID itemId) {
        atualizacoes.remover(id, itemId);
        return pastas.resumo(id);
    }

    /** As ocorrências da pasta em ordem de data, com a fase de cada uma (a linha do tempo da Folha). */
    @PreAuthorize("hasAuthority('PERM_ATUALIZACAO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping("/pastas/{id}/atualizacoes")
    public List<AtualizacoesDaPasta.Ocorrencia> ocorrencias(@PathVariable UUID id) {
        return atualizacoes.ocorrencias(id);
    }

    /**
     * shortcut: rota do app instalado sem OTA (D15): troca o questionário do item "No fim do período" (auditoria
     * {@code PASTA_QUESTIONARIO_ALTERADO}, como antes). Sai no passo 5, quando os aparelhos estiverem no app novo.
     */
    @PreAuthorize("hasAuthority('PERM_PASTA_ALTERAR')")
    @PutMapping("/pastas/{id}/questionario")
    public PastaResumo trocarQuestionarioDoFim(@PathVariable UUID id, @RequestBody EscolhaRequest r) {
        atualizacoes.trocarQuestionarioDoFim(id, r.questionarioId());
        return pastas.resumo(id);
    }
}
