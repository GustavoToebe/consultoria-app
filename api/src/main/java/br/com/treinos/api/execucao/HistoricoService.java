package br.com.treinos.api.execucao;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.ExecucaoSerieRepository.RegistroDeTrabalho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.DiaDeTreino;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ExercicioFeito;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ProgressoPonto;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SerieFeita;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MontagemDoAparelho;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.SessaoFeita;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.UltimaCarga;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Leituras dos registros: histórico agrupado (data → sessão → exercício → séries, na ordem do plano), progresso por
 * exercício (maior carga do dia entre as séries que contam como trabalho: papel {@code TRABALHO} na metodologia da
 * versão, com técnica ou em percentual inclusive) e a última carga de trabalho de cada exercício, que vira a sugestão do
 * aluno (só carga de trabalho: uma série em 80% não vira base). Só mostra o que foi registrado: nada é estimado; série
 * com etapas de cargas diferentes fica sem carga comum e não entra no progresso.
 */
@Service
public class HistoricoService {

    private static final int PERIODO_MAXIMO_DIAS = 366;

    private final ExecucaoSerieRepository execucoes;
    private final IndicesDeVersao indices;
    private final AlunoRepository alunos;
    private final ExercicioRepository biblioteca;
    private final JsonMapper json;

    public HistoricoService(ExecucaoSerieRepository execucoes, IndicesDeVersao indices, AlunoRepository alunos,
                            ExercicioRepository biblioteca, JsonMapper json) {
        this.biblioteca = biblioteca;
        this.json = json;
        this.execucoes = execucoes;
        this.indices = indices;
        this.alunos = alunos;
    }

    /**
     * Treinador: confere que o aluno é da consultoria (404 se não for). A observação da série é dado sensível: sem
     * {@code ALUNO_SENSIVEL_LER} ela sai nula (o aluno continua vendo a própria, por {@link #historico}).
     */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        return montar(alunoId, de, ate, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    /** Exportação de dados: todos os dias registrados, sem o limite de período das telas. Quem chama confere as permissões. */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return carregar(alunoId, LocalDate.of(2000, 1, 1), LocalDate.now(Fuso.BRASILIA).plusDays(366), true);
    }

