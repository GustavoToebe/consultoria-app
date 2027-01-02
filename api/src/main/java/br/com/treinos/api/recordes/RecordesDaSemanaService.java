package br.com.treinos.api.recordes;

import br.com.treinos.api.ligacoes.LigacoesDosPlanos;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.ExecucaoSerieRepository.MelhorRepeticao;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.recordes.RecordesPessoais.Marca;
import br.com.treinos.api.recordes.RecordesPessoais.Melhores;
import br.com.treinos.api.recordes.RecordesPessoais.Recorde;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * "Recordes da semana" do treinador (Engajamento 0.5, P3): as séries simples dos últimos 7 dias (hoje de Brasília
 * inclusive) que bateram recorde pessoal, pela mesma regra que o app usa para o aluno ({@link RecordesPessoais}). Nada é
 * gravado: é calculado a cada leitura a partir das séries registradas (duas consultas, por lotes de alunos: as do período e as
 * de antes dele, estas já agrupadas por carga com a maior repetição). Exercício fora da biblioteca nunca tem recorde. Sem 1RM (P7).
 */
@Service
public class RecordesDaSemanaService {

    /** Dias do período, hoje incluído. */
    public static final int DIAS = 7;
    /** Linhas devolvidas (as mais recentes); {@code total} diz quantas há. */
    static final int LIMITE = 50;

    /** Uma série com recorde: de quem, quando, em que exercício e o que bateu. */
    public record SerieComRecorde(UUID alunoId, String alunoNome, LocalDate data, UUID exercicioId, String exercicioNome,
                                  List<Recorde> recordes) {
    }

    /** O período ({@code de} a {@code ate}, inclusive), o total de séries com recorde e as mais recentes. */
    public record RecordesDaSemanaResponse(LocalDate de, LocalDate ate, int total, List<SerieComRecorde> series) {
    }

    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final AlunoRepository alunos;
    private final ExercicioRepository biblioteca;
    private final LigacoesDosPlanos ligacoes;

    public RecordesDaSemanaService(ExecucaoSerieRepository execucoes, IndicesDeVersao indices, AlunoRepository alunos,
                                 ExercicioRepository biblioteca, LigacoesDosPlanos ligacoes) {
        this.ligacoes = ligacoes;
        this.execucoes = execucoes;
        this.indices = indices;
        this.alunos = alunos;
        this.biblioteca = biblioteca;
    }

    /** Alunos ativos da consultoria; com {@code responsavelId}, só os dele ("Meus alunos"), como o painel. */
    @Transactional(readOnly = true)
    public RecordesDaSemanaResponse daConsultoria(UUID responsavelId) {
        return calcular(alunos.ativosDoEscopo(responsavelId));
    }

