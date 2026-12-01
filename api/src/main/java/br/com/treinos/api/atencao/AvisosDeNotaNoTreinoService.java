package br.com.treinos.api.atencao;

import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Aviso;
import br.com.treinos.api.atencao.AvisosDeNotaNoTreinoDtos.Avisos;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Os avisos de nota no treino para o treinador (D7): dos últimos {@value #DIAS} dias, de alunos ativos, até {@value #LIMITE}, do
 * mais novo ao mais antigo. Nada do texto da nota: só o aluno, o nome do exercício e as datas. O nome do exercício sai da versão do
 * plano em que a nota foi escrita (o da alternativa, se o aluno trocou), como no resto das notas.
 */
@Service
public class AvisosDeNotaNoTreinoService {

    static final int DIAS = 14;
    static final int LIMITE = 50;

    private final AvisoNotaNoTreinoRepository avisos;
    private final PlanoTreinoVersaoRepository versoes;
    private final JsonMapper json;

    public AvisosDeNotaNoTreinoService(AvisoNotaNoTreinoRepository avisos, PlanoTreinoVersaoRepository versoes, JsonMapper json) {
        this.avisos = avisos;
        this.versoes = versoes;
        this.json = json;
    }

    /** {@code responsavelId} nulo = todos os alunos ativos da consultoria; senão só os dele. */
    @Transactional(readOnly = true)
    public Avisos listar(UUID responsavelId) {
        Instant desde = Instant.now().minus(DIAS, ChronoUnit.DAYS);
        List<AvisoNotaNoTreinoRepository.Linha> linhas = avisos.recentes(desde, responsavelId, PageRequest.of(0, LIMITE));
        Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> porVersao = exerciciosDasVersoes(
                new HashSet<>(linhas.stream().map(AvisoNotaNoTreinoRepository.Linha::planoVersaoId).toList()));
        return new Avisos(linhas.stream().map(l -> new Aviso(l.id(), l.alunoId(), l.alunoNome(),
                nomeDoExercicio(porVersao.get(l.planoVersaoId()), l.exercicioUid(), l.exercicioId()), l.data(), l.criadoEm(),
                l.vistoEm())).toList());
    }

    private Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> exerciciosDasVersoes(Set<UUID> ids) {
        Map<UUID, Map<UUID, ConteudoTreino.ExercicioPlano>> mapa = new HashMap<>();
        if (ids.isEmpty()) {
            return mapa;
        }
        for (PlanoTreinoVersao v : versoes.findByIdIn(ids)) {
            Map<UUID, ConteudoTreino.ExercicioPlano> exercicios = new HashMap<>();
            for (ConteudoTreino.Sessao s : json.readValue(v.getConteudo(), ConteudoTreino.class).sessoesOuVazio()) {
                for (ConteudoTreino.ExercicioPlano e : s.exerciciosOuVazio()) {
                    if (e.uid() != null) {
                        exercicios.put(e.uid(), e);
                    }
                }
            }
            mapa.put(v.getId(), exercicios);
        }
        return mapa;
    }

    /** O nome da alternativa que o aluno fez, se trocou; senão o do exercício do plano; nulo se a versão não o tem. */
    private static String nomeDoExercicio(Map<UUID, ConteudoTreino.ExercicioPlano> daVersao, UUID exercicioUid, UUID exercicioId) {
        ConteudoTreino.ExercicioPlano e = daVersao == null ? null : daVersao.get(exercicioUid);
        if (e == null) {
            return null;
        }
        if (exercicioId != null && e.alternativas() != null) {
            for (ConteudoTreino.Alternativa a : e.alternativas()) {
                if (exercicioId.equals(a.exercicioId()) && a.nome() != null && !a.nome().isBlank()) {
                    return a.nome();
                }
            }
        }
        return e.nome();
    }
}
