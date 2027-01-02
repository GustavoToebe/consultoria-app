package br.com.treinos.api.execucao;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.atualizacoes.AtualizacaoService;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.cuidados.AlertasDaDietaService;
import br.com.treinos.api.cuidados.AlertasDoTreinoService;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.mobilidade.PlanoMobilidadeService;
import br.com.treinos.api.receitas.ConteudoMobilidade;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.AlunoNome;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.ConfiguracaoAluno;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.DietaAtual;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PainelAluno;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.MobilidadeAtual;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PastaDoAluno;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.PlanosDaPasta;
import br.com.treinos.api.execucao.dto.ExecucaoDtos.TreinoAtual;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.pastas.PlanoAnterior;
import br.com.treinos.api.planos.PlanoBase;
import br.com.treinos.api.planos.PlanoServiceBase.VersaoAtiva;
import br.com.treinos.api.planos.VersaoBase;
import br.com.treinos.api.planos.dto.PlanoDtos.VersaoDetalhe;
import br.com.treinos.api.anteriores.SeriesAnterioresService;
import br.com.treinos.api.recordes.RecordesService;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreinoService;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.plataforma.comum.web.ForbiddenException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Rotas {@code /aluno/**}: sempre o aluno da sessão, nunca um id vindo do cliente. O painel é o pacote que o app
 * guarda para funcionar sem internet: marca, versão publicada do treino, últimas cargas e configuração.
 */
@Service
public class AlunoAppService {

    /**
     * O treino vai ao aluno com a cor do tipo de série (ligada em 01/01/2027, com o app já tolerando a chave {@code cor}).
     * Anda junto de {@code COR_DO_TIPO_LIGADA} em {@code app/src/dominio/coresDeSerie.ts} (o seletor do treinador).
     */
    private static final boolean COR_DO_TIPO_NO_ALUNO = true;

    private final AlunoRepository alunos;
    private final PlanoTreinoService treinos;
    private final PlanoDietaService dietas;
    private final PlanoMobilidadeService mobilidades;
    private final HistoricoService historico;
    private final MarcaService marcas;
    private final PastaRepository pastas;
    private final AtualizacaoService atualizacoes;
    private final RecordesService recordes;
    private final SeriesAnterioresService anteriores;
    private final RetornoProperties retorno;
    private final PlanoAnterior planoAnterior;
    private final ExercicioRepository biblioteca;
    private final AlertasDaDietaService alertas;
    private final AlertasDoTreinoService alertasDoTreino;

    public AlunoAppService(AlunoRepository alunos, PlanoTreinoService treinos, PlanoDietaService dietas,
                           PlanoMobilidadeService mobilidades, HistoricoService historico, MarcaService marcas, PastaRepository pastas,
                           AtualizacaoService atualizacoes, RecordesService recordes, SeriesAnterioresService anteriores,
                           RetornoProperties retorno, PlanoAnterior planoAnterior, ExercicioRepository biblioteca,
                           AlertasDaDietaService alertas, AlertasDoTreinoService alertasDoTreino) {
        this.alertasDoTreino = alertasDoTreino;
        this.alertas = alertas;
        this.biblioteca = biblioteca;
        this.planoAnterior = planoAnterior;
        this.recordes = recordes;
        this.anteriores = anteriores;
        this.retorno = retorno;
        this.alunos = alunos;
        this.treinos = treinos;
        this.dietas = dietas;
        this.mobilidades = mobilidades;
        this.historico = historico;
        this.marcas = marcas;
        this.pastas = pastas;
        this.atualizacoes = atualizacoes;
    }

    /**
     * O pacote do aluno. {@code comPerfil}: o app diz que conhece o perfil de resistência; sem isso o treino vai sem ele, porque o
     * app publicado antes recusa o pacote inteiro com uma chave nova no exercício ou na série.
     */
    @Transactional(readOnly = true)
    public PainelAluno painel(UsuarioAutenticado eu, boolean comPerfil) {
        UUID alunoId = alunoDaSessao(eu);
        Aluno aluno = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        TreinoAtual treino = treinos.versaoAtiva(alunoId).map(a -> treinoDe(a, comPerfil)).orElse(null);
        // Última carga, recordes e anteriores leem o índice das versões executadas: o mesmo mapa vai a todos, cada versão é lida uma vez.
        Map<UUID, IndiceVersao> indicesLidos = new HashMap<>();
        HistoricoService.UltimasCargas cargas = treino == null ? new HistoricoService.UltimasCargas(Map.of(), Map.of())
                : historico.ultimas(alunoId, procurados(treino.conteudo()), indicesLidos);
        ConfiguracaoConsultoria config = treino != null && treino.conteudo().metodologia() != null
                ? treino.conteudo().metodologia().configuracao() : ConfiguracaoConsultoria.padrao();
        // Recordes pessoais (Engajamento 0.2): só com a chave ligada e um treino publicado; desligada, o pacote não os traz.
        boolean comRetorno = retorno.habilitado() && treino != null;
        RecordesService.RecordesDoPacote melhores = comRetorno
                ? recordes.doPacote(alunoId, exerciciosDaBiblioteca(treino.conteudo()), indicesLidos) : null;
        // Coluna "Anterior" (0.3): a última vez de cada exercício do plano, também só com a chave ligada.
        SeriesAnterioresService.AnterioresDoPacote ultimaVez = comRetorno
                ? anteriores.doPacote(alunoId, exerciciosDaBiblioteca(treino.conteudo()), indicesLidos) : null;
        Map<UUID, Exercicio.TipoDeCardio> tiposDeCardio = treino == null ? Map.of()
                : biblioteca.findByIdIn(exerciciosDaBiblioteca(treino.conteudo())).stream()
                        .filter(e -> e.getTipoDeCardio() != null)
                        .collect(Collectors.toMap(Exercicio::getId, Exercicio::getTipoDeCardio));
        return new PainelAluno(marcas.marca(eu.consultoriaId()), new AlunoNome(aluno.getNome()), treino, cargas.porId(),
                cargas.porUid(),
                new ConfiguracaoAluno(config.arredondamentoKg(), config.tipoTrabalho(), config.instrucoesTreino(),
                        config.regraDeProgressaoEfetiva()), Instant.now(),
                semNome(atualizacoes.atualDoAluno(alunoId)), melhores, ultimaVez, tiposDeCardio,
                treino == null ? List.of() : alertasDoTreino.bloqueadosNaTroca(alunoId));
    }

    /**
     * Dieta vigente do aluno, com a conclusão da pasta dela e se ela é a atual (a mesma leitura da mobilidade): com
     * {@code pastaAtual} falso a dieta é de um plano anterior e o app avisa que a nova ainda não foi publicada.
     */
    @Transactional(readOnly = true)
    public DietaAtual dieta(UsuarioAutenticado eu) {
        UUID alunoId = alunoDaSessao(eu);
        return dietas.versaoAtiva(alunoId).map(ativa -> {
            UUID pastaId = ativa.plano().getPastaId();
            return new DietaAtual(versaoDe(ativa), concluidaEm(pastaId), ehPastaAtual(alunoId, pastaId),
                    alertas.doAluno(alunoId, ativa.conteudo()));
        }).orElse(new DietaAtual(null, null, true, null));
    }

    /**
     * Versão publicada da mobilidade vigente do aluno; sem plano publicado, 404 (o app não mostra a aba). Leva a conclusão da
     * pasta dela e se ela é a atual, para o app não oferecer a marcação do plano anterior ({@link PlanoAnterior}).
     */
    @Transactional(readOnly = true)
    public MobilidadeAtual mobilidade(UsuarioAutenticado eu) {
        UUID alunoId = alunoDaSessao(eu);
        var ativa = mobilidades.versaoAtiva(alunoId)
                .orElseThrow(() -> new NaoEncontradoException("Mobilidade não encontrada."));
        UUID pastaId = ativa.plano().getPastaId();
        return new MobilidadeAtual(versaoDe(ativa), concluidaEm(pastaId), ehPastaAtual(alunoId, pastaId));
    }

    /** Conclusão da pasta do plano vigente (nula = aberta ou sem pasta). */
    private Instant concluidaEm(UUID pastaId) {
        return pastaId == null ? null : pastas.findById(pastaId).map(PastaPlano::getConcluidaEm).orElse(null);
    }

    /** A pasta do plano é a atual do aluno ({@link PlanoAnterior#pastaAtual}); plano sem pasta conta como atual. */
    private boolean ehPastaAtual(UUID alunoId, UUID pastaId) {
        return pastaId == null || pastaId.equals(planoAnterior.pastaAtual(alunoId));
    }

    /**
     * Pastas do aluno com plano publicado, ativas primeiro (rascunho nunca conta). A {@code atual} é a do treino
     * vigente (ou da dieta, ou da mobilidade vigente, nessa ordem): é o que o pacote offline traz.
     */
    @Transactional(readOnly = true)
    public List<PastaDoAluno> pastas(UsuarioAutenticado eu) {
        UUID alunoId = alunoDaSessao(eu);
        Set<UUID> comTreino = pastasDe(treinos.publicadosEmPastas(alunoId));
        Set<UUID> comDieta = pastasDe(dietas.publicadosEmPastas(alunoId));
        Set<UUID> comMobilidade = pastasDe(mobilidades.publicadosEmPastas(alunoId));
        UUID atual = planoAnterior.pastaAtual(alunoId);
        return pastas.findByAlunoIdOrderByCriadoEmDesc(alunoId).stream()
                .filter(p -> !p.isArquivado() && (comTreino.contains(p.getId()) || comDieta.contains(p.getId())
                        || comMobilidade.contains(p.getId())))
                .map(p -> new PastaDoAluno(p.getId(), p.getTitulo(), p.getInicio(), p.getFim(), p.getConcluidaEm(),
                        p.getId().equals(atual), comTreino.contains(p.getId()), comDieta.contains(p.getId()),
                        comMobilidade.contains(p.getId())))
                .sorted(Comparator.comparing(p -> p.concluidaEm() != null))
                .toList();
    }

    /** Treino, dieta e mobilidade publicados de uma pasta do aluno. Pasta de outro aluno, arquivada ou sem publicado: 404. */
    @Transactional(readOnly = true)
    public PlanosDaPasta planosDaPasta(UsuarioAutenticado eu, UUID pastaId) {
        UUID alunoId = alunoDaSessao(eu);
        PastaPlano pasta = pastas.findById(pastaId)
                .filter(p -> !p.isArquivado() && alunoId.equals(p.getAlunoId()))
                .orElseThrow(() -> new NaoEncontradoException("Pasta não encontrada."));
        TreinoAtual treino = treinos.versaoLiberadaDaPasta(alunoId, pasta.getId()).map(a -> treinoDe(a, true)).orElse(null);
        VersaoDetalhe<br.com.treinos.api.dieta.ConteudoDieta> dieta =
                dietas.versaoLiberadaDaPasta(alunoId, pasta.getId()).map(AlunoAppService::versaoDe).orElse(null);
        VersaoDetalhe<ConteudoMobilidade> mobilidade =
                mobilidades.versaoLiberadaDaPasta(alunoId, pasta.getId()).map(AlunoAppService::versaoDe).orElse(null);
        if (treino == null && dieta == null && mobilidade == null) {
            throw new NaoEncontradoException("Pasta não encontrada.");
        }
        return new PlanosDaPasta(pasta.getId(), treino, dieta, mobilidade,
                dieta == null ? null : alertas.doAluno(alunoId, dieta.conteudo()));
    }

    private static TreinoAtual treinoDe(VersaoAtiva<? extends PlanoBase, ? extends VersaoBase, ConteudoTreino> a, boolean comPerfil) {
        return new TreinoAtual(a.plano().getId(), a.versao().getId(), a.versao().getNumero(), a.versao().getTitulo(),
                a.versao().getInicio(), a.versao().getFim(), a.versao().getPublicadoEm(), paraOAluno(a.conteudo(), comPerfil));
    }

    static ConteudoTreino paraOAluno(ConteudoTreino inteiro, boolean comPerfil) {
        ConteudoTreino c = comPerfil ? inteiro : inteiro.semPerfilDeResistencia();
        ConteudoTreino.Metodologia m = c.metodologia();
        if (COR_DO_TIPO_NO_ALUNO || m == null || m.configuracao() == null) return c;
        return new ConteudoTreino(c.objetivo(), c.orientacoes(), c.sessoes(),
                new ConteudoTreino.Metodologia(m.id(), m.nome(), m.configuracao().semCoresDosTipos()), c.semanas());
    }

    /** Dieta e mobilidade: a mesma forma, só muda o conteúdo. */
    private static <C> VersaoDetalhe<C> versaoDe(VersaoAtiva<? extends PlanoBase, ? extends VersaoBase, C> a) {
        return new VersaoDetalhe<>(a.versao().getId(), a.plano().getId(), a.versao().getNumero(),
                a.versao().getTitulo(), a.versao().getInicio(), a.versao().getFim(), a.versao().getPublicadoEm(),
                a.conteudo());
    }

    private static Set<UUID> pastasDe(List<? extends PlanoBase> planos) {
        return planos.stream().map(PlanoBase::getPastaId).collect(Collectors.toSet());
    }

    public static UUID alunoDaSessao(UsuarioAutenticado eu) {
        if (eu.alunoId() == null) {
            throw new ForbiddenException("Acesso negado.");
        }
        return eu.alunoId();
    }

    /** Os exercícios do plano e as alternativas (sem uid: o do exercício planejado não as identifica). */
    private static List<HistoricoService.Procurado> procurados(ConteudoTreino conteudo) {
        return conteudo.todasAsSessoes().stream()
                .flatMap(s -> s.exerciciosOuVazio().stream())
                .flatMap(e -> java.util.stream.Stream.concat(
                        java.util.stream.Stream.of(new HistoricoService.Procurado(e.uid(), e.exercicioId(), e.nome())),
                        e.alternativas().stream().filter(a -> a.exercicioId() != null)
                                .map(a -> new HistoricoService.Procurado(null, a.exercicioId(), a.nome()))))
                .toList();
    }

    public static Set<UUID> exerciciosDaBiblioteca(ConteudoTreino conteudo) {
        return conteudo.todasAsSessoes().stream()
                .flatMap(s -> s.exerciciosOuVazio().stream())
                .flatMap(e -> java.util.stream.Stream.concat(java.util.stream.Stream.of(e.exercicioId()),
                        e.alternativas().stream().map(ConteudoTreino.Alternativa::exercicioId)))
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
    }

    /** O painel é do aluno: o nome do questionário (de trabalho do treinador) não sai. */
    private static br.com.treinos.api.atualizacoes.AtualizacaoService.Detalhe semNome(
            br.com.treinos.api.atualizacoes.AtualizacaoService.Detalhe d) {
        return d == null ? null : d.paraAluno();
    }
}