    /** Um aluno (ativo ou não). Outra consultoria = 404. */
    @Transactional(readOnly = true)
    public RecordesDaSemanaResponse doAluno(UUID alunoId) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return calcular(List.of(aluno));
    }

    /** A sessão concluída a que uma série pertence (o mesmo aluno, versão, sessão e dia da linha de {@code sessao_concluida}). */
    public record ChaveDaSessao(UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data) {
    }

    /**
     * Todas as séries com recorde do período que termina em {@code hoje} (sem o corte de {@value #LIMITE}), agrupadas pela
     * sessão em que foram feitas: a lista de treinos concluídos mostra quantas cada treino teve. Mesma conta do
     * {@code /recordes/semana}; dentro da sessão, em ordem de nome do exercício. A conta é por aluno: a de um aluno não muda com
     * os outros da lista. {@code versoes} = cache da requisição ({@link IndicesDeVersao#carregar(Map, java.util.Collection)}).
     */
    @Transactional(readOnly = true)
    public Map<ChaveDaSessao, List<SerieComRecorde>> porSessao(List<Aluno> lista, LocalDate hoje, Map<UUID, IndiceVersao> versoes) {
        Map<ChaveDaSessao, List<SerieComRecorde>> mapa = new HashMap<>();
        for (ComOrigem c : todas(lista, hoje.minusDays(DIAS - 1L), hoje, versoes)) {
            ExecucaoSerie e = c.origem();
            mapa.computeIfAbsent(new ChaveDaSessao(e.getAlunoId(), e.getPlanoVersaoId(), e.getSessaoUid(), e.getData()), k -> new ArrayList<>())
                    .add(c.serie());
        }
        mapa.values().forEach(l -> l.sort(Comparator.comparing(SerieComRecorde::exercicioNome, String.CASE_INSENSITIVE_ORDER)));
        return mapa;
    }

    /** Os {@code exercicioUid} com recorde num treino (versão, sessão e dia), pela mesma conta, contra tudo o que veio antes do dia. */
    @Transactional(readOnly = true)
    public Set<UUID> doTreino(Aluno aluno, UUID planoVersaoId, UUID sessaoUid, LocalDate data, Map<UUID, IndiceVersao> versoes) {
        return todas(List.of(aluno), data, data, versoes).stream().map(ComOrigem::origem)
                .filter(e -> planoVersaoId.equals(e.getPlanoVersaoId()) && sessaoUid.equals(e.getSessaoUid()))
                .map(ExecucaoSerie::getExercicioUid).collect(Collectors.toSet());
    }

    /** As séries com recorde de um aluno num período qualquer (relatório da ficha), pela mesma conta, da mais antiga para a mais nova. */
    @Transactional(readOnly = true)
    public List<SerieComRecorde> doPeriodo(Aluno aluno, LocalDate de, LocalDate ate) {
        return todas(List.of(aluno), de, ate, new HashMap<>()).stream().map(ComOrigem::serie)
                .sorted(Comparator.comparing(SerieComRecorde::data)
                        .thenComparing(SerieComRecorde::exercicioNome, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    private record ComOrigem(SerieComRecorde serie, ExecucaoSerie origem) {
    }

    private RecordesDaSemanaResponse calcular(List<Aluno> lista) {
        LocalDate ate = LocalDate.now(Fuso.BRASILIA);
        LocalDate de = ate.minusDays(DIAS - 1L);
        List<SerieComRecorde> resultado = new ArrayList<>(todas(lista, de, ate, new HashMap<>()).stream().map(ComOrigem::serie).toList());
        resultado.sort(Comparator.comparing(SerieComRecorde::data).reversed()
                .thenComparing(SerieComRecorde::alunoNome, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(SerieComRecorde::exercicioNome, String.CASE_INSENSITIVE_ORDER));
        return new RecordesDaSemanaResponse(de, ate, resultado.size(), resultado.stream().limit(LIMITE).toList());
    }

    private List<ComOrigem> todas(List<Aluno> lista, LocalDate de, LocalDate ate, Map<UUID, IndiceVersao> versoes) {
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<UUID, Aluno> porId = lista.stream().collect(Collectors.toMap(Aluno::getId, a -> a));
        // Ids dos alunos em lotes (como a lista de alunos): o `in` não cresce sem limite com o escopo.
        List<List<UUID>> lotes = AlunoService.lotesDeIds(new ArrayList<>(porId.keySet()));
        List<ExecucaoSerie> doPeriodo = new ArrayList<>();
        for (List<UUID> lote : lotes) {
            execucoes.findByAlunoIdInAndConcluidaTrueAndCargaNotNullAndRepeticoesNotNullAndEtapasIsNullAndDataBetween(lote, de, ate)
                    .stream().filter(e -> e.getExercicioId() != null).forEach(doPeriodo::add);
        }
        if (doPeriodo.isEmpty()) {
            return List.of();
        }
        Set<UUID> exercicios = doPeriodo.stream().map(ExecucaoSerie::getExercicioId).collect(Collectors.toSet());
        // As de antes do período já vêm agrupadas (a maior repetição por aluno, exercício, versão, série e carga).
        List<MelhorRepeticao> antes = new ArrayList<>();
        for (List<UUID> lote : lotes) {
            antes.addAll(execucoes.melhoresAntesDe(lote, exercicios, de));
        }
        Map<UUID, IndiceVersao> porVersao = indices.carregar(versoes, java.util.stream.Stream.concat(
                        doPeriodo.stream().map(ExecucaoSerie::getPlanoVersaoId), antes.stream().map(MelhorRepeticao::planoVersaoId))
                .distinct().toList());

        // Base: os melhores de antes do período, por aluno e exercício. Sem a versão no índice, entra (na dúvida só impede).
        Map<String, List<Marca>> marcasAntes = new HashMap<>();
        // Item 52: o que foi etiquetado por uma ligação só compara a partir do dia seguinte ao dela.
        Map<UUID, LocalDate> ligadas = ligacoes.dias(porId.keySet());
        Map<String, List<RecordesDaSemana.SerieDoPeriodo<ExecucaoSerie>>> aindaPresas = new HashMap<>();
        for (MelhorRepeticao m : antes) {
            if (IndiceVersao.simples(porVersao.get(m.planoVersaoId()), m.serieUid(), true) && RecordesPessoais.conta(m.carga(), m.repeticoes())) {
                String chave = chave(m.alunoId(), m.exercicioId(), m.perfilId());
                Marca marca = new Marca(m.carga(), m.repeticoes());
                LocalDate ligadaEm = ligadas.get(m.ligacaoId());
                if (ligadaEm != null && !ligadaEm.isBefore(de)) {
                    aindaPresas.computeIfAbsent(chave, k -> new ArrayList<>())
                            .add(new RecordesDaSemana.SerieDoPeriodo<>(de.minusDays(1), 0, marca, null, ligadaEm));
                } else {
                    marcasAntes.computeIfAbsent(chave, k -> new ArrayList<>()).add(marca);
                }
            }
        }
        Map<String, List<RecordesDaSemana.SerieDoPeriodo<ExecucaoSerie>>> noPeriodo = new HashMap<>();
        for (ExecucaoSerie e : doPeriodo) {
            IndiceVersao indice = porVersao.get(e.getPlanoVersaoId());
            // No período, só conta a série que se sabe simples; a outra entra como nula (não é recorde, não muda a base).
            Marca marca = IndiceVersao.simples(indice, e.getSerieUid(), false) && RecordesPessoais.conta(e.getCarga(), e.getRepeticoes())
                    ? new Marca(e.getCarga(), e.getRepeticoes()) : null;
            int ordem = indice == null ? 0 : indice.serie(e.getSerieUid()).map(IndiceVersao.LocalSerie::ordem).orElse(0);
            noPeriodo.computeIfAbsent(chave(e.getAlunoId(), e.getExercicioId(), e.getPerfilId()), k -> new ArrayList<>()).add(new RecordesDaSemana.SerieDoPeriodo<>(e.getData(), ordem, marca, e, ligadas.get(e.getLigacaoId())));
        }
        // Troca livre (V131): o exercício feito pode não estar na versão; o nome vem da biblioteca, numa consulta só.
        Map<UUID, String> nomesDaBiblioteca = biblioteca.findByIdIn(noPeriodo.values().stream().flatMap(List::stream)
                .map(x -> x.origem().getExercicioId()).filter(java.util.Objects::nonNull).collect(Collectors.toSet()))
                .stream().collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        List<ComOrigem> resultado = new ArrayList<>();
        noPeriodo.forEach((chave, series) -> {
            Melhores base = marcasAntes.containsKey(chave) ? RecordesPessoais.melhores(marcasAntes.get(chave)) : null;
            List<RecordesDaSemana.SerieDoPeriodo<ExecucaoSerie>> todasAsSeries = new ArrayList<>(series);
            todasAsSeries.addAll(aindaPresas.getOrDefault(chave, List.of()));
            for (RecordesDaSemana.ComRecorde<ExecucaoSerie> r : RecordesDaSemana.doPeriodo(base, todasAsSeries)) {
                ExecucaoSerie e = r.origem();
                IndiceVersao indice = porVersao.get(e.getPlanoVersaoId());
                resultado.add(new ComOrigem(new SerieComRecorde(e.getAlunoId(), porId.get(e.getAlunoId()).getNome(), r.data(), e.getExercicioId(),
                        indice == null ? "Exercício" : indice.foraDaVersao(e.getExercicioUid(), e.getExercicioId())
                                ? nomesDaBiblioteca.getOrDefault(e.getExercicioId(), indice.nomeExercicio(e.getExercicioUid()))
                                : indice.nomeExercicio(e.getExercicioUid(), e.getExercicioId()), r.recordes()), e));
            }
        });
        return resultado;
    }

    private static String chave(UUID alunoId, UUID exercicioId, String perfilId) {
        return alunoId + "|" + RecordesPessoais.chave(exercicioId, perfilId);
    }
}
