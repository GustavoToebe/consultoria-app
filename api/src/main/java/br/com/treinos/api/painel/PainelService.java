package br.com.treinos.api.painel;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.atualizacoes.AtualizacaoRepository;
import br.com.treinos.api.atualizacoes.AtualizacaoService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.FilaDeInscricoesService;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.execucao.IndiceVersao;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.reengajamento.AvisosDeReengajamento;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.sessoesconcluidas.TreinosConcluidosService;
import br.com.treinos.api.recordes.RecordesDaSemanaService;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Tela Início do treinador. "Sem registro há N dias" (N escolhido por quem vê, de 1 a 90) é só informação: pode ter treinado sem registrar,
 * e nunca inativa ninguém.
 */
@Service
public class PainelService {

    public static final int DIAS_SEM_REGISTRO_PADRAO = 7;
    public static final int DIAS_SEM_REGISTRO_MAXIMO = 90;
    private static final int LIMITE_LISTA = 20;
    /** "A renovar": pasta que termina em até 7 dias (ou já terminou); igual a {@code DIAS_PARA_RENOVAR} do app. */
    public static final int DIAS_PARA_RENOVAR = 7;
    private static final int ULTIMAS_EXECUCOES = 10;
    /** As séries mais recentes do escopo que a atividade recente agrupa. */
    private static final int SERIES_LIDAS = 300;

    public record AlunoRef(UUID id, String nome) {
    }

    public record PlanoRef(UUID id, String titulo) {
    }

    /**
     * {@code avisoEnviadoEm}: quando saiu o push de reengajamento deste sumiço (o do último registro atual); nulo se nunca.
     * {@code planoDesde}: só de quem nunca registrou, o dia do primeiro treino publicado (de onde contam os {@code dias}).
     */
    public record AlunoSemRegistro(UUID id, String nome, LocalDate ultimoRegistro, Instant avisoEnviadoEm, LocalDate planoDesde, int dias) {
    }

    public record ExecucaoRecente(AlunoRef aluno, LocalDate data, String sessao, int series) {
    }

    public record PlanoTerminando(PlanoRef plano, AlunoRef aluno, LocalDate fim) {
    }

    public record PastaRef(UUID id, String titulo) {
    }

    /** Pasta que pede renovação (mesma forma do {@link PlanoTerminando}, mas de pasta). */
    public record PastaARenovar(PastaRef pasta, AlunoRef aluno, LocalDate fim) {
    }

    /**
     * {@code pastasParaRenovar} é lista (até 20, do fim mais antigo ao mais novo; vazia sem {@code TREINO_LER}, como a
     * {@code planosTerminando}). Os outros quatro campos novos são só contagens (sem nome nem id) e {@code null} quando o
     * treinador não pode ver (nunca zero): {@code pastasARenovar} (o total da lista, sem teto) e
     * {@code alunosSemPastaComPeriodo} pedem {@code TREINO_LER}; {@code alunosSemRegistroTotal}, {@code REGISTRO_LER};
     * {@code alunosSemAcesso} segue o {@code alunosAtivos} (sem permissão extra).
     * Contagens de acompanhamento (sem registro, planos terminando, pastas a renovar, sem pasta com período) só contam
     * alunos com acesso ao app ({@code usuarioId} não nulo): quem não tem acesso não registra nem atualiza. {@code alunosAtivos},
     * {@code alunosSemAcesso} e {@code alunosInativos} seguem sobre todos. As quatro contagens de atualização também
     * só leem alunos com acesso ({@code AtualizacaoRepository.linhasDoPainel}, a mesma fonte da lista que o cartão abre), menos a
     * {@code atualizacoesParaRevisar}: toda ENVIADA de aluno ativo, de qualquer pasta ({@code AtualizacaoRepository.enviadas}, como os Números).
     * As quatro contagens de atualização ({@code atualizacoesParaRevisar}, {@code atualizacoesAtrasadas},
     * {@code atualizacoesAvisaramAtraso}, {@code atualizacoesProximas}) são {@code null} (nunca zero) sem
     * {@code ATUALIZACAO_LER} + {@code ALUNO_SENSIVEL_LER}, como o {@code NumerosService}; com elas, zero é zero de verdade.
     * {@code sessoesConcluidas7Dias}: sessões concluídas (completas e parciais) dos alunos do escopo nos últimos
     * {@value RecordesDaSemanaService#DIAS} dias (hoje de Brasília incluído), só número; {@code null} (nunca zero) sem
     * {@code REGISTRO_LER} ou com o retorno desligado ({@code treinos.retorno.habilitado}).
     * {@code alunosInativos}: alunos inativos e não anonimizados do mesmo escopo ({@code meus}), só o número; como o
     * {@code alunosAtivos}, nunca é nulo nem pede permissão além da {@code PAINEL_VER} da rota.
     */
    public record PainelTreinador(long alunosAtivos, List<AlunoSemRegistro> alunosSemRegistro,
                                  List<ExecucaoRecente> ultimasExecucoes, List<PlanoTerminando> planosTerminando,
                                  Long atualizacoesParaRevisar, Long atualizacoesAtrasadas,
                                  Long atualizacoesAvisaramAtraso, Long atualizacoesProximas,
                                  Long pastasARenovar, List<PastaARenovar> pastasParaRenovar,
                                  Long alunosSemPastaComPeriodo, Long alunosSemRegistroTotal, Long alunosSemAcesso,
                                  Long sessoesConcluidas7Dias, long alunosInativos) {
    }

