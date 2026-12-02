package br.com.treinos.api.biblioteca;

import br.com.plataforma.comum.web.ForbiddenException;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Busca da troca livre do aluno ("Trocar por outro exercício", {@code docs/planos/placas-no-aluno.md}, D12): só online, só com a
 * opção da consultoria ligada (senão 403 {@code TROCA_LIVRE_DESLIGADA}, antes de tudo). Exercícios ativos da biblioteca da
 * consultoria (o {@code @TenantId} isola), sem o próprio exercício do plano, do mesmo tipo dele (cardio só por cardio, a regra
 * das alternativas do {@code ValidadorTreino}), filtrados pelo trecho do nome sem acento, em ordem de nome, até 30.
 * shortcut: filtra em memória sobre os ativos da consultoria (centenas), como a página da biblioteca; indexar se passar de milhares.
 */
@Service
public class TrocaLivreService {

    static final int LIMITE = 30;
    static final int TAMANHO_MAXIMO_DA_BUSCA = 60;

    /** Item da busca; {@code modalidade} é a da biblioteca. Sem imagem (a rota de imagem do aluno só serve exercício do plano). */
    public record ExercicioParaTroca(UUID id, String nome, String grupoMuscular, String modalidade) { }

    private final ExercicioRepository exercicios;
    private final ConsultoriaRepository consultorias;

    public TrocaLivreService(ExercicioRepository exercicios, ConsultoriaRepository consultorias) {
        this.exercicios = exercicios;
        this.consultorias = consultorias;
    }

    @Transactional(readOnly = true)
    public List<ExercicioParaTroca> buscar(UUID consultoriaId, String q, UUID paraExercicioId) {
        boolean ligada = consultorias.findById(consultoriaId).map(c -> c.isAlunoTrocaLivre()).orElse(false);
        if (!ligada) {
            throw new ForbiddenException("Sua consultoria não libera a troca por outro exercício.", "TROCA_LIVRE_DESLIGADA");
        }
        Exercicio para = exercicios.findById(paraExercicioId)
                .orElseThrow(() -> new NaoEncontradoException("Exercício não encontrado."));
        boolean cardio = para.getModalidade() == Exercicio.Modalidade.CARDIO;
        String termo = Buscas.semAcento(q);
        String procurado = termo.length() > TAMANHO_MAXIMO_DA_BUSCA ? termo.substring(0, TAMANHO_MAXIMO_DA_BUSCA) : termo;
        return exercicios.todosAtivos().stream()
                .filter(e -> !e.getId().equals(paraExercicioId))
                .filter(e -> (e.getModalidade() == Exercicio.Modalidade.CARDIO) == cardio)
                .filter(e -> procurado.isEmpty() || Buscas.semAcento(e.getNome()).contains(procurado))
                .limit(LIMITE)
                .map(e -> new ExercicioParaTroca(e.getId(), e.getNome(), Buscas.opcional(e.getGrupoMuscular()),
                        e.getModalidade() == null ? null : e.getModalidade().name()))
                .toList();
    }
}
