package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.mobilidade.PlanoMobilidadeService;
import br.com.treinos.api.planos.PlanoServiceBase;
import br.com.treinos.api.planos.dto.PlanoDtos.VersaoDetalhe;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

/**
 * Prescrição da época da atualização, para a revisão do treinador: a versão do treino, da dieta ou da mobilidade da pasta da
 * atualização que o aluno via em {@code enviada_em} ({@link PlanoServiceBase#versaoDaPastaEm}); sem envio, a de agora. Só leitura. A
 * atualização é buscada pelo {@code @TenantId} (outra consultoria = 404) e os planos, só do aluno e da pasta dela.
 */
@Service
public class PrescricaoDaEpocaService {

    /**
     * {@code referencia} = o instante usado ({@code enviada_em}, ou agora sem envio); {@code versao} nula = nada publicado até lá;
     * {@code atual} = o que está no ar na mesma pasta agora, nulo = nada.
     */
    public record Prescricao<C>(Instant referencia, VersaoDetalhe<C> versao, PlanoServiceBase.NoAr atual) {
    }

    private final AtualizacaoRepository atualizacoes;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoMobilidadeService mobilidades;

    public PrescricaoDaEpocaService(AtualizacaoRepository atualizacoes, PlanoTreinoService treinos, PlanoDietaService dietas,
                                    PlanoMobilidadeService mobilidades) {
        this.atualizacoes = atualizacoes;
        this.treinos = treinos;
        this.dietas = dietas;
        this.mobilidades = mobilidades;
    }

    @Transactional(readOnly = true)
    public Prescricao<ConteudoTreino> treino(UUID atualizacaoId) {
        return da(atualizacaoId, treinos);
    }

    @Transactional(readOnly = true)
    public Prescricao<ConteudoDieta> dieta(UUID atualizacaoId) {
        return da(atualizacaoId, dietas);
    }

    @Transactional(readOnly = true)
    public Prescricao<ConteudoMobilidade> mobilidade(UUID atualizacaoId) {
        return da(atualizacaoId, mobilidades);
    }

    private <C> Prescricao<C> da(UUID atualizacaoId, PlanoServiceBase<?, ?, C> planos) {
        Atualizacao a = atualizacoes.findById(atualizacaoId)
                .orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada."));
        Instant referencia = a.getEnviadaEm() != null ? a.getEnviadaEm() : Instant.now();
        // sem pasta não há prescrição; findByPastaId(null) viraria "pasta_id is null" e traria os planos soltos do aluno
        if (a.getPastaId() == null) {
            return new Prescricao<>(referencia, null, null);
        }
        return new Prescricao<>(referencia, planos.versaoDaPastaEm(a.getAlunoId(), a.getPastaId(), referencia).orElse(null),
                planos.noArNaPasta(a.getAlunoId(), a.getPastaId()).orElse(null));
    }
}