    private final AlunoRepository alunos;
    private final ExecucaoSerieRepository execucoes;
    private final PlanoTreinoRepository planos;
    private final IndicesDeVersao indices;
    private final AtualizacaoService atualizacoes;
    private final PastaRepository pastas;
    private final TreinosConcluidosService treinosConcluidos;
    private final RetornoProperties retorno;
    private final AvisosDeReengajamento avisosDeReengajamento;
    private final AtualizacaoRepository atualizacaoRepository;
    private final FilaDeInscricoesService fila;
    private final SemRegistroService semRegistro;

    public PainelService(AlunoRepository alunos, ExecucaoSerieRepository execucoes, PlanoTreinoRepository planos,
                         IndicesDeVersao indices, AtualizacaoService atualizacoes, PastaRepository pastas,
                         TreinosConcluidosService treinosConcluidos, RetornoProperties retorno,
                         AvisosDeReengajamento avisosDeReengajamento, AtualizacaoRepository atualizacaoRepository,
                         FilaDeInscricoesService fila, SemRegistroService semRegistro) {
        this.alunos = alunos;
        this.execucoes = execucoes;
        this.planos = planos;
        this.indices = indices;
        this.atualizacoes = atualizacoes;
        this.pastas = pastas;
        this.treinosConcluidos = treinosConcluidos;
        this.retorno = retorno;
        this.avisosDeReengajamento = avisosDeReengajamento;
        this.atualizacaoRepository = atualizacaoRepository;
        this.fila = fila;
        this.semRegistro = semRegistro;
    }

    @Transactional(readOnly = true)
    public PainelTreinador painel() {
        return painel(false, DIAS_SEM_REGISTRO_PADRAO);
    }

    @Transactional(readOnly = true)
    public PainelTreinador painel(boolean meus, int diasSemRegistro) {
        SemRegistroService.conferirDias(diasSemRegistro);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        UUID responsavelId = br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, meus ? ((br.com.treinos.api.security.UsuarioAutenticado)
                org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication().getPrincipal()).usuarioId() : null);
        List<Aluno> ativos = alunos.ativosDoEscopo(responsavelId);
        Map<UUID, Aluno> porId = ativos.stream().collect(Collectors.toMap(Aluno::getId, Function.identity()));
        // Acompanhamento só conta quem tem acesso ao app: sem acesso não registra nem atualiza (os convites são o passo certo).
        List<Aluno> acompanhados = ativos.stream().filter(a -> a.getUsuarioId() != null).toList();
        Map<UUID, Aluno> acompanhadosPorId = acompanhados.stream().collect(Collectors.toMap(Aluno::getId, Function.identity()));

        Map<UUID, LocalDate> ultimo = new HashMap<>();
        if (!acompanhados.isEmpty()) {
            execucoes.ultimoRegistro(acompanhadosPorId.keySet()).forEach(u -> ultimo.put(u.alunoId(), u.data()));
        }
        // A regra única do "Sem registro" (cartão, quadro do Treinos, tela e selo do menu): mais dias primeiro.
        List<SemRegistroService.Parado> paradosHaDias = semRegistro.parados(acompanhados, ultimo, diasSemRegistro, hoje);
        List<SemRegistroService.Parado> listados = paradosHaDias.stream().limit(LIMITE_LISTA).toList();
        Map<UUID, LocalDate> ultimoDosListados = new HashMap<>();
        listados.stream().filter(p -> p.ultimoRegistro() != null).forEach(p -> ultimoDosListados.put(p.aluno().getId(), p.ultimoRegistro()));
        // Uma consulta para os listados (até 20), só com REGISTRO_LER (sem ela a lista sai vazia).
        Map<UUID, Instant> avisados = br.com.treinos.api.equipe.AcessoAtual.pode("REGISTRO_LER")
                ? avisosDeReengajamento.doSumicoAtual(TenantContext.get(), ultimoDosListados) : Map.of();
        List<AlunoSemRegistro> listaSemRegistro = listados.stream()
                .map(p -> new AlunoSemRegistro(p.aluno().getId(), p.aluno().getNome(), p.ultimoRegistro(), avisados.get(p.aluno().getId()),
                        p.planoDesde(), p.dias()))
                .toList();

