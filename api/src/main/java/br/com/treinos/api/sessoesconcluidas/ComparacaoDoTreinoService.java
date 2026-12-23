package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.HistoricoService;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.UltimaCarga;
import br.com.treinos.api.recordes.RecordesDaSemanaService;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.ComparacaoDoTreino;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * O que o "Ver treino" do treinador compara: o plano da versão executada, a última carga de trabalho de antes do dia (a regra das
 * cargas do aluno, {@link HistoricoService}) e os recordes do treino ({@link RecordesDaSemanaService}). Nada é gravado nem estimado.
 */
@Service
public class ComparacaoDoTreinoService {

    private final AlunoRepository alunos;
    private final SessaoConcluidaRepository registros;
    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final HistoricoService historico;
    private final RecordesDaSemanaService recordes;

    public ComparacaoDoTreinoService(AlunoRepository alunos, SessaoConcluidaRepository registros, ExecucaoSerieRepository execucoes,
                                     IndicesDeVersao indices, HistoricoService historico, RecordesDaSemanaService recordes) {
        this.alunos = alunos;
        this.registros = registros;
        this.execucoes = execucoes;
        this.indices = indices;
        this.historico = historico;
        this.recordes = recordes;
    }

    /** Aluno de outra consultoria, sessão de outro aluno ou recusada = 404. */
    @Transactional(readOnly = true)
    public ComparacaoDoTreino doTreino(UUID alunoId, UUID sessaoConcluidaId) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        SessaoConcluida s = registros.findById(sessaoConcluidaId)
                .filter(x -> x.getAlunoId().equals(alunoId) && "ACEITO".equals(x.getSituacao()))
                .orElseThrow(() -> new NaoEncontradoException("Treino concluído não encontrado."));
        Map<UUID, IndiceVersao> versoes = indices.carregar(new HashMap<>(), List.of(s.getPlanoVersaoId()));
        IndiceVersao indice = versoes.get(s.getPlanoVersaoId());

        // Por exercício feito neste treino, o da biblioteca que o aluno fez (o da troca, se trocou); o livre vai pelo uid do plano.
        List<ExecucaoSerie> feitas = execucoes.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, s.getData(), s.getData()).stream()
                .filter(e -> e.isConcluida() && e.getPlanoVersaoId().equals(s.getPlanoVersaoId()) && e.getSessaoUid().equals(s.getSessaoUid()))
                .toList();
        Map<UUID, UltimaCarga> porId = historico.ultimasCargas(alunoId,
                feitas.stream().map(ExecucaoSerie::getExercicioId).filter(Objects::nonNull).distinct().toList(), s.getData());
        Map<UUID, UltimaCarga> porUid = historico.ultimasCargasPorUid(alunoId,
                feitas.stream().filter(e -> e.getExercicioId() == null).map(ExecucaoSerie::getExercicioUid).distinct().toList(), s.getData());
        Map<UUID, UltimaCarga> anteriores = new HashMap<>();
        for (ExecucaoSerie e : feitas) {
            UltimaCarga carga = e.getExercicioId() == null ? porUid.get(e.getExercicioUid()) : porId.get(e.getExercicioId());
            if (carga != null) {
                anteriores.put(e.getExercicioUid(), carga);
            }
        }
        return new ComparacaoDoTreino(indice == null ? null : indice.exerciciosDaSessao(s.getSessaoUid()), anteriores,
                recordes.doTreino(aluno, s.getPlanoVersaoId(), s.getSessaoUid(), s.getData(), versoes));
    }
}
