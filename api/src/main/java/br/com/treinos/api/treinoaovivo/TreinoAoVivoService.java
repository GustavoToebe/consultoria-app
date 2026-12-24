package br.com.treinos.api.treinoaovivo;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.execucao.ExecucaoSerie;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.EtapaRegistrada;
import br.com.treinos.api.sessoesconcluidas.SessaoConcluidaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Agora;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Detalhe;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.DoAluno;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Exercicio;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Preferencia;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Serie;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Sinal;
import br.com.treinos.api.treinoaovivo.TreinoAoVivoDtos.Treinando;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Acompanhamento ao vivo (E2 2A). A presença só nasce e se renova pelo sinal direto do app (nunca pelo lote de registros,
 * então um envio offline antigo não abre nada); o progresso é lido das séries já gravadas, sem segunda gravação de carga.
 * O aluno pode desligar: aí nada dele é guardado. Sinal com mais de 90 s é atrasado; com mais de 5 min o aluno sai do grupo. Permissão e trava de equipe valem a cada leitura.
 */
@Service
public class TreinoAoVivoService {

    static final Duration ATRASO = Duration.ofSeconds(90);
    static final Duration SAI = Duration.ofMinutes(5);
    /** Início informado pelo aparelho mais velho que isto (ou no futuro) não vale: conta do primeiro sinal. */
    private static final Duration INICIO_MAXIMO = Duration.ofHours(12);

    private final TreinoAoVivoRepository aoVivo;
    private final TreinoAoVivoUpsert gravacao;
    private final AlunoRepository alunos;
    private final ExecucaoSerieRepository series;
    private final SessaoConcluidaRepository concluidas;
    private final IndicesDeVersao indices;
    private final ExercicioRepository biblioteca;
    private final JsonMapper json;
    private final Auditoria auditoria;

    public TreinoAoVivoService(TreinoAoVivoRepository aoVivo, TreinoAoVivoUpsert gravacao, AlunoRepository alunos, ExecucaoSerieRepository series,
                               SessaoConcluidaRepository concluidas, IndicesDeVersao indices, ExercicioRepository biblioteca,
                               JsonMapper json, Auditoria auditoria) {
        this.auditoria = auditoria;
        this.aoVivo = aoVivo;
        this.gravacao = gravacao;
        this.alunos = alunos;
        this.series = series;
        this.concluidas = concluidas;
        this.indices = indices;
        this.biblioteca = biblioteca;
        this.json = json;
    }

    @Transactional
    public void sinal(UUID alunoId, Sinal s) {
        IndiceVersao versao = indices.carregar(List.of(s.planoVersaoId())).get(s.planoVersaoId());
        if (versao == null || !alunoId.equals(versao.alunoId()) || !versao.temSessao(s.sessaoUid())) {
            throw new NaoEncontradoException("Treino não encontrado.");
        }
        // Desligado pelo aluno: aceita e descarta (app antigo ou envio atrasado não abrem presença).
        if (!gravacao.ligado(TenantContext.get(), alunoId)) {
            return;
        }
        // Só hoje e a véspera (o treino que atravessa a meia-noite): treino antigo não vira presença.
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (s.data().isAfter(hoje) || s.data().isBefore(hoje.minusDays(1))) {
            return;
        }
        Instant agora = Instant.now();
        Instant parado = agora.minus(SAI);
        if (!s.ativo()) {
            gravacao.encerrar(TenantContext.get(), alunoId, s.planoVersaoId(), s.sessaoUid(), s.data(), agora, s.sequencia(), parado);
            return;
        }
        Instant informado = s.iniciadoEm();
        Instant inicio = informado != null && !informado.isAfter(agora) && informado.isAfter(agora.minus(INICIO_MAXIMO))
                ? informado : null;
        UUID exercicio = versao.exerciciosDaSessao(s.sessaoUid()).stream().map(IndiceVersao.ExercicioDaSessao::exercicioUid)
                .filter(uid -> uid.equals(s.exercicioUid())).findFirst().orElse(null);
        gravacao.sinalizar(TenantContext.get(), alunoId, s.planoVersaoId(), s.sessaoUid(), s.data(), exercicio, inicio, agora,
                s.sequencia(), parado);
    }