    /** Relatório do período: como {@link #doAluno}, sem o limite de 1 ano. Quem chama confere o aluno, o período e o escopo. */
    @Transactional(readOnly = true)
    public List<DiaDeTreino> doRelatorio(UUID alunoId, LocalDate de, LocalDate ate) {
        return carregar(alunoId, de, ate, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @Transactional(readOnly = true)
    public List<DiaDeTreino> historico(UUID alunoId, LocalDate de, LocalDate ate) {
        return montar(alunoId, de, ate, true);
    }

    private List<DiaDeTreino> montar(UUID alunoId, LocalDate de, LocalDate ate, boolean comObservacao) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(13) : de;
        if (inicio.isAfter(fim) || ChronoUnit.DAYS.between(inicio, fim) > PERIODO_MAXIMO_DIAS) {
            throw new BadRequestException("Período inválido (até 1 ano).");
        }
        return carregar(alunoId, inicio, fim, comObservacao);
    }

    private List<DiaDeTreino> carregar(UUID alunoId, LocalDate inicio, LocalDate fim, boolean comObservacao) {
        List<ExecucaoSerie> lista = execucoes.findByAlunoIdAndDataBetweenOrderByDataDesc(alunoId, inicio, fim);
        // Biblioteca filtrada pela consultoria da sessão (@TenantId).
        Map<UUID, String> grupos = new HashMap<>();
        Map<UUID, String> nomes = new HashMap<>();
        biblioteca.findAllById(lista.stream().map(ExecucaoSerie::getExercicioId).filter(java.util.Objects::nonNull).distinct().toList())
                .forEach(e -> {
                    nomes.put(e.getId(), e.getNome());
                    if (e.getGrupoMuscular() != null) grupos.put(e.getId(), e.getGrupoMuscular());
                });
        return agrupar(lista, indices.carregar(lista.stream().map(ExecucaoSerie::getPlanoVersaoId).distinct().toList()), grupos,
                nomes, comObservacao, this::lerEtapas, this::lerMontagem);
    }

    /** Treinador: como {@link #progresso}; o nome da posição só com {@code ALUNO_SENSIVEL_LER}. */
    @Transactional(readOnly = true)
    public List<ProgressoPonto> progressoDoAluno(UUID alunoId, UUID exercicioId) {
        return pontos(alunoId, exercicioId, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @Transactional(readOnly = true)
    public List<ProgressoPonto> progresso(UUID alunoId, UUID exercicioId) {
        return pontos(alunoId, exercicioId, true);
    }

    private List<ProgressoPonto> pontos(UUID alunoId, UUID exercicioId, boolean comTexto) {
        exigirAluno(alunoId);
        // Um ponto por data e posição da alavanca: cargas de posições diferentes não se comparam.
        Map<String, ProgressoPonto> porDia = new LinkedHashMap<>();
        for (ExecucaoSerie e : execucoes
                .findByAlunoIdAndExercicioIdAndContaNoProgressoTrueAndCargaNotNullOrderByDataAsc(alunoId, exercicioId)) {
            String chave = e.getData() + "|" + e.getPerfilId();
            ProgressoPonto atual = porDia.get(chave);
            if (atual == null || e.getCarga().compareTo(atual.maiorCargaTrabalho()) > 0) {
                porDia.put(chave, new ProgressoPonto(e.getData(), e.getCarga(), e.getRepeticoes(), e.getPerfilId(),
                        comTexto ? nomeDaPosicao(lerMontagem(e.getMontagem())) : null));
            }
        }
        return new ArrayList<>(porDia.values());
    }

    /** No mesmo dia: a maior carga prevalece; no empate, a que teve mais repetições. */
    private static boolean prevaleceNoMesmoDia(ExecucaoSerie e, UltimaCarga atual) {
        int cmp = e.getCarga().compareTo(atual.carga());
        if (cmp > 0) {
            return true;
        }
        if (cmp < 0) {
            return false;
        }
        Integer reps = e.getRepeticoes();
        return reps != null && (atual.repeticoes() == null || reps > atual.repeticoes());
    }

    /** Sem corte de data (o Postgres não aceita {@code LocalDate.MAX}). */
    private static final LocalDate SEM_CORTE = LocalDate.of(9999, 12, 31);

    /**
     * Um exercício do qual se quer a última carga. {@code uid} nulo quando o uid do plano não identifica o exercício
     * (alternativa, troca "só hoje"): senão a carga do substituto apareceria como a do planejado.
     */
    public record Procurado(UUID uid, UUID exercicioId, String nome) {
    }

    /** {@code porId}: exercício da biblioteca, pelo id; {@code porUid}: exercício livre, pelo uid do plano. */
    public record UltimasCargas(Map<UUID, UltimaCarga> porId, Map<UUID, UltimaCarga> porUid) {
    }

    /** O mesmo exercício no plano (pode estar em mais de um dia, e com nomes diferentes). */
    private record Alvo(boolean daBiblioteca, UUID chave, Set<UUID> uids, Set<String> nomes) {
    }

    private record Identidade(UUID planoVersaoId, UUID exercicioUid, UUID exercicioId) {
    }

    private record Vencedor(Alvo alvo, LocalDate data, Set<Identidade> identidades) {
    }

    @Transactional(readOnly = true)
    public UltimasCargas ultimas(UUID alunoId, Collection<Procurado> procurados, Map<UUID, IndiceVersao> indicesLidos) {
        return ultimas(alunoId, procurados, SEM_CORTE, indicesLidos);
    }

    /**
     * Última carga de trabalho de cada exercício, só com o que veio antes de {@code antes}: a maior do dia mais recente; no
     * empate, mais repetições. Casa pelo id da biblioteca, pelo uid do plano ou pelo nome quando um dos lados é livre (copiar
     * ou renovar o plano troca os uids); sem nada disso, pelo mesmo nome com outro id. Sem histórico, o exercício fica de fora.
     * Duas consultas às séries, para o plano inteiro; {@code indicesLidos} é o cache de versões de quem chama.
     */
    @Transactional(readOnly = true)
    public UltimasCargas ultimas(UUID alunoId, Collection<Procurado> procurados, LocalDate antes,
                                 Map<UUID, IndiceVersao> indicesLidos) {
        UltimasCargas cargas = new UltimasCargas(new HashMap<>(), new HashMap<>());
        Map<UUID, Alvo> alvos = new HashMap<>();
        for (Procurado p : procurados) {
            boolean daBiblioteca = p.exercicioId() != null;
            UUID chave = daBiblioteca ? p.exercicioId() : p.uid();
            if (chave == null) {
                continue;
            }
            Alvo alvo = alvos.computeIfAbsent(chave, c -> new Alvo(daBiblioteca, c, new HashSet<>(), new HashSet<>()));
            if (p.uid() != null) {
                alvo.uids().add(p.uid());
            }
            String nome = chaveDoNome(p.nome());
            if (nome != null) {
                alvo.nomes().add(nome);
            }
        }
        if (alvos.isEmpty()) {
            return cargas;
        }
        List<RegistroDeTrabalho> registros = execucoes.registrosDeTrabalho(alunoId, antes);
        if (registros.isEmpty()) {
            return cargas;
        }
        indices.carregar(indicesLidos, registros.stream().map(RegistroDeTrabalho::planoVersaoId).distinct().toList());
        Map<UUID, String> daBiblioteca = nomesForaDaVersao(registros, indicesLidos);
        Map<RegistroDeTrabalho, String> nomes = new HashMap<>();
        for (RegistroDeTrabalho r : registros) {
            nomes.put(r, chaveDoNome(nomeExecutado(indicesLidos.get(r.planoVersaoId()), r.exercicioUid(), r.exercicioId(),
                    daBiblioteca)));
        }

        List<Vencedor> vencedores = new ArrayList<>();
        Set<UUID> uids = new HashSet<>();
        Set<LocalDate> datas = new HashSet<>();
        for (Alvo alvo : alvos.values()) {
            List<RegistroDeTrabalho> casam = registros.stream().filter(r -> casa(alvo, r, nomes.get(r))).toList();
            if (casam.isEmpty()) {
                // Último recurso: o mesmo nome com outro id da biblioteca.
                casam = registros.stream().filter(r -> nomes.get(r) != null && alvo.nomes().contains(nomes.get(r))).toList();
            }
            if (casam.isEmpty()) {
                continue;
            }
            LocalDate data = casam.stream().map(RegistroDeTrabalho::data).max(Comparator.naturalOrder()).orElseThrow();
            Set<Identidade> identidades = new HashSet<>();
            casam.stream().filter(r -> r.data().equals(data)).forEach(r -> {
                identidades.add(new Identidade(r.planoVersaoId(), r.exercicioUid(), r.exercicioId()));
                uids.add(r.exercicioUid());
            });
            datas.add(data);
            vencedores.add(new Vencedor(alvo, data, identidades));
        }
        if (vencedores.isEmpty()) {
            return cargas;
        }
        List<ExecucaoSerie> series = execucoes
                .findByAlunoIdAndExercicioUidInAndSerieTrabalhoTrueAndCargaNotNullAndDataIn(alunoId, uids, datas);
        for (Vencedor v : vencedores) {
            Map<UUID, UltimaCarga> mapa = v.alvo().daBiblioteca() ? cargas.porId() : cargas.porUid();
            for (ExecucaoSerie e : series) {
                if (!e.getData().equals(v.data()) || !v.identidades()
                        .contains(new Identidade(e.getPlanoVersaoId(), e.getExercicioUid(), e.getExercicioId()))) {
                    continue;
                }
                UltimaCarga atual = mapa.get(v.alvo().chave());
                if (atual == null || prevaleceNoMesmoDia(e, atual)) {
                    mapa.put(v.alvo().chave(), new UltimaCarga(e.getCarga(), e.getRepeticoes(), e.getData(),
                            e.getPlacas(), e.getPesoDaPlacaKg(), e.getCargaExtra(), e.getPerfilId()));
                }
            }
        }
        return cargas;
    }

    /** Mesmo id, mesmo uid (na biblioteca, só se o registro era livre) ou mesmo nome com um dos lados livre. */
    private static boolean casa(Alvo alvo, RegistroDeTrabalho r, String nome) {
        boolean livreDeUmLado = !alvo.daBiblioteca() || r.exercicioId() == null;
        if (alvo.daBiblioteca() && alvo.chave().equals(r.exercicioId())) {
            return true;
        }
        return livreDeUmLado && (alvo.uids().contains(r.exercicioUid()) || (nome != null && alvo.nomes().contains(nome)));
    }

    /**
     * Os exercícios feitos, para {@link #ultimas}: o nome pela versão executada; na troca (alternativa ou livre) o uid do
     * plano não identifica o exercício.
     */
    @Transactional(readOnly = true)
    public List<Procurado> procuradosDoFeito(Collection<ExecucaoSerie> feitas, Map<UUID, IndiceVersao> indicesLidos) {
        indices.carregar(indicesLidos, feitas.stream().map(ExecucaoSerie::getPlanoVersaoId).distinct().toList());
        Map<UUID, String> daBiblioteca = nomesForaDaVersao(feitas.stream()
                .map(e -> new RegistroDeTrabalho(e.getPlanoVersaoId(), e.getExercicioUid(), e.getExercicioId(), e.getData()))
                .toList(), indicesLidos);
        return feitas.stream().map(e -> {
            IndiceVersao indice = indicesLidos.get(e.getPlanoVersaoId());
            boolean trocado = indice != null && e.getExercicioId() != null
                    && (indice.foraDaVersao(e.getExercicioUid(), e.getExercicioId())
                    || indice.temAlternativa(e.getExercicioUid(), e.getExercicioId()));
            return new Procurado(trocado ? null : e.getExercicioUid(), e.getExercicioId(),
                    nomeExecutado(indice, e.getExercicioUid(), e.getExercicioId(), daBiblioteca));
        }).distinct().toList();
    }

    /** Nomes da biblioteca (filtrada pela consultoria) só do que o índice não conhece: a troca livre. */
    private Map<UUID, String> nomesForaDaVersao(List<RegistroDeTrabalho> registros, Map<UUID, IndiceVersao> indicesLidos) {
        Set<UUID> ids = new HashSet<>();
        for (RegistroDeTrabalho r : registros) {
            IndiceVersao indice = indicesLidos.get(r.planoVersaoId());
            if (r.exercicioId() != null && (indice == null || indice.foraDaVersao(r.exercicioUid(), r.exercicioId()))) {
                ids.add(r.exercicioId());
            }
        }
        Map<UUID, String> nomes = new HashMap<>();
        if (!ids.isEmpty()) {
            biblioteca.findAllById(ids).forEach(e -> nomes.put(e.getId(), e.getNome()));
        }
        return nomes;
    }

    /** O nome do que o aluno fez, pela regra do {@code nomeFeito}, mas nulo (não casa) em vez de um nome genérico. */
    private static String nomeExecutado(IndiceVersao indice, UUID exercicioUid, UUID exercicioId, Map<UUID, String> daBiblioteca) {
        if (indice == null || indice.foraDaVersao(exercicioUid, exercicioId)) {
            return daBiblioteca.get(exercicioId);
        }
        return indice.nomeExercicio(exercicioUid, exercicioId);
    }

    private static final Pattern ACENTOS = Pattern.compile("\\p{M}+");
    private static final Pattern ESPACOS = Pattern.compile("\\s+");

    /** Nome sem diferença de maiúscula, acento e espaço sobrando; nulo se vazio. A comparação é sempre do nome inteiro. */
    public static String chaveDoNome(String nome) {
        if (nome == null) {
            return null;
        }
        String semAcento = ACENTOS.matcher(Normalizer.normalize(nome, Normalizer.Form.NFKD)).replaceAll("");
        String chave = ESPACOS.matcher(semAcento).replaceAll(" ").strip().toLowerCase(Locale.ROOT);
        return chave.isEmpty() ? null : chave;
    }

    /** {@code nomes}: nomes da biblioteca, para a troca livre (exercício fora da versão, que o índice não conhece). */
    static List<DiaDeTreino> agrupar(List<ExecucaoSerie> lista, Map<UUID, IndiceVersao> indices, Map<UUID, String> grupos,
                                     Map<UUID, String> nomes, boolean comObservacao,
                                     Function<String, List<EtapaRegistrada>> lerEtapas,
                                     Function<String, MontagemDoAparelho> lerMontagem) {
        Map<LocalDate, Map<UUID, List<ExecucaoSerie>>> porDia = new LinkedHashMap<>();
        for (ExecucaoSerie e : lista) {
            porDia.computeIfAbsent(e.getData(), d -> new LinkedHashMap<>())
                    .computeIfAbsent(e.getSessaoUid(), s -> new ArrayList<>()).add(e);
        }
        List<DiaDeTreino> dias = new ArrayList<>();
        porDia.forEach((data, sessoes) -> {
            List<SessaoFeita> feitas = new ArrayList<>();
            sessoes.forEach((sessaoUid, series) -> {
                IndiceVersao indice = indices.get(series.get(0).getPlanoVersaoId());
                series.sort(Comparator.comparingInt(e -> ordem(indice, e)));
                Map<UUID, List<SerieFeita>> porExercicio = new LinkedHashMap<>();
                Map<UUID, UUID> exercicioIds = new HashMap<>();
                for (ExecucaoSerie e : series) {
                    // O plano pode ter mudado no meio do dia: tipo, papel e pedido são os da versão desta série.
                    IndiceVersao daSerie = indices.get(e.getPlanoVersaoId());
                    exercicioIds.put(e.getExercicioUid(), e.getExercicioId());
                    String tipo = daSerie == null ? null : daSerie.serie(e.getSerieUid())
                            .map(IndiceVersao.LocalSerie::tipo).orElse(null);
                    porExercicio.computeIfAbsent(e.getExercicioUid(), x -> new ArrayList<>())
                            .add(new SerieFeita(e.getId(), e.getSerieUid(), tipo, e.isSerieTrabalho(), e.getCarga(),
                                    e.getUnidade(), e.getRepeticoes(), e.isConcluida(), comObservacao ? e.getObservacao() : null,
                                    lerEtapas.apply(e.getEtapas()), e.getReferenciaCarga(), e.getReferenciaOrigem(),
                                    daSerie == null ? null : daSerie.papel(e.getSerieUid()), e.getPlacas(),
                                    e.getPesoDaPlacaKg(), e.getCargaExtra(), comObservacao ? lerMontagem.apply(e.getMontagem()) : null,
                                    e.getPerfilId(), (daSerie == null || !comObservacao) ? null
                                            : daSerie.divisaoPedida(e.getSerieUid(), e.getExercicioUid(), e.getExercicioId())));
                }
                List<ExercicioFeito> exercicios = new ArrayList<>();
                porExercicio.forEach((exercicioUid, feitas2) -> exercicios.add(new ExercicioFeito(exercicioUid,
                        exercicioIds.get(exercicioUid), nomeFeito(indice, exercicioUid, exercicioIds.get(exercicioUid), nomes),
                        grupos.get(exercicioIds.get(exercicioUid)), feitas2)));
                feitas.add(new SessaoFeita(sessaoUid, indice == null ? "Sessão" : indice.nomeSessao(sessaoUid),
                        series.get(0).getPlanoVersaoId(), exercicios, series.stream().anyMatch(ExecucaoSerie::isPlanoAnterior)));
            });
            dias.add(new DiaDeTreino(data, feitas));
        });
        return dias;
    }

    private static String nomeFeito(IndiceVersao indice, UUID exercicioUid, UUID exercicioId, Map<UUID, String> nomes) {
        if (indice == null) {
            return nomes.getOrDefault(exercicioId, "Exercício");
        }
        return indice.foraDaVersao(exercicioUid, exercicioId)
                ? nomes.getOrDefault(exercicioId, indice.nomeExercicio(exercicioUid))
                : indice.nomeExercicio(exercicioUid, exercicioId);
    }

    private static String nomeDaPosicao(MontagemDoAparelho m) {
        return m == null ? null : m.perfil() == null ? m.apelido() : m.apelido() + " · Perfil " + m.perfil().rotulo();
    }

    private MontagemDoAparelho lerMontagem(String montagem) {
        return montagem == null ? null : json.readValue(montagem, MontagemDoAparelho.class);
    }

    private List<EtapaRegistrada> lerEtapas(String etapas) {
        return etapas == null ? null : List.of(json.readValue(etapas, EtapaRegistrada[].class));
    }

    private static int ordem(IndiceVersao indice, ExecucaoSerie e) {
        return indice == null ? 0 : indice.serie(e.getSerieUid()).map(IndiceVersao.LocalSerie::ordem).orElse(0);
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }
}
