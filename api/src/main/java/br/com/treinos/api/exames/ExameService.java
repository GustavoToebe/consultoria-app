package br.com.treinos.api.exames;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Papel;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.exames.ExameDtos.ExameEntrada;
import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.ExamesResponse;
import br.com.treinos.api.exames.ExameDtos.MarcadorEntrada;
import br.com.treinos.api.exames.ExameDtos.MarcadorSugerido;
import br.com.treinos.api.exames.ExameDtos.PontoDoMarcador;
import br.com.treinos.api.exames.ExameDtos.SerieDoMarcador;
import br.com.treinos.api.exames.ExameDtos.SugestoesResponse;
import br.com.treinos.api.fotos.ArquivosDeExame;
import br.com.treinos.api.importacao.assistida.ChaveDoTermo;
import br.com.treinos.api.importacao.assistida.ImportacaoApelidoConsultoria;
import br.com.treinos.api.importacao.assistida.ImportacaoApelidoConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.notificacoes.NotificacaoService;
import br.com.treinos.api.termos.TermosService;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Exames de sangue do aluno (V169, {@code docs/planos/exames-de-sangue-21-12.md}). O aluno e a equipe enviam e veem; o app só
 * organiza o que o laudo traz e nunca interpreta. Quem escreve trava o aluno ({@code buscarParaAlterar}): 404 de outra
 * consultoria, 409 se anonimizado e serialização com a anonimização. O aluno só mexe no que enviou e só até o treinador conferir
 * (409 {@code EXAME_CONFERIDO}); o treinador, ao salvar ou conferir, fecha o exame. Valor, nome de marcador e laboratório nunca vão a
 * log, auditoria (resumo fixo) nem mensagem de erro. O original no bucket é do {@link ArquivoDeExameService}. O exame enviado pelo
 * aluno gera um aviso no sino do responsável ({@link #avisarResponsavel}).
 */
@Service
public class ExameService {

    private static final String CODIGO = "EXAME_INVALIDO";
    private static final Limit SUGESTOES_LIDAS = Limit.of(400);
    private static final LocalDate DATA_MINIMA = LocalDate.of(1990, 1, 1);
    /** As mesmas permissões de quem abre a aba Exames ({@code ExameTreinadorController}). */
    private static final Set<String> PERMISSOES_DO_AVISO = Set.of("EXAME_LER", "ALUNO_SENSIVEL_LER");

    private final ExameRepository exames;
    private final ExameMarcadorRepository marcadores;
    private final ExameArquivoRepository arquivosDoLaudo;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;
    private final ArquivosDeExame arquivos;
    private final LeitorDeExameIa leitor;
    private final NotificacaoService notificacoes;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final ImportacaoApelidoConsultoriaRepository apelidos;
    private final TermosService termos;
    private final PoliticaDeAcesso politica;

    public ExameService(ExameRepository exames, ExameMarcadorRepository marcadores, ExameArquivoRepository arquivosDoLaudo,
                        AlunoRepository alunos, Auditoria auditoria, ArquivosDeExame arquivos, LeitorDeExameIa leitor,
                        NotificacaoService notificacoes, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                        ImportacaoApelidoConsultoriaRepository apelidos, TermosService termos, PoliticaDeAcesso politica) {
        this.politica = politica;
        this.apelidos = apelidos;
        this.termos = termos;
        this.exames = exames;
        this.marcadores = marcadores;
        this.arquivosDoLaudo = arquivosDoLaudo;
        this.alunos = alunos;
        this.auditoria = auditoria;
        this.arquivos = arquivos;
        this.leitor = leitor;
        this.notificacoes = notificacoes;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
    }

    // ---- leitura ----

    @Transactional(readOnly = true)
    public ExamesResponse listar(UUID alunoId) {
        exigirAluno(alunoId);
        return new ExamesResponse(arquivos.disponivel(), leituraPorIa(), respostasDoAluno(alunoId));
    }

    /** Exportação do aluno (LGPD): os mesmos exames e valores; o original do laudo não vai no JSON, só o aviso de que existe. */
    @Transactional(readOnly = true)
    public List<ExameResponse> exportar(UUID alunoId) {
        exigirAluno(alunoId);
        return respostasDoAluno(alunoId);
    }

    /** O mesmo marcador em todos os exames, para o gráfico de evolução; o ponto sem número fica na lista e fora da linha. */
    @Transactional(readOnly = true)
    public List<SerieDoMarcador> historico(UUID alunoId) {
        exigirAluno(alunoId);
        Map<UUID, Exame> doAluno = exames.findByAlunoIdOrderByDataColetaDescCriadoEmDesc(alunoId).stream()
                .collect(Collectors.toMap(Exame::getId, e -> e));
        MarcadoresConhecidos conhecidos = conhecidos();
        Map<String, List<ExameMarcador>> porChave = new LinkedHashMap<>();
        for (ExameMarcador m : marcadores.findByAlunoIdOrderByOrdemAsc(alunoId)) {
            if (doAluno.containsKey(m.getExameId())) {
                porChave.computeIfAbsent(conhecidos.canonica(m.getNome()), k -> new ArrayList<>()).add(m);
            }
        }
        Comparator<ExameMarcador> maisAntigoPrimeiro = Comparator
                .comparing((ExameMarcador m) -> doAluno.get(m.getExameId()).getDataColeta())
                .thenComparing(m -> doAluno.get(m.getExameId()).getCriadoEm());
        List<SerieDoMarcador> series = new ArrayList<>();
        separadasPorUnidade(porChave).forEach((chave, lista) -> {
            lista.sort(maisAntigoPrimeiro);
            ExameMarcador maisNovo = lista.get(lista.size() - 1);
            series.add(new SerieDoMarcador(chave, maisNovo.getNome(), lista.stream().map(m -> new PontoDoMarcador(m.getExameId(),
                    doAluno.get(m.getExameId()).getDataColeta(), m.getValor(), m.getValorNumerico(), m.getUnidade(),
                    m.getFaixaDoLaudo(), m.isForaDaFaixaNoLaudo())).toList()));
        });
        series.sort(Comparator.comparing(SerieDoMarcador::nome, String.CASE_INSENSITIVE_ORDER));
        return series;
    }

    /** Unidades diferentes nunca entram na mesma série (nada é convertido); o ponto sem unidade só acompanha quando há uma só. */
    private static Map<String, List<ExameMarcador>> separadasPorUnidade(Map<String, List<ExameMarcador>> porNome) {
        Map<String, List<ExameMarcador>> series = new LinkedHashMap<>();
        porNome.forEach((nome, lista) -> {
            long unidades = lista.stream().map(m -> chaveDaUnidade(m.getUnidade())).filter(u -> !u.isEmpty()).distinct().count();
            lista.forEach(m -> series.computeIfAbsent(unidades > 1 ? nome + "|" + chaveDaUnidade(m.getUnidade()) : nome,
                    k -> new ArrayList<>()).add(m));
        });
        return series;
    }

    private static String chaveDaUnidade(String unidade) {
        return unidade == null ? "" : unidade.replaceAll("\\s", "").replace('µ', 'u').replace('μ', 'u').toLowerCase(Locale.ROOT);
    }

    private MarcadoresConhecidos conhecidos() {
        return new MarcadoresConhecidos(apelidos.findByConsultoriaIdAndTipo(TenantContext.get(), ChaveDoTermo.MARCADOR).stream()
                .collect(Collectors.toMap(ImportacaoApelidoConsultoria::getTermoNormalizado, ImportacaoApelidoConsultoria::getValorMapeado)));
    }

    /**
     * O que a leitura do laudo leva para a fila: o nome (para tirá-lo do texto), os sinônimos e se o laudo pode ir ao provedor
     * de IA ({@link #aceitouOAviso}).
     */
    record ContextoDaLeitura(String nomeDoAluno, MarcadoresConhecidos conhecidos, boolean aceitouOAviso) {
        @Override
        public String toString() {
            return "ContextoDaLeitura[***]";
        }
    }

    /** {@code comIa}: a IA está ligada; com o aceite do aluno o laudo pode ir ao provedor e o pedido fica na auditoria. */
    @Transactional
    ContextoDaLeitura prepararLeitura(UUID alunoId, UUID exameId, boolean comIa) {
        Aluno aluno = alunoParaAlterar(alunoId);
        boolean aceitou = aceitouOAviso(aluno);
        if (comIa && aceitou) {
            auditoria.registrarEvento("EXAME_LIDO_POR_IA", "EXAME", exameId != null ? exameId : alunoId,
                    "Pediu a leitura de um laudo por inteligência artificial.");
        }
        return new ContextoDaLeitura(aluno.getNome(), conhecidos(), aceitou);
    }

    /**
     * De novo na hora de ler, na thread da fila (sem a sessão de quem pediu): a carteira e o aceite podem ter mudado desde o
     * pedido. As permissões o motor das leituras já conferiu; com "só os próprios alunos", o de outro responsável é 404.
     */
    @Transactional(readOnly = true)
    ContextoDaLeitura reconferirLeitura(UUID alunoId, UUID usuarioId, boolean doAluno) {
        Aluno aluno = exigirAluno(alunoId);
        AlunoService.exigirNaoAnonimizado(aluno);
        if (!doAluno && !usuarioId.equals(aluno.getResponsavelId()) && usuarios.findById(usuarioId).stream()
                .flatMap(u -> permissoes.autoridades(u).stream())
                .anyMatch(a -> PermissoesDoUsuario.ESCOPO_SO_ALUNOS_PROPRIOS.equals(a.getAuthority()))) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        return new ContextoDaLeitura(aluno.getNome(), conhecidos(), aceitouOAviso(aluno));
    }

    /** Dado de saúde só vai ao provedor de IA com o acesso ativo (e o prazo em dia) e a versão atual do aviso de privacidade aceita pelo aluno. */
    private boolean aceitouOAviso(Aluno a) {
        return a.isAtivo() && !a.isAnonimizado() && a.getAcessoDesativadoEm() == null && a.getUsuarioId() != null
                && !termos.pendente(a.getUsuarioId()) && !politica.encerrado(a.getConsultoriaId(), a.getId());
    }

    /**
     * Laboratórios e marcadores já usados na consultoria, sem repetir o nome escrito de outro jeito; a unidade é a mais usada. Só de
     * exame CONFERIDO (o que um aluno escreve não chega aos outros sem a equipe ver) e, com a trava "só os próprios alunos", só dos
     * alunos de quem pede.
     */
    @Transactional(readOnly = true)
    public SugestoesResponse sugestoes(UUID alunoId) {
        exigirAluno(alunoId);
        UUID responsavelId = AlunosDoEscopo.responsavelTravado();
        Map<String, String> laboratorios = new LinkedHashMap<>();
        exames.laboratoriosUsados(responsavelId, SUGESTOES_LIDAS).forEach(l -> laboratorios.putIfAbsent(RegrasDoExame.chaveDoNome(l), l));
        Map<String, MarcadorSugerido> usados = new LinkedHashMap<>();
        for (Object[] par : marcadores.nomesUsados(responsavelId, SUGESTOES_LIDAS)) {
            String nome = (String) par[0];
            String unidade = (String) par[1];
            usados.merge(RegrasDoExame.chaveDoNome(nome), new MarcadorSugerido(nome, unidade),
                    (antes, novo) -> antes.unidade() == null ? new MarcadorSugerido(antes.nome(), novo.unidade()) : antes);
        }
        return new SugestoesResponse(List.copyOf(laboratorios.values()), List.copyOf(usados.values()));
    }

    // ---- escrita ----

    @Transactional
    public ExameResponse criar(UUID alunoId, boolean doAluno, ExameEntrada entrada) {
        Aluno aluno = alunoParaAlterar(alunoId);
        LocalDate data = dataValida(entrada.dataColeta());
        List<MarcadorEntrada> linhas = linhasValidas(entrada.marcadores());
        if (exames.countByAlunoId(alunoId) >= RegrasDoExame.EXAMES_POR_ALUNO) {
            throw ExameException.limiteDeExames();
        }
        Exame exame = exames.saveAndFlush(new Exame(alunoId, data, RegrasDoExame.texto(entrada.laboratorio()),
                doAluno ? Exame.ORIGEM_ALUNO : Exame.ORIGEM_TREINADOR, Instant.now()));
        gravarMarcadores(exame, aluno.getId(), linhas);
        auditoria.registrarEvento("EXAME_ENVIADO", "EXAME", exame.getId(),
                doAluno ? "Enviou um exame de sangue." : "Cadastrou um exame de sangue do aluno.");
        // Exame vazio não avisa: quando o arquivo chegar, o registrarArquivo avisa.
        if (doAluno && !linhas.isEmpty()) {
            avisarResponsavel(aluno, exame);
        }
        return resposta(exame);
    }

    /** Corrige data, laboratório e a lista inteira. Do treinador, fecha o exame como conferido. */
    @Transactional
    public ExameResponse alterar(UUID alunoId, UUID exameId, boolean doAluno, ExameEntrada entrada) {
        Aluno aluno = alunoParaAlterar(alunoId);
        Exame exame = exameEditavel(alunoId, exameId, doAluno);
        LocalDate data = dataValida(entrada.dataColeta());
        List<MarcadorEntrada> linhas = linhasValidas(entrada.marcadores());
        Instant agora = Instant.now();
        exame.alterarDados(data, RegrasDoExame.texto(entrada.laboratorio()), agora);
        marcadores.apagarDoExame(exame.getId());
        gravarMarcadores(exame, aluno.getId(), linhas);
        if (!doAluno) {
            exame.conferir(agora);
        }
        exames.saveAndFlush(exame);
        auditoria.registrarEvento(doAluno ? "EXAME_ALTERADO" : "EXAME_CONFERIDO", "EXAME", exame.getId(),
                doAluno ? "Alterou os valores de um exame de sangue." : "Conferiu e salvou os valores de um exame de sangue.");
        if (doAluno && !linhas.isEmpty()) {
            avisarResponsavel(aluno, exame);
        }
        return resposta(exame);
    }

    /** O treinador confirma os valores como estão. Repetir não muda nada. */
    @Transactional
    public ExameResponse conferir(UUID alunoId, UUID exameId) {
        alunoParaAlterar(alunoId);
        Exame exame = exameDoAluno(alunoId, exameId);
        if (!exame.estaConferido()) {
            exame.conferir(Instant.now());
            exames.saveAndFlush(exame);
            auditoria.registrarEvento("EXAME_CONFERIDO", "EXAME", exame.getId(), "Conferiu os valores de um exame de sangue.");
        }
        return resposta(exame);
    }

    /** Apaga o exame, os valores e (pela fila) os arquivos. O aluno só apaga o que ainda não foi conferido. */
    @Transactional
    public void remover(UUID alunoId, UUID exameId, boolean doAluno) {
        Aluno aluno = alunoParaAlterar(alunoId);
        Exame exame = exameEditavel(alunoId, exameId, doAluno);
        UUID id = exame.getId();
        List<UUID> doLaudo = arquivosDoLaudo.findByExameIdOrderByCriadoEmAscIdAsc(id).stream().map(ExameArquivo::getId).toList();
        marcadores.apagarDoExame(id);
        arquivosDoLaudo.apagarDoExame(id);
        exames.delete(exame);
        exames.flush();
        arquivos.enfileirarRemocao(aluno.getConsultoriaId(), doLaudo);
        auditoria.registrarEvento("EXAME_REMOVIDO", "EXAME", id, "Removeu um exame de sangue.");
    }

    /** Anonimização e "Excluir minha conta": some tudo do aluno e os arquivos vão para a fila de remoção. Consultoria explícita. */
    @Transactional
    public void apagarDoAluno(UUID consultoriaId, UUID alunoId) {
        List<UUID> doLaudo = arquivosDoLaudo.idsDoAluno(consultoriaId, alunoId);
        marcadores.apagarDoAluno(consultoriaId, alunoId);
        arquivosDoLaudo.apagarDoAluno(consultoriaId, alunoId);
        exames.apagarDoAluno(consultoriaId, alunoId);
        arquivos.enfileirarRemocao(consultoriaId, doLaudo);
    }

    // ---- ajuda do serviço do arquivo ----

    /** O exame pronto para receber o arquivo, com a remoção já marcada para o caso de ele nunca ser registrado; devolve a consultoria (sempre do banco). */
    @Transactional
    public UUID reservarArquivo(UUID alunoId, UUID exameId, boolean doAluno, UUID arquivoId) {
        Aluno aluno = alunoParaAlterar(alunoId);
        exigirVagaDeArquivo(exameEditavel(alunoId, exameId, doAluno));
        arquivos.reservar(aluno.getConsultoriaId(), arquivoId);
        return aluno.getConsultoriaId();
    }

    @Transactional
    public ExameResponse registrarArquivo(UUID alunoId, UUID exameId, boolean doAluno, UUID arquivoId, String tipo, int tamanho) {
        Aluno aluno = alunoParaAlterar(alunoId);
        // Confere de novo: entre a reserva e aqui o arquivo foi ao bucket e o exame pode ter sido conferido, apagado ou enchido.
        Exame exame = exameEditavel(alunoId, exameId, doAluno);
        exigirVagaDeArquivo(exame);
        arquivosDoLaudo.saveAndFlush(new ExameArquivo(arquivoId, exameId, alunoId, tipo, tamanho, Instant.now()));
        arquivos.confirmar(aluno.getConsultoriaId(), arquivoId);
        auditoria.registrarEvento("EXAME_ARQUIVO_ENVIADO", "EXAME", exame.getId(), "Anexou o laudo de um exame de sangue.");
        if (doAluno) {
            avisarResponsavel(aluno, exame);
        }
        return resposta(exame);
    }

    /** Tira um arquivo do laudo; o objeto sai do bucket pela fila. */
    @Transactional
    public ExameResponse removerArquivo(UUID alunoId, UUID exameId, UUID arquivoId, boolean doAluno) {
        Aluno aluno = alunoParaAlterar(alunoId);
        Exame exame = exameEditavel(alunoId, exameId, doAluno);
        arquivosDoLaudo.delete(arquivoDoExame(exameId, arquivoId));
        arquivosDoLaudo.flush();
        arquivos.enfileirarRemocao(aluno.getConsultoriaId(), List.of(arquivoId));
        auditoria.registrarEvento("EXAME_ARQUIVO_REMOVIDO", "EXAME", exame.getId(), "Removeu um arquivo do laudo de um exame de sangue.");
        return resposta(exame);
    }

    /** Onde está um arquivo do laudo (para baixar): consultoria do banco, id e tipo; 404 se não for deste exame e deste aluno. */
    @Transactional(readOnly = true)
    public Localizado localizarArquivo(UUID alunoId, UUID exameId, UUID arquivoId) {
        Aluno aluno = exigirAluno(alunoId);
        exameDoAluno(alunoId, exameId);
        return new Localizado(aluno.getConsultoriaId(), arquivoId, arquivoDoExame(exameId, arquivoId).getTipo());
    }

    /** Todos os arquivos do laudo, para ler pela IA: o aluno só pode se o exame ainda não foi conferido. A soma é conferida antes de baixar. */
    @Transactional(readOnly = true)
    public List<Localizado> localizarParaLeitura(UUID alunoId, UUID exameId, boolean doAluno) {
        Aluno aluno = exigirAluno(alunoId);
        exameEditavel(alunoId, exameId, doAluno);
        List<ExameArquivo> doLaudo = arquivosDoLaudo.findByExameIdOrderByCriadoEmAscIdAsc(exameId);
        if (doLaudo.isEmpty()) {
            throw ExameException.semArquivo();
        }
        if (doLaudo.stream().mapToLong(ExameArquivo::getTamanho).sum() > RegrasDoExame.LEITURA_BYTES_MAXIMO) {
            throw ExameException.leituraGrande();
        }
        return doLaudo.stream().map(a -> new Localizado(aluno.getConsultoriaId(), a.getId(), a.getTipo())).toList();
    }

    /** Um arquivo do laudo no bucket: a consultoria (sempre do banco), o id e o tipo. */
    public record Localizado(UUID consultoriaId, UUID arquivoId, String tipo) {
    }

    public boolean leituraPorIa() {
        return arquivos.disponivel() && leitor.disponivel();
    }

    // ---- interno ----

    /**
     * Aviso no sino (só ele, sem push), uma vez por exame (a chave é o id dele) e só quando há valor ou arquivo, na mesma transação: vai ao responsável do aluno que abre a aba (ativo, com
     * {@link #PERMISSOES_DO_AVISO}), como o aviso de ponto de atenção; assim a trava "só os próprios alunos" vale sempre. Sem
     * responsável que a abra, vai aos administradores, que veem todos os alunos. Texto fixo: sem nome, valor nem nada do laudo.
     */
    private void avisarResponsavel(Aluno aluno, Exame exame) {
        List<Usuario> destinos = Optional.ofNullable(aluno.getResponsavelId())
                .flatMap(usuarios::findById)
                .filter(u -> abreOsExames(aluno, u))
                .map(List::of)
                .orElseGet(() -> usuarios.findByConsultoriaIdAndPapelOrderByNomeAsc(aluno.getConsultoriaId(), Papel.TREINADOR).stream()
                        .filter(u -> abreOsExames(aluno, u) && permissoes.administrador(u)).toList());
        destinos.forEach(u -> notificacoes.registrarParaMembro(aluno.getConsultoriaId(), u.getId(), "EXAME_ENVIADO", "Exame enviado",
                "Um aluno enviou um exame. Abra o app para ver.", "/treinador/alunos/" + aluno.getId() + "?aba=exames",
                exame.getId().toString()));
    }

    private boolean abreOsExames(Aluno aluno, Usuario u) {
        return aluno.getConsultoriaId().equals(u.getConsultoriaId()) && u.isAtivo() && !u.isTecnico()
                && permissoes.codigos(u).containsAll(PERMISSOES_DO_AVISO);
    }

    private ExameResponse resposta(Exame exame) {
        return ExameResponse.de(exame, arquivosDoLaudo.findByExameIdOrderByCriadoEmAscIdAsc(exame.getId()),
                marcadores.findByExameIdOrderByOrdemAsc(exame.getId()));
    }

    private List<ExameResponse> respostasDoAluno(UUID alunoId) {
        Map<UUID, List<ExameMarcador>> porExame = marcadores.findByAlunoIdOrderByOrdemAsc(alunoId).stream()
                .collect(Collectors.groupingBy(ExameMarcador::getExameId));
        Map<UUID, List<ExameArquivo>> arquivosPorExame = arquivosDoLaudo.findByAlunoIdOrderByCriadoEmAscIdAsc(alunoId).stream()
                .collect(Collectors.groupingBy(ExameArquivo::getExameId));
        return exames.findByAlunoIdOrderByDataColetaDescCriadoEmDesc(alunoId).stream()
                .map(e -> ExameResponse.de(e, arquivosPorExame.getOrDefault(e.getId(), List.of()),
                        porExame.getOrDefault(e.getId(), List.of()))).toList();
    }

    private void gravarMarcadores(Exame exame, UUID alunoId, List<MarcadorEntrada> linhas) {
        int ordem = 0;
        for (MarcadorEntrada m : linhas) {
            String valor = m.valor().strip();
            marcadores.save(new ExameMarcador(exame.getId(), alunoId, ordem++, m.nome().strip(),
                    RegrasDoExame.chaveDoNome(m.nome()), valor, RegrasDoExame.numero(valor), RegrasDoExame.texto(m.unidade()),
                    RegrasDoExame.texto(m.faixaDoLaudo()), Boolean.TRUE.equals(m.foraDaFaixaNoLaudo())));
        }
        marcadores.flush();
    }

    private static List<MarcadorEntrada> linhasValidas(List<MarcadorEntrada> linhas) {
        List<MarcadorEntrada> lista = linhas == null ? List.of() : linhas;
        List<ApiError.FieldError> problemas = new ArrayList<>();
        for (int i = 0; i < lista.size(); i++) {
            MarcadorEntrada m = lista.get(i);
            if (m.nome() == null || m.nome().isBlank() || RegrasDoExame.chaveDoNome(m.nome()).isEmpty()) {
                problemas.add(new ApiError.FieldError("marcadores[" + i + "].nome", "Informe o nome do marcador."));
            }
            if (m.valor() == null || m.valor().isBlank()) {
                problemas.add(new ApiError.FieldError("marcadores[" + i + "].valor", "Informe o valor do laudo."));
            }
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira os valores do exame.", CODIGO, problemas);
        }
        return lista;
    }

    private static LocalDate dataValida(LocalDate data) {
        if (data == null || data.isBefore(DATA_MINIMA) || data.isAfter(LocalDate.now(Fuso.BRASILIA))) {
            throw new ValidacaoException("Confira os dados do exame.", CODIGO,
                    List.of(new ApiError.FieldError("dataColeta", "Informe a data da coleta, que não pode ser futura.")));
        }
        return data;
    }

    private Aluno exigirAluno(UUID alunoId) {
        return alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
    }

    private Aluno alunoParaAlterar(UUID alunoId) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AlunoService.exigirNaoAnonimizado(aluno);
        return aluno;
    }

    private Exame exameDoAluno(UUID alunoId, UUID exameId) {
        return exames.findByIdAndAlunoId(exameId, alunoId).orElseThrow(() -> new NaoEncontradoException("Exame não encontrado."));
    }

    private ExameArquivo arquivoDoExame(UUID exameId, UUID arquivoId) {
        return arquivosDoLaudo.findByIdAndExameId(arquivoId, exameId)
                .orElseThrow(() -> new NaoEncontradoException("Arquivo do exame não encontrado."));
    }

    private void exigirVagaDeArquivo(Exame exame) {
        if (arquivosDoLaudo.countByExameId(exame.getId()) >= RegrasDoExame.ARQUIVOS_POR_EXAME) {
            throw ExameException.limiteDeArquivos();
        }
    }

    /** O aluno só mexe no que ainda não foi conferido; a equipe sempre. */
    private Exame exameEditavel(UUID alunoId, UUID exameId, boolean doAluno) {
        Exame exame = exameDoAluno(alunoId, exameId);
        if (doAluno && exame.estaConferido()) {
            throw ExameException.jaConferido();
        }
        return exame;
    }
}
