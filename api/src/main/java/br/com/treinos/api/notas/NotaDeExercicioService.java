package br.com.treinos.api.notas;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.atencao.DorNaNota;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.SincronizacaoService;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.LoteResponse;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ResultadoRegistro;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.Situacao;
import br.com.treinos.api.ligacoes.EtiquetaDosRegistros;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotaDoAluno;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotaParaTreinador;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotasDoAlunoResponse;
import br.com.treinos.api.notas.NotaDeExercicioDtos.NotasDoTreinadorResponse;
import br.com.treinos.api.notas.NotaDeExercicioDtos.RegistroNota;
import br.com.treinos.api.notas.NotaDeExercicioDtos.UltimaNota;
import br.com.treinos.api.notas.NotaDeExercicioDtos.UltimasNotasResponse;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Recebe o lote de notas de exercício escritas no aparelho (a mesma fila das séries). Cada registro é conferido contra a versão
 * publicada de TREINO que o aluno via e gravado de forma idempotente (pelo id do aparelho e pela chave natural; vence o horário
 * do aparelho mais novo). Um registro ruim vira {@code RECUSADO} com motivo, sem derrubar o lote. A consultoria e o aluno vêm
 * sempre da sessão. Só o registro aceito é gravado; recusa só sai na resposta. Apagar é o mesmo registro com texto nulo.
 *
 * <p>O texto é dado sensível: nunca em log, auditoria nem mensagem de erro. Os motivos são textos fixos.</p>
 */
@Service
public class NotaDeExercicioService {

    static final int DIAS_PARA_TRAS = 60;
    static final int TEXTO_MAXIMO = 300;
    static final int ULTIMAS_MAXIMO = 200;
    private static final int PERIODO_PADRAO_DIAS = 13;
    private static final int PERIODO_MAXIMO_DIAS = 366;
    private static final String ACEITO = "ACEITO";

    private final NotaDeExercicioUpsert upsert;
    private final NotaDeExercicioRepository notas;
    private final ExerciciosDaVersao versoes;
    private final AlunoRepository alunos;
    private final br.com.treinos.api.atencao.AvisoNotaNoTreinoRepository avisos;
    private final br.com.treinos.api.atencao.NotaNoTreinoAtencao notaNoTreino;
    private final SincronizacaoService sincronizacao;
    private final EtiquetaDosRegistros etiquetas;

    public NotaDeExercicioService(NotaDeExercicioUpsert upsert, NotaDeExercicioRepository notas, ExerciciosDaVersao versoes,
                                  AlunoRepository alunos, br.com.treinos.api.atencao.NotaNoTreinoAtencao notaNoTreino,
                                  br.com.treinos.api.atencao.AvisoNotaNoTreinoRepository avisos,
                                  SincronizacaoService sincronizacao, EtiquetaDosRegistros etiquetas) {
        this.etiquetas = etiquetas;
        this.sincronizacao = sincronizacao;
        this.avisos = avisos;
        this.notaNoTreino = notaNoTreino;
        this.upsert = upsert;
        this.notas = notas;
        this.versoes = versoes;
        this.alunos = alunos;
    }

    @Transactional
    public LoteResponse receber(UUID consultoriaId, UUID alunoId, List<RegistroNota> lote) {
        etiquetas.travar(List.of(alunoId));
        Map<UUID, ExerciciosDaVersao.Versao> indices = versoes.carregar(lote.stream()
                .map(RegistroNota::planoVersaoId).filter(Objects::nonNull).distinct().toList());
        Map<UUID, NotaDeExercicioUpsert.Chave> existentes = upsert.existentes(lote.stream()
                .map(RegistroNota::id).filter(Objects::nonNull).distinct().toList());
        Map<UUID, Boolean> trocaLivre = trocaLivre(consultoriaId, lote, indices);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Instant limiteFuturo = Instant.now().plus(Duration.ofDays(2));
        List<ResultadoRegistro> resultados = new ArrayList<>();
        // Nomes dos exercícios das notas que nasceram com texto e geraram aviso no app (o push sai depois do commit).
        List<String> pushes = new ArrayList<>();
        for (RegistroNota r : lote) {
            String motivo = motivoParaRecusar(r, alunoId, indices, existentes, trocaLivre, hoje, limiteFuturo);
            if (motivo != null) {
                resultados.add(new ResultadoRegistro(r.id(), Situacao.RECUSADO, motivo));
                continue;
            }
            String texto = textoNormalizado(r);
            ExerciciosDaVersao.Exercicio doItem = indices.get(r.planoVersaoId()).exercicios().get(r.exercicioUid());
            UUID gravado = doItem.doRegistro(r.exercicioId());
            var gravou = upsert.gravar(new NotaDeExercicioUpsert.Linha(r.id(), consultoriaId, alunoId, r.planoVersaoId(),
                    r.sessaoUid(), r.exercicioUid(), gravado, r.data(), texto, r.alteradoNoAparelhoEm(),
                    doItem.ligacaoDoRegistro(gravado)));
            // Só a nota que NASCE com texto avisa (editar, apagar e reenvio não); o texto nunca vai para o aviso.
            if (texto != null && gravou == NotaDeExercicioUpsert.Resultado.INSERIDO
                    && notaNoTreino.registrar(consultoriaId, alunoId, r.id())) {
                pushes.add(indices.get(r.planoVersaoId()).exercicios().get(r.exercicioUid()).nomeDo(r.exercicioId()));
            }
            existentes.putIfAbsent(r.id(), chaveDe(alunoId, r));
            resultados.add(new ResultadoRegistro(r.id(),
                    gravou == NotaDeExercicioUpsert.Resultado.IGNORADO_ANTIGO ? Situacao.IGNORADO_ANTIGO : Situacao.ACEITO, null));
        }
        enviarPushDepoisDoCommit(consultoriaId, alunoId, pushes);
        return new LoteResponse(resultados);
    }