    @Transactional(readOnly = true)
    public Preferencia preferencia(UUID alunoId) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return new Preferencia(aluno.getTreinoAoVivoDesligadoEm() == null);
    }

    /** Desligar apaga o sinal guardado na mesma transação, então não há o que as leituras da equipe mostrarem. */
    @Transactional
    public Preferencia definirPreferencia(UUID alunoId, boolean ligado) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (ligado != (aluno.getTreinoAoVivoDesligadoEm() == null)) {
            UUID consultoriaId = TenantContext.get();
            alunos.definirTreinoAoVivoDesligadoEm(consultoriaId, alunoId, ligado ? null : Instant.now());
            if (!ligado) {
                gravacao.apagar(consultoriaId, alunoId);
            }
            auditoria.registrarEvento(ligado ? "TREINO_AO_VIVO_LIGADO" : "TREINO_AO_VIVO_DESLIGADO", "ALUNO", alunoId,
                    ligado ? "Voltou a mostrar o treino em andamento." : "Deixou de mostrar o treino em andamento.");
        }
        return new Preferencia(ligado);
    }

    @Transactional(readOnly = true)
    public Agora agora(boolean meus, UUID usuarioId) {
        Instant agora = Instant.now();
        List<TreinoAoVivo> linhas = aoVivo.findByEncerradoFalseAndRecebidoEmAfter(agora.minus(SAI));
        if (linhas.isEmpty()) {
            return new Agora(List.of());
        }
        UUID responsavel = AlunosDoEscopo.responsavel(meus, usuarioId);
        Map<UUID, Aluno> doEscopo = alunos.findAllById(linhas.stream().map(TreinoAoVivo::getAlunoId).toList()).stream()
                .filter(a -> a.isAtivo() && (responsavel == null || responsavel.equals(a.getResponsavelId())))
                .collect(Collectors.toMap(Aluno::getId, a -> a));
        linhas = semConcluidas(linhas.stream().filter(l -> doEscopo.containsKey(l.getAlunoId())).toList());
        Map<UUID, IndiceVersao> versoes = indices.carregar(linhas.stream().map(TreinoAoVivo::getPlanoVersaoId).distinct().toList());
        // shortcut: uma leitura de séries por aluno treinando; juntar numa consulta se passar de algumas dezenas ao mesmo tempo.
        return new Agora(linhas.stream()
                .filter(l -> versoes.containsKey(l.getPlanoVersaoId()))
                .sorted(Comparator.comparing(TreinoAoVivo::getIniciadoEm))
                .map(l -> {
                    Detalhe d = detalhe(l, versoes.get(l.getPlanoVersaoId()), agora);
                    return new Treinando(l.getAlunoId(), doEscopo.get(l.getAlunoId()).getNome(), d.sessao(),
                            d.exercicios().stream().filter(Exercicio::atual).map(Exercicio::nome).findFirst().orElse(null),
                            d.seriesFeitas(), d.seriesTotal(), d.atualizadoHaSegundos(), d.atrasado());
                }).toList());
    }

    /** Aluno de outra consultoria (ou fora da trava, que o interceptor barra antes) = 404. */
    @Transactional(readOnly = true)
    public DoAluno doAluno(UUID alunoId) {
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        if (!aluno.isAtivo()) {
            return new DoAluno(null);
        }
        Instant agora = Instant.now();
        List<TreinoAoVivo> linha = semConcluidas(aoVivo.findById(alunoId)
                .filter(l -> !l.isEncerrado() && l.getRecebidoEm().isAfter(agora.minus(SAI))).stream().toList());
        if (linha.isEmpty()) {
            return new DoAluno(null);
        }
        TreinoAoVivo l = linha.getFirst();
        IndiceVersao versao = indices.carregar(List.of(l.getPlanoVersaoId())).get(l.getPlanoVersaoId());
        return new DoAluno(versao == null ? null : detalhe(l, versao, agora));
    }

    /** A conclusão que chegou (mesmo sem o sinal de fim) tira o aluno do grupo; reaberta, ele volta enquanto houver sinal. */
    private List<TreinoAoVivo> semConcluidas(List<TreinoAoVivo> linhas) {
        if (linhas.isEmpty()) {
            return linhas;
        }
        Set<String> prontas = concluidas.findByAlunoIdInAndSituacaoAndConcluidaTrueAndDataIn(
                        linhas.stream().map(TreinoAoVivo::getAlunoId).toList(), "ACEITO",
                        linhas.stream().map(TreinoAoVivo::getData).distinct().toList())
                .stream().map(c -> c.getAlunoId() + "|" + c.getPlanoVersaoId() + "|" + c.getSessaoUid() + "|" + c.getData())
                .collect(Collectors.toSet());
        return linhas.stream()
                .filter(l -> !prontas.contains(l.getAlunoId() + "|" + l.getPlanoVersaoId() + "|" + l.getSessaoUid() + "|" + l.getData()))
                .toList();
    }

    private Detalhe detalhe(TreinoAoVivo l, IndiceVersao versao, Instant agora) {
        Map<UUID, ExecucaoSerie> gravadas = series
                .findByAlunoIdAndDataBetweenOrderByDataDesc(l.getAlunoId(), l.getData(), l.getData()).stream()
                .filter(e -> e.getPlanoVersaoId().equals(l.getPlanoVersaoId()) && e.getSessaoUid().equals(l.getSessaoUid()))
                .collect(Collectors.toMap(ExecucaoSerie::getSerieUid, e -> e));
        // Nomes da troca livre: exercício que não é o do plano nem alternativa da versão.
        Set<UUID> foraDaVersao = gravadas.values().stream()
                .filter(e -> versao.foraDaVersao(e.getExercicioUid(), e.getExercicioId()))
                .map(ExecucaoSerie::getExercicioId).collect(Collectors.toSet());
        Map<UUID, String> nomes = foraDaVersao.isEmpty() ? Map.of() : biblioteca.findByIdIn(foraDaVersao).stream()
                .collect(Collectors.toMap(br.com.treinos.api.biblioteca.Exercicio::getId,
                        br.com.treinos.api.biblioteca.Exercicio::getNome));
        var doPlano = versao.seriesEmOrdem(l.getSessaoUid());
        // Aquecimento e feeder aparecem na sequência, mas ficam fora do "x de y séries" e do volume, como no treino concluído.
        int feitas = 0;
        BigDecimal volume = null;
        List<Exercicio> exercicios = new ArrayList<>();
        for (IndiceVersao.ExercicioDaSessao e : versao.exerciciosDaSessao(l.getSessaoUid())) {
            List<Serie> linhas = new ArrayList<>();
            UUID trocado = null;
            for (var par : doPlano) {
                if (!par.getValue().exercicioUid().equals(e.exercicioUid())) {
                    continue;
                }
                ExecucaoSerie gravada = gravadas.get(par.getKey());
                List<EtapaRegistrada> etapas = gravada == null || gravada.getEtapas() == null ? null
                        : List.of(json.readValue(gravada.getEtapas(), EtapaRegistrada[].class));
                boolean feita = gravada != null && (etapas == null ? gravada.isConcluida()
                        : etapas.stream().anyMatch(x -> "FEITA".equals(x.situacao())));
                if (gravada != null && gravada.getExercicioId() != null) {
                    trocado = gravada.getExercicioId();
                }
                if (feita && !versao.preparatoria(par.getKey())) {
                    feitas++;
                    if (!"nenhuma".equals(par.getValue().unidade())) {
                        if (etapas == null) {
                            volume = somar(volume, gravada.getCarga(), gravada.getRepeticoes());
                        } else {
                            for (EtapaRegistrada x : etapas) {
                                if ("FEITA".equals(x.situacao())) {
                                    volume = somar(volume, x.carga(), x.repeticoes());
                                }
                            }
                        }
                    }
                }
                linhas.add(new Serie(par.getValue().tipo(), feita, feita ? gravada.getCarga() : null,
                        feita ? gravada.getRepeticoes() : null));
            }
            String nome = trocado != null && versao.foraDaVersao(e.exercicioUid(), trocado)
                    ? nomes.getOrDefault(trocado, versao.nomeExercicio(e.exercicioUid()))
                    : versao.nomeExercicio(e.exercicioUid(), trocado);
            exercicios.add(new Exercicio(nome, Objects.equals(e.exercicioUid(), l.getExercicioUid()), linhas));
        }
        Duration semSinal = Duration.between(l.getRecebidoEm(), agora);
        return new Detalhe(versao.nomeSessao(l.getSessaoUid()), l.getIniciadoEm(),
                Math.max(0, Duration.between(l.getIniciadoEm(), agora).toSeconds()), Math.max(0, semSinal.toSeconds()),
                semSinal.compareTo(ATRASO) > 0, feitas, versao.seriesDaSessao(l.getSessaoUid()), volume, exercicios);
    }

    private static BigDecimal somar(BigDecimal total, BigDecimal carga, Integer repeticoes) {
        if (carga == null || repeticoes == null) {
            return total;
        }
        BigDecimal parcela = carga.multiply(BigDecimal.valueOf(repeticoes));
        return total == null ? parcela : total.add(parcela);
    }
}
