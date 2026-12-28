package br.com.treinos.api.sessoesconcluidas;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.notas.NotaDeExercicioRepository;
import br.com.treinos.api.recordes.RecordesDaSemanaService;
import br.com.treinos.api.recordes.RecordesDaSemanaService.ChaveDaSessao;
import br.com.treinos.api.recordes.RecordesDaSemanaService.SerieComRecorde;
import br.com.treinos.api.recordes.RecordesPessoais.Recorde;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaDtos.SessaoConcluidaLinha;
import br.com.treinos.api.tags.AlunoTagRepository;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Treinos concluídos dos últimos 7 dias, de todos os alunos que quem pede alcança (Frente 5, plano
 * {@code docs/planos/treinos-concluidos-10-12.md}). Uma regra só para o número do cartão "Concluídos" do Início
 * ({@link #contar}, chamado pelo {@code PainelService}) e para a lista que ele abre ({@link #listar}): alunos ativos do escopo
 * ({@code AlunoRepository.ativosDoEscopo}), a condição {@code SessaoConcluidaRepository.CONCLUIDAS_DOS_ALUNOS} e o período
 * {@link Periodo#ate}. Sem filtro, {@code totalDoPeriodo} e {@code total} da lista são o número do cartão.
 *
 * <p>Filtro de aluno e de tag só recortam o escopo (aluno fora dele, de outra consultoria ou de outro responsável com a trava,
 * não aparece; nunca 403/404 que confirme que existe). Recordes = a conta do {@code /recordes/semana}, por sessão; observação
 * (D15, 14/12) = nota de exercício com texto ({@code comNota}, que conta mesmo sem {@code ALUNO_SENSIVEL_LER}) ou comentário geral
 * com texto, que só conta com {@code ALUNO_SENSIVEL_LER}: sem ela, selo, filtro e total agem como se o comentário não existisse.
 * Comentário, esforço e mídias seguem a regra da ficha: só com {@code ALUNO_SENSIVEL_LER}, e nunca em log.</p>
 */
@Service
public class TreinosConcluidosService {

    static final int TAMANHO_PADRAO = 20;
    static final int TAMANHO_MAXIMO = 50;

    /** O período, de {@code de} a {@code ate} inclusive. */
    public record Periodo(LocalDate de, LocalDate ate) {
        /** Hoje (Brasília) e os 6 dias antes: a janela do cartão "Treinos · Últimos 7 dias" e dos recordes da semana. */
        public static Periodo ate(LocalDate hoje) {
            return new Periodo(hoje.minusDays(RecordesDaSemanaService.DIAS - 1L), hoje);
        }
    }

    public record AlunoRef(UUID id, String nome) {
    }

    /** Uma série com recorde do treino: o exercício e o que bateu. */
    public record RecordeDoTreino(UUID exercicioId, String exercicioNome, List<Recorde> recordes) {
    }

    /**
     * Um treino concluído: o aluno, a linha da ficha ({@link SessaoConcluidaLinha}, a mesma que o "Ver treino" lê), o dia fixo
     * da sessão no plano (1 = segunda; nulo sem dia), as séries feitas e as da sessão na versão (nulo sem a versão), as séries
     * com recorde e se o aluno deixou observação (nota ou, com {@code ALUNO_SENSIVEL_LER}, comentário geral).
     */
    public record TreinoConcluido(AlunoRef aluno, SessaoConcluidaLinha sessao, Integer sessaoDiaSemana, long seriesFeitas,
                                  Integer seriesPrevistas, List<RecordeDoTreino> recordes, boolean comObservacao) {
    }

    public record Filtros(UUID alunoId, UUID tagId, boolean comRecorde, boolean comObservacao) {
    }

    /**
     * {@code totalDoPeriodo} = todos os treinos do período no escopo (o número do cartão); {@code total} = os que passam nos
     * filtros; {@code alunos} = quem concluiu algum treino no período (as opções do filtro de aluno), em ordem de nome.
     */
    public record PaginaDeTreinosConcluidos(LocalDate de, LocalDate ate, long totalDoPeriodo, long total, int pagina, int tamanho,
                                            List<AlunoRef> alunos, List<TreinoConcluido> itens) {
    }

    private final AlunoRepository alunos;
    private final SessaoConcluidaRepository registros;
    private final SessaoConcluidaService sessoes;
    private final RecordesDaSemanaService recordesDaSemana;
    private final NotaDeExercicioRepository notas;
    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final AlunoTagRepository tags;

    public TreinosConcluidosService(AlunoRepository alunos, SessaoConcluidaRepository registros, SessaoConcluidaService sessoes,
                                    RecordesDaSemanaService recordesDaSemana, NotaDeExercicioRepository notas,
                                    ExecucaoSerieRepository execucoes, IndicesDeVersao indices, AlunoTagRepository tags) {
        this.alunos = alunos;
        this.registros = registros;
        this.sessoes = sessoes;
        this.recordesDaSemana = recordesDaSemana;
        this.notas = notas;
        this.execucoes = execucoes;
        this.indices = indices;
        this.tags = tags;
    }

    /** O número do cartão "Concluídos": as sessões concluídas destes alunos (os ativos do escopo) no período que termina em {@code hoje}. */
    @Transactional(readOnly = true)
    public long contar(Collection<UUID> alunoIds, LocalDate hoje) {
        Periodo p = Periodo.ate(hoje);
        long total = 0;
        for (List<UUID> lote : AlunoService.lotesDeIds(List.copyOf(alunoIds))) {
            total += registros.contarConcluidasDosAlunos(lote, p.de(), p.ate());
        }
        return total;
    }

    /** Quantos treinos cada aluno concluiu no período do cartão; {@code semTreino} = ativos do escopo sem nenhum. */
    public record Frequencia(Periodo periodo, long total, int semTreino, List<TreinosDoAluno> alunos) {
    }

    public record TreinosDoAluno(AlunoRef aluno, long treinos) {
    }

    /** A frequência por aluno (mesma regra e mesmo escopo da lista), de quem treinou mais para quem treinou menos. */
    @Transactional(readOnly = true)
    public Frequencia frequencia(UUID responsavelId) {
        Periodo p = Periodo.ate(LocalDate.now(Fuso.BRASILIA));
        Map<UUID, Aluno> porId = alunos.ativosDoEscopo(responsavelId).stream()
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
        Map<UUID, Long> feitos = new HashMap<>();
        for (List<UUID> lote : AlunoService.lotesDeIds(List.copyOf(porId.keySet()))) {
            registros.concluidasDosAlunos(lote, p.de(), p.ate()).forEach(s -> feitos.merge(s.getAlunoId(), 1L, Long::sum));
        }
        List<TreinosDoAluno> lista = feitos.entrySet().stream()
                .map(e -> new TreinosDoAluno(new AlunoRef(e.getKey(), porId.get(e.getKey()).getNome()), e.getValue()))
                .sorted(Comparator.comparingLong(TreinosDoAluno::treinos).reversed()
                        .thenComparing(t -> t.aluno().nome(), String.CASE_INSENSITIVE_ORDER))
                .toList();
        return new Frequencia(p, feitos.values().stream().mapToLong(Long::longValue).sum(), porId.size() - feitos.size(), lista);
    }

    @Transactional(readOnly = true)
    public PaginaDeTreinosConcluidos listar(UUID responsavelId, Filtros f, int pagina, int tamanho) {
        int pag = Math.max(0, pagina);
        int tam = Math.min(Math.max(1, tamanho), TAMANHO_MAXIMO);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Periodo p = Periodo.ate(hoje);
        Map<UUID, Aluno> porId = alunos.ativosDoEscopo(responsavelId).stream()
                .collect(Collectors.toMap(Aluno::getId, Function.identity(), (a, b) -> a, LinkedHashMap::new));
        List<SessaoConcluida> doPeriodo = new ArrayList<>();
        for (List<UUID> lote : AlunoService.lotesDeIds(new ArrayList<>(porId.keySet()))) {
            doPeriodo.addAll(registros.concluidasDosAlunos(lote, p.de(), p.ate()));
        }
        List<AlunoRef> opcoes = doPeriodo.stream().map(SessaoConcluida::getAlunoId).distinct().map(porId::get)
                .sorted(Comparator.comparing(Aluno::getNome, String.CASE_INSENSITIVE_ORDER)).map(a -> new AlunoRef(a.getId(), a.getNome())).toList();

        // Aluno e tag só recortam o escopo: o que está fora dele simplesmente não aparece.
        Set<UUID> daTag = f.tagId() == null ? null : new HashSet<>(tags.alunosDaTag(f.tagId()));
        List<SessaoConcluida> recorte = doPeriodo.stream()
                .filter(s -> f.alunoId() == null || f.alunoId().equals(s.getAlunoId()))
                .filter(s -> daTag == null || daTag.contains(s.getAlunoId()))
                .toList();
        // Recordes e notas são por aluno: o filtro precisa do recorte inteiro; sem ele, bastam os alunos da página (mesmo resultado).
        Map<UUID, IndiceVersao> versoes = new HashMap<>();
        List<Aluno> doRecorte = alunosDe(recorte, porId);
        Map<ChaveDaSessao, List<SerieComRecorde>> recordesDoRecorte = f.comRecorde() ? recordes(doRecorte, hoje, versoes) : null;
        Set<NotaDeExercicioRepository.ChaveDaSessao> notasDoRecorte = f.comObservacao() ? comNota(doRecorte, p) : null;
        boolean sensivel = AcessoAtual.pode("ALUNO_SENSIVEL_LER");

        List<SessaoConcluida> filtradas = recorte.stream()
                .filter(s -> recordesDoRecorte == null || recordesDoRecorte.containsKey(chave(s)))
                .filter(s -> notasDoRecorte == null || comObservacao(s, notasDoRecorte, sensivel))
                .sorted(Comparator.comparing(SessaoConcluida::getData).reversed()
                        .thenComparing(TreinosConcluidosService::fim, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing((SessaoConcluida s) -> porId.get(s.getAlunoId()).getNome(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(SessaoConcluida::getId))
                .toList();
        int de = (int) Math.min((long) pag * tam, filtradas.size());
        List<SessaoConcluida> daPagina = filtradas.subList(de, Math.min(de + tam, filtradas.size()));
        List<Aluno> alunosDaPagina = alunosDe(daPagina, porId);
        Map<ChaveDaSessao, List<SerieComRecorde>> recordes = recordesDoRecorte != null ? recordesDoRecorte : recordes(alunosDaPagina, hoje, versoes);
        Set<NotaDeExercicioRepository.ChaveDaSessao> comNota = notasDoRecorte != null ? notasDoRecorte : comNota(alunosDaPagina, p);

        List<TreinoConcluido> itens = montar(daPagina, porId, recordes, comNota, sensivel, p, versoes);
        return new PaginaDeTreinosConcluidos(p.de(), p.ate(), doPeriodo.size(), filtradas.size(), pag, tam, opcoes, itens);
    }

    private List<TreinoConcluido> montar(List<SessaoConcluida> daPagina, Map<UUID, Aluno> porId,
                                         Map<ChaveDaSessao, List<SerieComRecorde>> recordes,
                                         Set<NotaDeExercicioRepository.ChaveDaSessao> comNota, boolean sensivel, Periodo p,
                                         Map<UUID, IndiceVersao> versoes) {
        if (daPagina.isEmpty()) {
            return List.of();
        }
        List<SessaoConcluidaLinha> linhas = sessoes.linhas(daPagina, comNota, sensivel, versoes);
        Map<UUID, IndiceVersao> porVersao = indices.carregar(versoes, daPagina.stream().map(SessaoConcluida::getPlanoVersaoId).distinct().toList());
        Map<ChaveDaSessao, Long> feitas = new HashMap<>();
        execucoes.seriesFeitasPorSessao(daPagina.stream().map(SessaoConcluida::getAlunoId).distinct().toList(), p.de(), p.ate())
                .stream().filter(x -> IndiceVersao.contaComoSerie(porVersao.get(x.planoVersaoId()), x.serieUid()))
                .forEach(x -> feitas.merge(new ChaveDaSessao(x.alunoId(), x.planoVersaoId(), x.sessaoUid(), x.data()), 1L, Long::sum));
        List<TreinoConcluido> itens = new ArrayList<>();
        for (int i = 0; i < daPagina.size(); i++) {
            SessaoConcluida s = daPagina.get(i);
            Aluno a = porId.get(s.getAlunoId());
            IndiceVersao indice = porVersao.get(s.getPlanoVersaoId());
            List<RecordeDoTreino> doTreino = recordes.getOrDefault(chave(s), List.of()).stream()
                    .map(r -> new RecordeDoTreino(r.exercicioId(), r.exercicioNome(), r.recordes())).toList();
            itens.add(new TreinoConcluido(new AlunoRef(a.getId(), a.getNome()), linhas.get(i),
                    indice == null ? null : indice.diaDaSessao(s.getSessaoUid()), feitas.getOrDefault(chave(s), 0L),
                    indice == null ? null : indice.seriesDaSessao(s.getSessaoUid()), doTreino, comObservacao(s, comNota, sensivel)));
        }
        return itens;
    }

    /** D15: nota com texto ou comentário geral; sem {@code sensivel} o comentário não conta, para não revelar que existe. */
    private static boolean comObservacao(SessaoConcluida s, Set<NotaDeExercicioRepository.ChaveDaSessao> comNota, boolean sensivel) {
        return comNota.contains(chaveDaNota(s)) || (sensivel && s.getComentario() != null && !s.getComentario().isBlank());
    }

    private static List<Aluno> alunosDe(List<SessaoConcluida> lista, Map<UUID, Aluno> porId) {
        return lista.stream().map(SessaoConcluida::getAlunoId).distinct().map(porId::get).toList();
    }

    private Map<ChaveDaSessao, List<SerieComRecorde>> recordes(List<Aluno> lista, LocalDate hoje, Map<UUID, IndiceVersao> versoes) {
        return lista.isEmpty() ? Map.of() : recordesDaSemana.porSessao(lista, hoje, versoes);
    }

    private Set<NotaDeExercicioRepository.ChaveDaSessao> comNota(List<Aluno> lista, Periodo p) {
        Set<NotaDeExercicioRepository.ChaveDaSessao> comNota = new HashSet<>();
        for (List<UUID> lote : AlunoService.lotesDeIds(lista.stream().map(Aluno::getId).toList())) {
            comNota.addAll(notas.sessoesComNotaDosAlunos(lote, p.de(), p.ate()));
        }
        return comNota;
    }

    private static ChaveDaSessao chave(SessaoConcluida s) {
        return new ChaveDaSessao(s.getAlunoId(), s.getPlanoVersaoId(), s.getSessaoUid(), s.getData());
    }

    private static NotaDeExercicioRepository.ChaveDaSessao chaveDaNota(SessaoConcluida s) {
        return new NotaDeExercicioRepository.ChaveDaSessao(s.getPlanoVersaoId(), s.getSessaoUid(), s.getData());
    }

    /** O fim do treino (início + duração), quando o aluno informou os dois; não há coluna com a hora em que concluiu. */
    private static Instant fim(SessaoConcluida s) {
        return s.getInicioEm() == null || s.getDuracaoSegundos() == null ? null : s.getInicioEm().plusSeconds(s.getDuracaoSegundos());
    }
}