    /**
     * Nota do exercício trocado pela troca livre (D10 de {@code docs/planos/placas-no-aluno.md}): os {@code exercicioId} fora do
     * plano e das alternativas vão numa consulta só, pela mesma regra da sincronização das séries.
     */
    private Map<UUID, Boolean> trocaLivre(UUID consultoriaId, List<RegistroNota> lote,
                                          Map<UUID, ExerciciosDaVersao.Versao> indices) {
        Set<UUID> ids = new HashSet<>();
        for (RegistroNota r : lote) {
            ExerciciosDaVersao.Versao v = r.planoVersaoId() == null ? null : indices.get(r.planoVersaoId());
            ExerciciosDaVersao.Exercicio e = v == null ? null : v.exercicios().get(r.exercicioUid());
            if (e != null && !e.aceita(r.exercicioId())) {
                ids.add(r.exercicioId());
            }
        }
        return sincronizacao.exerciciosDaTrocaLivre(consultoriaId, ids);
    }

    /**
     * Manda o push ao responsável só depois do commit da gravação, com a consultoria e o aluno da sessão. O texto da nota nunca vai:
     * só o nome do exercício. {@code NotaNoTreinoAtencao.enviarPush} não lança.
     */
    private void enviarPushDepoisDoCommit(UUID consultoriaId, UUID alunoId, List<String> nomesDosExercicios) {
        if (nomesDosExercicios.isEmpty()) {
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                nomesDosExercicios.forEach(nome -> notaNoTreino.enviarPush(consultoriaId, alunoId, nome));
            }
        });
    }

    /** Notas do próprio aluno (da sessão) no período, as apagadas inclusive (texto nulo). */
    @Transactional(readOnly = true)
    public NotasDoAlunoResponse doAlunoDaSessao(UUID alunoId, LocalDate de, LocalDate ate) {
        LocalDate[] periodo = periodo(de, ate);
        return new NotasDoAlunoResponse(paraOAluno(notas.findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(
                alunoId, ACEITO, periodo[0], periodo[1])));
    }

    /** A última nota com texto de cada exercício da biblioteca do aluno, as 200 mais recentes. */
    @Transactional(readOnly = true)
    public UltimasNotasResponse ultimasDoAlunoDaSessao(UUID alunoId) {
        Map<UUID, NotaDeExercicio> maisNova = new HashMap<>();
        for (NotaDeExercicio n : notas.ultimasPorExercicio(alunoId)) {
            maisNova.merge(n.getExercicioId(), n, (a, b) -> b.getAlteradoNoAparelhoEm().isAfter(a.getAlteradoNoAparelhoEm()) ? b : a);
        }
        return new UltimasNotasResponse(maisNova.values().stream()
                .sorted(Comparator.comparing(NotaDeExercicio::getData).reversed().thenComparing(NotaDeExercicio::getExercicioId))
                .limit(ULTIMAS_MAXIMO)
                .map(n -> new UltimaNota(n.getExercicioId(), n.getData(), n.getTexto()))
                .toList());
    }

    /**
     * Notas com texto de um aluno, vistas pelo treinador ({@code REGISTRO_LER} na rota). Aluno de outra consultoria = 404. O
     * texto sai nulo sem {@code ALUNO_SENSIVEL_LER}.
     */
    @Transactional(readOnly = true)
    public NotasDoTreinadorResponse doAluno(UUID alunoId, LocalDate de, LocalDate ate) {
        exigirAluno(alunoId);
        LocalDate[] periodo = periodo(de, ate);
        List<NotaDeExercicio> lista = notas.findByAlunoIdAndSituacaoAndTextoIsNotNullAndDataBetweenOrderByDataDescIdAsc(
                alunoId, ACEITO, periodo[0], periodo[1]);
        Map<UUID, ExerciciosDaVersao.Versao> versao = versoes.carregar(lista.stream()
                .map(NotaDeExercicio::getPlanoVersaoId).distinct().toList());
        boolean sensivel = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        Set<UUID> comAviso = lista.isEmpty() ? Set.of() : avisos.findByAlunoIdAndNotaIdIn(alunoId,
                lista.stream().map(NotaDeExercicio::getId).toList()).stream().map(br.com.treinos.api.atencao.AvisoNotaNoTreino::getNotaId).collect(Collectors.toSet());
        return new NotasDoTreinadorResponse(lista.stream().map(n -> new NotaParaTreinador(n.getId(), n.getSessaoUid(),
                n.getExercicioUid(), n.getExercicioId(), nomeDoExercicio(versao, n), n.getData(),
                sensivel ? n.getTexto() : null, comAviso.contains(n.getId()),
                sensivel ? DorNaNota.menciona(n.getTexto()) : null)).toList(),
                notaNoTreino.ligadaParaOAluno(alunoId));
    }

    /**
     * "Visto" das notas de uma sessão concluída: o treinador que pode ler o texto abriu o treino. Quem chama confere a permissão e
     * carrega a sessão do banco (consultoria, aluno, versão, sessão e dia nunca vêm do cliente). Idempotente.
     */
    @Transactional
    public void marcarVistasDaSessao(UUID consultoriaId, UUID alunoId, UUID planoVersaoId, UUID sessaoUid, LocalDate data,
                                    UUID usuarioId) {
        upsert.marcarVistas(consultoriaId, alunoId, planoVersaoId, sessaoUid, data, Instant.now().truncatedTo(ChronoUnit.MICROS), usuarioId);
    }

    /**
     * Exportação de dados: todas as notas aceitas, sem o limite de período das telas. Quem chama confere {@code REGISTRO_LER};
     * o texto só sai com {@code ALUNO_SENSIVEL_LER}.
     */
    @Transactional(readOnly = true)
    public List<NotaDoAluno> completoDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        boolean sensivel = AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        return paraOAluno(notas.findByAlunoIdAndSituacaoAndDataBetweenOrderByDataDescIdAsc(alunoId, ACEITO,
                LocalDate.of(2000, 1, 1), LocalDate.now(Fuso.BRASILIA).plusDays(366))).stream()
                .map(n -> sensivel ? n : new NotaDoAluno(n.id(), n.planoVersaoId(), n.sessaoUid(), n.exercicioUid(),
                        n.exercicioId(), n.data(), null, n.alteradoNoAparelhoEm(), n.vistoEm()))
                .toList();
    }

    /** Exportação de dados: só as datas dos avisos "Nota no treino" do aluno (sem texto, nome nem id da nota). */
    @Transactional(readOnly = true)
    public List<NotaDeExercicioDtos.AvisoDaNotaExportado> avisosDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        return avisos.findByAlunoIdOrderByCriadoEmAsc(alunoId).stream()
                .map(a -> new NotaDeExercicioDtos.AvisoDaNotaExportado(a.getCriadoEm(), a.getVistoEm())).toList();
    }

    /**
     * Para a lista de sessões concluídas: as sessões (versão, sessão e dia) do período com nota de texto. Só chaves, nunca o
     * texto: o "comNota" vale mesmo para quem não pode ler o texto.
     */
    @Transactional(readOnly = true)
    public Set<NotaDeExercicioRepository.ChaveDaSessao> sessoesComNota(UUID alunoId, LocalDate de, LocalDate ate) {
        return notas.sessoesComNota(alunoId, de, ate).stream().collect(Collectors.toSet());
    }

    /**
     * As sessões (versão, sessão e dia) do período com nota que fala de dor. Lê o texto: quem chama confere
     * {@code ALUNO_SENSIVEL_LER}; daqui só saem as chaves.
     */
    @Transactional(readOnly = true)
    public Set<NotaDeExercicioRepository.ChaveDaSessao> sessoesComDor(UUID alunoId, LocalDate de, LocalDate ate) {
        return notas.findByAlunoIdAndSituacaoAndTextoIsNotNullAndDataBetweenOrderByDataDescIdAsc(alunoId, ACEITO, de, ate).stream()
                .filter(n -> DorNaNota.menciona(n.getTexto()))
                .map(n -> new NotaDeExercicioRepository.ChaveDaSessao(n.getPlanoVersaoId(), n.getSessaoUid(), n.getData()))
                .collect(Collectors.toSet());
    }

    private static List<NotaDoAluno> paraOAluno(List<NotaDeExercicio> lista) {
        return lista.stream().map(n -> new NotaDoAluno(n.getId(), n.getPlanoVersaoId(), n.getSessaoUid(), n.getExercicioUid(),
                n.getExercicioId(), n.getData(), n.getTexto(), n.getAlteradoNoAparelhoEm(), n.getVistoEm())).toList();
    }

    private static String nomeDoExercicio(Map<UUID, ExerciciosDaVersao.Versao> versoes, NotaDeExercicio n) {
        ExerciciosDaVersao.Versao v = versoes.get(n.getPlanoVersaoId());
        ExerciciosDaVersao.Exercicio e = v == null ? null : v.exercicios().get(n.getExercicioUid());
        return e == null ? null : e.nomeDo(n.getExercicioId());
    }

    private static LocalDate[] periodo(LocalDate de, LocalDate ate) {
        LocalDate fim = ate == null ? LocalDate.now(Fuso.BRASILIA) : ate;
        LocalDate inicio = de == null ? fim.minusDays(PERIODO_PADRAO_DIAS) : de;
        if (inicio.isAfter(fim) || ChronoUnit.DAYS.between(inicio, fim) > PERIODO_MAXIMO_DIAS) {
            throw new BadRequestException("Período inválido (até 1 ano).");
        }
        return new LocalDate[] {inicio, fim};
    }

    private void exigirAluno(UUID alunoId) {
        Exigir.existe(alunos.findById(alunoId), () -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private static NotaDeExercicioUpsert.Chave chaveDe(UUID alunoId, RegistroNota r) {
        return new NotaDeExercicioUpsert.Chave(alunoId, r.planoVersaoId(), r.exercicioUid(), r.data());
    }

    /** Texto depois do strip; em branco vira nulo (nota apagada). Só chamar com o registro já validado. */
    private static String textoNormalizado(RegistroNota r) {
        if (r.texto() == null) {
            return null;
        }
        String limpo = r.texto().strip();
        return limpo.isEmpty() ? null : limpo;
    }

    private static String motivoParaRecusar(RegistroNota r, UUID alunoId, Map<UUID, ExerciciosDaVersao.Versao> indices,
                                            Map<UUID, NotaDeExercicioUpsert.Chave> existentes,
                                            Map<UUID, Boolean> trocaLivre, LocalDate hoje, Instant limiteFuturo) {
        if (r.id() == null || r.planoVersaoId() == null || r.sessaoUid() == null || r.exercicioUid() == null
                || r.data() == null || r.alteradoNoAparelhoEm() == null) {
            return "Registro incompleto.";
        }
        ExerciciosDaVersao.Versao versao = indices.get(r.planoVersaoId());
        if (versao == null || !alunoId.equals(versao.alunoId())) {
            return "Treino não encontrado para este aluno.";
        }
        ExerciciosDaVersao.Exercicio exercicio = versao.exercicios().get(r.exercicioUid());
        if (exercicio == null || !r.sessaoUid().equals(exercicio.sessaoUid())) {
            return "Exercício não existe nesta versão do treino.";
        }
        if (!exercicio.aceita(r.exercicioId())
                && (trocaLivre == null || !Objects.equals(trocaLivre.get(r.exercicioId()), exercicio.cardio()))) {
            return "Exercício da biblioteca não confere com o do treino.";
        }
        if (r.texto() != null) {
            // O Postgres não guarda o caractere nulo em texto: sem esta recusa o insert falharia e derrubaria o lote inteiro.
            if (r.texto().indexOf('\u0000') >= 0) {
                return "Nota com caractere inválido.";
            }
            String limpo = r.texto().strip();
            if (limpo.codePointCount(0, limpo.length()) > TEXTO_MAXIMO) {
                return "Nota longa demais (até " + TEXTO_MAXIMO + " caracteres).";
            }
        }
        if (r.data().isBefore(hoje.minusDays(DIAS_PARA_TRAS))) {
            return "Data fora do período aceito (até 60 dias para trás).";
        }
        // Nota não se escreve no futuro (hoje em Brasília é o limite). Só passa apagar uma nota que já existia
        // (app antigo que gravou no futuro): nunca uma nota nova nem uma edição.
        boolean apagando = r.texto() == null || r.texto().isBlank();
        if (r.data().isAfter(hoje) && (!existentes.containsKey(r.id()) || !apagando)) {
            return "Data no futuro: a nota só pode ser escrita até hoje. Atualize o app e abra o treino de hoje.";
        }
        if (r.alteradoNoAparelhoEm().isAfter(limiteFuturo)) {
            return "Horário do aparelho inválido.";
        }
        NotaDeExercicioUpsert.Chave existente = existentes.get(r.id());
        if (existente != null && !existente.equals(chaveDe(alunoId, r))) {
            return "Identificador já usado por outro registro.";
        }
        return null;
    }
}