        List<PlanoTerminando> terminando = new ArrayList<>();
        List<PlanoTreino> vigentesQueTerminam = planos.findByAtivoTrueAndFimBetweenOrderByFimAsc(hoje, hoje.plusDays(7));
        // Sucessor agendado (V106): o vigente sai da lista se há OUTRO plano de treino agendado do mesmo aluno liberado até o dia
        // seguinte ao fim dele (a nova versão agendada do próprio vigente não é sucessor) (dias de Brasília). Liberado depois disso, o vigente continua listado (haverá intervalo sem plano).
        Map<UUID, List<PlanoTreino>> agendados = new HashMap<>();
        if (!vigentesQueTerminam.isEmpty()) {
            planos.agendadosDosAlunos(vigentesQueTerminam.stream().map(PlanoTreino::getAlunoId).distinct().toList())
                    .forEach(s -> agendados.computeIfAbsent(s.getAlunoId(), k -> new ArrayList<>()).add(s));
        }
        for (PlanoTreino p : vigentesQueTerminam) {
            boolean temSucessor = agendados.getOrDefault(p.getAlunoId(), List.of()).stream()
                    .anyMatch(s -> !s.getId().equals(p.getId()) && !s.getLiberarEm().isAfter(p.getFim().plusDays(1)));
            Aluno a = acompanhadosPorId.get(p.getAlunoId());
            if (a != null && !temSucessor && terminando.size() < LIMITE_LISTA) {
                terminando.add(new PlanoTerminando(new PlanoRef(p.getId(), p.getTitulo()),
                        new AlunoRef(a.getId(), a.getNome()), p.getFim()));
            }
        }
        boolean registros = br.com.treinos.api.equipe.AcessoAtual.pode("REGISTRO_LER");
        boolean checkin = br.com.treinos.api.equipe.AcessoAtual.pode("ATUALIZACAO_LER")
                && br.com.treinos.api.equipe.AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        boolean treinos = br.com.treinos.api.equipe.AcessoAtual.pode("TREINO_LER");
        // Uma leitura só para os quatro contadores e para "sem pasta com período"; são os mesmos números das listas que a tela abre.
        AtualizacaoService.LeituraDoPainel leitura = checkin || (treinos && !ativos.isEmpty())
                ? atualizacoes.leituraDoPainel(responsavelId) : null;
        Map<String,Long> contagem = checkin ? leitura.contagem() : Map.of();
        // Pastas a renovar: a contagem (sem teto) e a lista (até 20) saem da mesma consulta, então a regra é uma só.
        // Só de aluno com acesso: a contagem e a lista saem do mesmo filtro, então o cartão e a Folha batem.
        List<PastaPlano> aRenovar = treinos ? pastas.aRenovar(responsavelId, hoje.plusDays(DIAS_PARA_RENOVAR)).stream()
                .filter(p -> acompanhadosPorId.containsKey(p.getAlunoId())).toList() : List.of();
        List<PastaARenovar> listaARenovar = new ArrayList<>();
        for (PastaPlano p : aRenovar) {
            Aluno a = acompanhadosPorId.get(p.getAlunoId());
            if (a != null && listaARenovar.size() < LIMITE_LISTA) {
                listaARenovar.add(new PastaARenovar(new PastaRef(p.getId(), p.getTitulo()),
                        new AlunoRef(a.getId(), a.getNome()), p.getFim()));
            }
        }
        // Contagens novas: só números, sem teto; null (nunca 0) quando o treinador não pode ver.
        Long semPasta = treinos ? semPastaComPeriodo(acompanhados, leitura) : null;
        Long semAcesso = ativos.stream().filter(a -> a.getUsuarioId() == null).count();
        // Mesma janela dos recordes da semana (hoje e os 6 dias antes); sem retorno ou sem REGISTRO_LER, null.
        Long concluidas = registros && retorno.habilitado() ? concluidasNa7Dias(ativos, hoje) : null;
        return new PainelTreinador(ativos.size(), registros ? listaSemRegistro : List.of(), registros ? ultimasExecucoes(porId) : List.of(),
                treinos ? terminando : List.of(),
                contagem.get("PARA_REVISAR"), contagem.get("ATRASADAS"),
                contagem.get("AVISARAM_ATRASO"), contagem.get("PROXIMAS"),
                treinos ? Long.valueOf(aRenovar.size()) : null, listaARenovar, semPasta,
                registros ? Long.valueOf(paradosHaDias.size()) : null, semAcesso, concluidas,
                alunos.contarInativosNaoAnonimizadosDoEscopo(responsavelId));
    }

    /** A mesma regra da lista que o cartão abre ({@code GET /treinos-concluidos}): os dois números batem. */
    private long concluidasNa7Dias(List<Aluno> ativos, LocalDate hoje) {
        return treinosConcluidos.contar(ativos.stream().map(Aluno::getId).toList(), hoje);
    }

    /**
     * Alunos ativos do escopo sem pasta vigente com período: os que a lista de atualizações (mesma consulta) não alcança.
     * É o grupo "Sem pasta com período" da lista de alunos do app.
     */
    private long semPastaComPeriodo(List<Aluno> ativos, AtualizacaoService.LeituraDoPainel leitura) {
        if (ativos.isEmpty()) {
            return 0L;
        }
        java.util.Set<UUID> comPasta = leitura.alunosComPastaVigente();
        return ativos.stream().filter(a -> !comPasta.contains(a.getId())).count();
    }

    /**
     * Agrupa os registros mais recentes por aluno, dia e sessão, no banco: entre as 300 séries mais recentes dos alunos ativos do
     * escopo (o filtro vai na consulta, não depois do teto), os 10 grupos com a série mais nova. Duas consultas pequenas no lugar de
     * carregar as 300 séries.
     */
    private List<ExecucaoRecente> ultimasExecucoes(Map<UUID, Aluno> porId) {
        if (porId.isEmpty()) {
            return List.of();
        }
        UUID consultoriaId = TenantContext.get();
        Instant desde = execucoes.recebidoNaPosicao(consultoriaId, porId.keySet(), PageRequest.of(SERIES_LIDAS - 1, 1))
                .stream().findFirst().orElse(Instant.EPOCH);
        List<ExecucaoSerieRepository.SessaoRecente> grupos = execucoes.sessoesRecentes(consultoriaId, porId.keySet(), desde,
                PageRequest.of(0, ULTIMAS_EXECUCOES));
        Map<UUID, IndiceVersao> indice = indices.carregar(grupos.stream()
                .map(ExecucaoSerieRepository.SessaoRecente::planoVersaoId).distinct().toList());
        return grupos.stream().map(g -> {
            Aluno a = porId.get(g.alunoId());
            IndiceVersao i = indice.get(g.planoVersaoId());
            return new ExecucaoRecente(new AlunoRef(a.getId(), a.getNome()), g.data(),
                    i == null ? "Sessão" : i.nomeSessao(g.sessaoUid()), Math.toIntExact(g.series()));
        }).toList();
    }

    /**
     * Contadores do menu lateral do treinador ({@code GET /painel/contadores-menu}): só números, sem nome nem id. Cada um é
     * {@code null} (nunca zero) sem a permissão que a tela dele pede: {@code atualizacoesParaRevisar} com {@code PAINEL_VER} +
     * {@code ATUALIZACAO_LER} + {@code ALUNO_SENSIVEL_LER} (o mesmo número do painel, toda ENVIADA de aluno ativo do escopo) e
     * {@code inscricoesNovas} com {@code INSCRICAO_LER} (o total da fila na situação NOVA, sem "Meus").
     */
    public record ContadoresDoMenu(Long atualizacoesParaRevisar, Long inscricoesNovas, Long semRegistro) {
    }

    @Transactional(readOnly = true)
    public ContadoresDoMenu contadoresDoMenu() {
        return contadoresDoMenu(false, DIAS_SEM_REGISTRO_PADRAO);
    }

    /**
     * {@code semRegistro}: a mesma regra e o mesmo número do cartão "Sem registro" ({@link SemRegistroService}), no escopo e nos
     * dias que a tela manda; nulo sem {@code PAINEL_VER} + {@code REGISTRO_LER} + {@code ALUNO_LER}.
     */
    @Transactional(readOnly = true)
    public ContadoresDoMenu contadoresDoMenu(boolean meus, int dias) {
        Long parados = AcessoAtual.pode("PAINEL_VER") && AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_LER")
                ? semRegistro.contar(meus, dias) : null;
        boolean verAtualizacoes = AcessoAtual.pode("PAINEL_VER") && AcessoAtual.pode("ATUALIZACAO_LER")
                && AcessoAtual.pode("ALUNO_SENSIVEL_LER");
        // shortcut: conta a lista de ENVIADAS em memória (a mesma consulta do "Para revisar"); trocar por count no banco se a fila crescer.
        Long paraRevisar = verAtualizacoes
                ? Long.valueOf(atualizacaoRepository.enviadas(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(false, null)).size())
                : null;
        Long novas = AcessoAtual.pode("INSCRICAO_LER")
                ? fila.listar(new FilaDeInscricoesService.Filtro("NOVA", null, null, null, null, null, null, null, null), 0, 1).total()
                : null;
        return new ContadoresDoMenu(paraRevisar, novas, parados);
    }
}
