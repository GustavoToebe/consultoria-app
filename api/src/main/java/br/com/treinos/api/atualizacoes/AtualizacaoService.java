package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.atencao.AtencaoDaAtualizacao;
import br.com.treinos.api.atencao.AvaliadorDeAtencao;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.execucao.RegistroPeso;
import br.com.treinos.api.execucao.RegistroPesoRepository;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.pastas.PastaPlano;
import br.com.treinos.api.pastas.PastaRepository;
import br.com.treinos.api.pastas.PastaVigente;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.web.*;
import br.com.plataforma.comum.web.*;
import jakarta.validation.constraints.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Um check-in por pasta; travar a pasta serializa o primeiro envio e o aviso de atraso. */
@Service
public class AtualizacaoService {
    /** {@code pastaId} diz qual atualização o aluno está respondendo; só a da pasta vigente aceita escrita. */
    public record EnviarRequest(@NotNull UUID pastaId, @NotNull UUID questionarioVersaoId, @NotNull JsonNode respostas) { }
    public record AtrasoRequest(@NotNull UUID pastaId, @NotNull LocalDate novaData, @Size(max = 300) String motivo) { }
    public record FeedbackRequest(@NotBlank @Size(max = 4000) String texto, @NotNull Long versao) { }
    public record RevisarRequest(@NotNull Long versao) { }
    public record Feedback(String texto, Instant em, Instant editadoEm, boolean naoLido, String nomeAutor) { }
    public record Detalhe(UUID id, UUID pastaId, UUID alunoId, String nomeAluno, LocalDate dataAtualizacao,
            String fase, long diasParaData, long diasDeAtraso, LocalDate atrasoAte, String atrasoMotivo,
            int questionarioVersaoNumero, UUID questionarioVersaoId, String questionarioNome, JsonNode modelo, JsonNode respostas, Instant enviadaEm,
            Feedback feedback, Long versao, ResumoPeriodoService.Resumo resumo,
            /* Pontos de atenção congelados no envio (regras de atenção); nulo com a chave desligada ou antes do envio. */
            List<AvaliadorDeAtencao.Fato> atencao) {
        /**
         * O que vai para o aluno: o nome do questionário é de trabalho do treinador ("Iniciantes", "Pós-lesão") e não sai; os
         * pontos de atenção também não (regras e pontos são material do treinador, D5).
         */
        public Detalhe paraAluno() {
            return new Detalhe(id, pastaId, alunoId, nomeAluno, dataAtualizacao, fase, diasParaData, diasDeAtraso, atrasoAte,
                    atrasoMotivo, questionarioVersaoNumero, questionarioVersaoId, null, modelo, respostas, enviadaEm, feedback,
                    versao, resumo, null);
        }
    }
    private final AtualizacaoRepository atualizacoes;
    private final QuestionarioResolver questionarios;
    private final PastaRepository pastas;
    private final PastaVigente vigente;
    private final AlunoRepository alunos;
    private final RegistroPesoRepository pesos;
    private final ResumoPeriodoService resumos;
    private final ValidadorAtualizacao validador;
    private final JsonMapper json;
    private final br.com.treinos.api.auth.UsuarioRepository usuarios;
    private final FotoService fotos;
    private final br.com.treinos.api.equipe.MembrosDoFiltro membros;
    private final ItensDoPlanoService itensDoPlano;
    private final AtencaoDaAtualizacao atencao;
    private final br.com.treinos.api.push.PushService push;
    private final br.com.treinos.api.auditoria.Auditoria auditoria;
    public AtualizacaoService(AtualizacaoRepository atualizacoes, QuestionarioResolver questionarios,
            PastaRepository pastas, PastaVigente vigente, AlunoRepository alunos,
            RegistroPesoRepository pesos, ResumoPeriodoService resumos, ValidadorAtualizacao validador, JsonMapper json,
            br.com.treinos.api.auth.UsuarioRepository usuarios, FotoService fotos,
            br.com.treinos.api.equipe.MembrosDoFiltro membros, ItensDoPlanoService itensDoPlano, AtencaoDaAtualizacao atencao,
            br.com.treinos.api.push.PushService push, br.com.treinos.api.auditoria.Auditoria auditoria) {
        this.atencao = atencao; this.push = push; this.auditoria = auditoria;
        this.usuarios=usuarios; this.fotos=fotos; this.membros=membros; this.itensDoPlano=itensDoPlano;
        this.atualizacoes = atualizacoes; this.questionarios = questionarios; this.pastas = pastas;
        this.vigente = vigente; this.alunos = alunos; this.pesos = pesos;
        this.resumos = resumos; this.validador = validador; this.json = json;
    }
    @Transactional(readOnly = true)
    public Detalhe atual(UsuarioAutenticado eu) { return atualDoAluno(AlunoAppService.alunoDaSessao(eu)); }
    @Transactional(readOnly = true)
    public Detalhe atualDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        PastaPlano pasta = pastaAtiva(alunoId);
        Atualizacao atual = pasta == null ? null : atualizacoes.findByPastaId(pasta.getId()).orElse(null);
        // Sem pasta, ou consultoria sem nenhum questionário de atualização (zerada, ou ainda sem criar): não há o que
        // responder. Sem isto o pacote do aluno (GET /aluno/painel) inteiro dava 404 por causa do questionário.
        if (pasta == null || !temModelo(pasta, atual)) return new Detalhe(null,null,alunoId,null,null,"NENHUMA",0,0,null,null,0,null,null,null,null,null,null,null,null,null);
        return detalhe(pasta, atual);
    }
    private boolean temModelo(PastaPlano pasta, Atualizacao a) {
        try {
            modelo(pasta, a);
            return true;
        } catch (NaoEncontradoException semQuestionario) {
            return false;
        }
    }
    @Transactional
    public Detalhe enviar(UsuarioAutenticado eu, EnviarRequest r) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        // Reenvio do que já foi gravado (rede caiu depois do commit) devolve o estado sem alterar nada,
        // mesmo que a pasta já tenha mudado; por isso vem antes da checagem de pasta vigente.
        var jaEnviada = atualizacoes.findByPastaId(r.pastaId())
                .filter(a -> a.getAlunoId().equals(alunoId) && !"ABERTA".equals(a.getEstado()));
        if (jaEnviada.isPresent()) return detalhe(jaEnviada.get());
        PastaPlano pasta = exigirPastaAtiva(alunoId);
        exigirAtual(pasta, r.pastaId());
        Atualizacao atual = atualizacoes.findByPastaId(pasta.getId()).orElse(null);
        // Dois envios simultâneos: o segundo espera a trava da pasta e encontra o primeiro já gravado.
        if (atual != null && !"ABERTA".equals(atual.getEstado())) return detalhe(pasta, atual);
        LocalDate data = atual == null ? pasta.getFim() : atual.getDataAtualizacao();
        if (LocalDate.now(Fuso.BRASILIA).isBefore(data.minusDays(1)))
            throw invalidos("data", "O formulário libera um dia antes da atualização.");
        var modelo = modelo(pasta, atual);
        // O app confere o id da versão que o aluno respondeu: se o treinador publicou outra no meio, recarrega.
        if (!r.questionarioVersaoId().equals(modelo.versaoId())) throw new ConflictException("O modelo mudou. Recarregue o formulário.", "MODELO_ATUALIZACAO_ALTERADO");
        JsonNode conteudo = json.readTree(modelo.conteudo());
        // ITENS_DO_PLANO: o servidor confere os ids contra a versão publicada da pasta e grava o nome (lista lida só se preciso).
        JsonNode respostas = validador.validar(conteudo, r.respostas(), fotos.ligadas(), "ATUALIZACAO_INVALIDA",
                LocalDate.now(Fuso.BRASILIA), itensDoPlano.da(alunoId, pasta, data));
        if (atual == null) atual = new Atualizacao(alunoId,pasta.getId(),data);
        atual.enviar(json.writeValueAsString(respostas), Instant.now(), modelo.versaoId());
        atualizacoes.saveAndFlush(atual);
        ligarFotos(conteudo, respostas, alunoId, pasta.getId(), atual.getId());
        // O peso vem da pergunta do tipo PESO (se o questionário tiver e o aluno tiver respondido).
        var respostaPeso = respostas.path(idDaPergunta(conteudo, "PESO"));
        if (respostaPeso.isNumber()) gravarPeso(eu, alunoId, data, respostaPeso.decimalValue());
        // Regras de atenção (R3): avaliadas e congeladas aqui, na mesma transação; o reenvio idempotente saiu lá em cima e não reavalia.
        var fatos = atencao.avaliarEGravar(atual.getId(), alunoId, data, conteudo, respostas,
                () -> resumos.calcular(alunoId, pasta.getInicio(), data).diasComTreino());
        // R7: com algum ponto, o push ao responsável entra na fila nesta mesma transação (outbox; o rollback leva os dois).
        if (fatos != null && !fatos.isEmpty()) push.enfileirarAtencaoAoResponsavel(br.com.treinos.api.tenant.TenantContext.get(), alunoId);
        return detalhe(pasta,atual,fatos);
    }
    /** As fotos da resposta FOTOS deixam de ser pendentes e passam a fazer parte desta atualização, na mesma transação. */
    private void ligarFotos(JsonNode conteudo, JsonNode respostas, UUID alunoId, UUID pastaId, UUID atualizacaoId) {
        if (!fotos.ligadas()) return;
        for (var secao : conteudo.path("secoes")) for (var p : secao.path("perguntas")) {
            if (!"FOTOS".equals(p.path("tipo").asString())) continue;
            String perguntaId = p.path("id").asString();
            List<UUID> ids = respostas.path(perguntaId).valueStream().map(n -> UUID.fromString(n.asString())).toList();
            if (!ids.isEmpty()) fotos.ligar(alunoId, pastaId, atualizacaoId, perguntaId, ids);
        }
    }
    static String idDaPergunta(JsonNode conteudo, String tipo) {
        for (var secao : conteudo.path("secoes")) for (var p : secao.path("perguntas"))
            if (tipo.equals(p.path("tipo").asString())) return p.path("id").asString();
        return "";
    }
    /** A data é a da atualização, inclusive no envio liberado na véspera (não usar validação de peso futuro). */
    private void gravarPeso(UsuarioAutenticado eu, UUID alunoId, LocalDate data, java.math.BigDecimal peso) {
        try {
            // Mantém a observação já registrada no peso do dia.
            pesos.findByAlunoIdAndData(alunoId,data).ifPresentOrElse(
                p -> p.alterar(peso, p.getObservacao(), eu.usuarioId()),
                () -> pesos.save(new RegistroPeso(alunoId,data,peso,null,eu.usuarioId())));
            pesos.flush();
        } catch (DataIntegrityViolationException corrida) {
            if (!violou(corrida, "registro_peso_aluno_id_data_key")) throw corrida;
            // Outro peso do mesmo dia entrou ao mesmo tempo; a transação inteira volta e o aluno reenvia.
            throw new ConflictException("O peso deste dia acabou de ser registrado. Envie de novo.", "PESO_JA_REGISTRADO");
        }
    }
    @Transactional
    public Detalhe avisarAtraso(UsuarioAutenticado eu, AtrasoRequest r) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        PastaPlano pasta = exigirPastaAtiva(alunoId);
        exigirAtual(pasta, r.pastaId());
        Atualizacao atual = atualizacoes.findByPastaId(pasta.getId()).orElse(null);
        exigirNaoEnviada(atual);
        LocalDate data = atual == null ? pasta.getFim() : atual.getDataAtualizacao();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        // Faixa de planejamento (C76) antes da regra data..data+15: com a data da pasta absurda, a janela também seria.
        FaixaDeData.exigir(hoje, "ATUALIZACAO_INVALIDA", FaixaDeData.PLANEJAMENTO.campo("novaData", "Nova data", r.novaData()));
        if (!RegrasAtualizacao.novaDataValida(hoje, data, r.novaData())) {
            LocalDate minimo = hoje.isAfter(data) ? hoje : data;
            throw invalidos("novaData", "Escolha uma data de " + DATA_BR.format(minimo) + " até "
                    + DATA_BR.format(data.plusDays(RegrasAtualizacao.DIAS_MAXIMOS_DE_ATRASO)) + ".");
        }
        if (atual == null) atual = new Atualizacao(alunoId,pasta.getId(),data);
        atual.avisarAtraso(r.novaData(),Buscas.opcional(r.motivo()),Instant.now());
        return detalhe(pasta,atualizacoes.saveAndFlush(atual));
    }
    @Transactional(readOnly = true)
    public List<Detalhe> historico(UsuarioAutenticado eu) { return doAluno(AlunoAppService.alunoDaSessao(eu)); }
    @Transactional(readOnly = true)
    public List<Detalhe> doAluno(UUID alunoId) {
        exigirAluno(alunoId);
        List<Atualizacao> lista = atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId);
        // Os pontos de atenção de todas numa consulta só (nulo com a chave desligada).
        var pontos = atencao.dasAtualizacoes(lista.stream().filter(AtualizacaoService::enviada).map(Atualizacao::getId).toList());
        return lista.stream()
            .map(a -> detalhe(pastas.findById(a.getPastaId()).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada.")),a,
                    pontos == null || !enviada(a) ? null : pontos.get(a.getId()))).toList();
    }
    @Transactional(readOnly = true)
    public Detalhe detalheAluno(UsuarioAutenticado eu, UUID id) {
        Atualizacao a = buscar(id);
        if (!a.getAlunoId().equals(AlunoAppService.alunoDaSessao(eu))) throw new NaoEncontradoException("Atualização não encontrada.");
        return detalhe(a);
    }
    @Transactional
    public void feedbackVisto(UsuarioAutenticado eu, UUID id) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        Atualizacao a = buscar(id);
        if (!a.getAlunoId().equals(alunoId)) throw new NaoEncontradoException("Atualização não encontrada.");
        atualizacoes.marcarFeedbackVisto(a.getId(), alunoId, Instant.now());
    }
    @Transactional(readOnly = true)
    public Detalhe detalheTreinador(UUID id) { return detalhe(buscar(id)); }
    @Transactional
    @br.com.treinos.api.auditoria.Auditar(acao="ATUALIZACAO_FEEDBACK",entidade="ATUALIZACAO",resumo="Enviou ou editou feedback de atualização.")
    public Detalhe responder(UUID id, FeedbackRequest r, UUID usuarioId) {
        Atualizacao a = buscar(id);
        if (!a.getVersao().equals(r.versao())) throw new ConflictException("Outra pessoa alterou a atualização. Recarregue.", "CONFLITO_EDICAO");
        if ("ABERTA".equals(a.getEstado())) throw new ConflictException("A atualização ainda não foi enviada.", "ATUALIZACAO_NAO_ENVIADA");
        a.responder(r.texto().trim(),usuarioId,Instant.now());
        return detalhe(atualizacoes.saveAndFlush(a));
    }
    /**
     * Revisada sem feedback (o treinador já agiu, por exemplo criando a pasta nova): sai de "Para revisar" e o aluno não
     * recebe texto nem aviso. Vale também para a atualização de pasta anterior. Idempotente: a já revisada responde 200 sem
     * gravar nem auditar; o feedback continua possível depois.
     */
    @Transactional
    public Detalhe marcarRevisada(UUID id, Long versao) {
        Atualizacao a = buscar(id);
        if ("REVISADA".equals(a.getEstado())) return detalhe(a);
        if (!a.getVersao().equals(versao)) throw new ConflictException("Outra pessoa alterou a atualização. Recarregue.", "CONFLITO_EDICAO");
        if ("ABERTA".equals(a.getEstado())) throw new ConflictException("A atualização ainda não foi enviada.", "ATUALIZACAO_NAO_ENVIADA");
        a.marcarRevisada();
        Atualizacao gravada = atualizacoes.saveAndFlush(a);
        auditoria.registrarEvento("ATUALIZACAO_REVISADA", "ATUALIZACAO", gravada.getId(), "Marcou uma atualização como revisada, sem feedback.");
        return detalhe(gravada);
    }
    public static final List<String> SITUACOES = List.of("PARA_REVISAR","ATRASADAS","AVISARAM_ATRASO","PROXIMAS");
    /**
     * Item das listas do treinador: sem modelo, respostas nem resumo (isso é do detalhe). {@code pontosDeAtencao}: quantos pontos
     * de atenção a atualização teve no envio; nulo com a chave desligada ou ainda não enviada (nunca um 0 inventado).
     * {@code pastaAnterior}: enviada de uma pasta que não é mais a vigente (só em "Para revisar"; a tela diz "Plano anterior").
     */
    public record ItemDaLista(UUID id, UUID pastaId, UUID alunoId, String nomeAluno, LocalDate dataAtualizacao,
            String fase, long diasParaData, long diasDeAtraso, LocalDate atrasoAte, Long pontosDeAtencao, boolean pastaAnterior) { }
    private record Classificada(LinhaAtualizacao linha, RegrasAtualizacao.Situacao regras, Long pontos) { }
    /**
     * Lista e contadores do painel saem da mesma consulta e da mesma classificação, para nunca divergirem.
     * {@code responsavelId} vem do usuário autenticado ("Meus alunos"), nunca do cliente.
     */
    @Transactional(readOnly = true)
    public List<ItemDaLista> listar(String situacao, UUID responsavelId) {
        return listar(situacao, responsavelId, null, null);
    }

    /** Maior período de {@code de}/{@code ate} da lista, em dias (inclusive as pontas): o Ano da agenda do calendário. */
    public static final int JANELA_MAXIMA_DIAS = 366;

    /**
     * Filtros da lista e das contagens (lote 2 de {@code docs/planos/filtros-nas-listas.md}): responsáveis (ids de membros
     * e/ou "sem responsável"; o "Meus alunos" chega como o id de quem pede), busca pelo nome do aluno (sem acento, sem
     * diferença de caixa), período ({@code de}/{@code ate}, dias de Brasília, os dois ou nenhum) e {@code comAtencao} (só as
     * enviadas com ao menos um ponto de atenção; ignorado com a chave desligada).
     */
    public record FiltroDaLista(FiltrosDeLista.Responsaveis responsaveis, String busca, LocalDate de, LocalDate ate, boolean comAtencao) {

        public static FiltroDaLista nenhum() {
            return new FiltroDaLista(FiltrosDeLista.Responsaveis.NENHUM, null, null, null, false);
        }

        public static FiltroDaLista de(UUID responsavelId, LocalDate de, LocalDate ate) {
            return new FiltroDaLista(responsavelId == null ? FiltrosDeLista.Responsaveis.NENHUM
                    : FiltrosDeLista.Responsaveis.so(responsavelId), null, de, ate, false);
        }
    }

    /**
     * Lê o pedido da rota: {@code meus=true} junto de {@code responsavel} = 400 {@code FILTRO_INVALIDO}; responsável que não
     * é membro desta consultoria = 404; período pela metade, invertido ou maior que {@value #JANELA_MAXIMA_DIAS} dias = 400
     * {@code PERIODO_INVALIDO}.
     */
    @Transactional(readOnly = true)
    public FiltroDaLista lerFiltro(boolean meus, UUID eu, List<String> responsavel, String busca, LocalDate de, LocalDate ate,
            boolean comAtencao) {
        FiltrosDeLista.Responsaveis r = FiltrosDeLista.Responsaveis.ler(responsavel, meus);
        membros.exigir(r.ids());
        exigirPeriodo(de, ate);
        return new FiltroDaLista(br.com.treinos.api.alunos.AlunosDoEscopo.recortar(meus ? FiltrosDeLista.Responsaveis.so(eu) : r),
                Buscas.opcional(busca), de, ate, comAtencao);
    }

    @Transactional(readOnly = true)
    public List<ItemDaLista> listar(String situacao, UUID responsavelId, LocalDate de, LocalDate ate) {
        return listar(situacao, FiltroDaLista.de(responsavelId, de, ate));
    }

    /**
     * Com {@code de} e {@code ate} (dias de Brasília, os dois ou nenhum; até {@value #JANELA_MAXIMA_DIAS} dias, 400
     * {@code PERIODO_INVALIDO}) a lista fica só com as atualizações cuja data cai no período; em {@code PROXIMAS} o período
     * substitui a janela de hoje a 7 dias de hoje e continua só com as ainda abertas (inclui as já atrasadas daquele dia).
     * Sem período, nada muda. Responsáveis e busca recortam os alunos (quem chama já conferiu os membros).
     */
    @Transactional(readOnly = true)
    public List<ItemDaLista> listar(String situacao, FiltroDaLista f) {
        if (!SITUACOES.contains(situacao)) throw new BadRequestException("Situação inválida.");
        exigirPeriodo(f.de(), f.ate());
        return classificar(f).stream().filter(c -> pertence(situacao, c, f.de(), f.ate())).map(c -> new ItemDaLista(
            c.linha().atualizacaoId(),c.linha().pastaId(),c.linha().alunoId(),c.linha().nomeAluno(),c.linha().data(),
            c.regras().fase(),c.regras().diasParaData(),c.regras().diasDeAtraso(),c.linha().atrasoAte(),c.pontos(),c.linha().pastaAnterior())).toList();
    }
    /** Uma página da lista (C8): {@code total} é o da situação com os mesmos filtros; os itens, na ordem que a tela mostra. */
    public record PaginaDeAtualizacoes(List<ItemDaLista> itens, long total) { }
    public static final int TAMANHO_DA_PAGINA = 30;
    private static final int TAMANHO_MAXIMO = 100;

    /**
     * Mais antiga primeiro (a que espera há mais tempo), desempate pelo nome do aluno e pela pasta (o id da atualização é nulo em quem ainda não tem linha), para a página nunca repetir
     * nem pular linha. shortcut: classifica a lista toda em memória e recorta (a fase vem de {@code RegrasAtualizacao}, não de
     * SQL), como a lista inteira já fazia; passar para SQL se a consultoria chegar a milhares de alunos ativos.
     */
    @Transactional(readOnly = true)
    public PaginaDeAtualizacoes pagina(String situacao, FiltroDaLista f, Integer pagina, Integer tamanho) {
        List<ItemDaLista> todos = new java.util.ArrayList<>(listar(situacao, f));
        todos.sort(java.util.Comparator.<ItemDaLista, LocalDate>comparing(ItemDaLista::dataAtualizacao, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder()))
            .thenComparing(i -> Buscas.semAcento(i.nomeAluno())).thenComparing(ItemDaLista::pastaId));
        int tam = tamanho == null ? TAMANHO_DA_PAGINA : Math.max(1, Math.min(tamanho, TAMANHO_MAXIMO));
        long de = Math.min((long) Math.max(0, pagina == null ? 0 : pagina) * tam, todos.size());
        return new PaginaDeAtualizacoes(todos.subList((int) de, (int) Math.min(de + tam, todos.size())), todos.size());
    }

    /** Quantas há em cada situação (as abas) com os mesmos filtros da lista: a mesma consulta e a mesma classificação. */
    @Transactional(readOnly = true)
    public Map<String,Long> contar(FiltroDaLista f) {
        exigirPeriodo(f.de(), f.ate());
        return contagem(f, classificar(f));
    }

    private static Map<String,Long> contagem(FiltroDaLista f, List<Classificada> todas) {
        Map<String,Long> contagem = new LinkedHashMap<>();
        for (String situacao : SITUACOES) contagem.put(situacao, todas.stream().filter(c -> pertence(situacao, c, f.de(), f.ate())).count());
        return contagem;
    }

    private static void exigirPeriodo(LocalDate de, LocalDate ate) {
        if ((de == null) != (ate == null)) throw new BadRequestException("Informe o período inteiro (de e ate).", "PERIODO_INVALIDO");
        FiltrosDeLista.exigirPeriodoNaFaixa(de, ate, JANELA_MAXIMA_DIAS, "PERIODO_INVALIDO");
    }
    /**
     * O que o Início tira da mesma leitura: os contadores (os mesmos de {@link #contar(FiltroDaLista)}) e os alunos ativos do escopo
     * que têm pasta vigente com período (quem não está aqui é "sem pasta com período"). Só ids e números.
     */
    public record LeituraDoPainel(Map<String,Long> contagem, java.util.Set<UUID> alunosComPastaVigente) { }

    /** As mesmas duas consultas da lista ({@link #linhas}) para as duas respostas do painel. */
    @Transactional(readOnly = true)
    public LeituraDoPainel leituraDoPainel(UUID responsavelId) {
        List<LinhaAtualizacao> vigentes = atualizacoes.linhasDoPainel(responsavelId);
        FiltroDaLista f = FiltroDaLista.de(responsavelId, null, null);
        return new LeituraDoPainel(contagem(f, classificar(f, linhas(vigentes, responsavelId))),
            vigentes.stream().map(LinhaAtualizacao::alunoId).collect(java.util.stream.Collectors.toSet()));
    }

    /**
     * As linhas que lista, contagens e painel classificam: as da pasta vigente que não esperam revisão (atrasadas, avisos,
     * próximas) e, para "Para revisar", toda ENVIADA do escopo, inclusive de pasta anterior ({@code AtualizacaoRepository.enviadas},
     * a mesma consulta dos Números). Duas consultas por leitura, sem N+1.
     */
    private List<LinhaAtualizacao> linhas(List<LinhaAtualizacao> vigentes, UUID responsavelId) {
        List<LinhaAtualizacao> todas = new java.util.ArrayList<>(vigentes.stream().filter(l -> !"ENVIADA".equals(l.estado())).toList());
        todas.addAll(atualizacoes.enviadas(responsavelId));
        return todas;
    }
    /**
     * Um responsável só vai à consulta (como o "Meus"); vários, ou "sem responsável", leem o escopo inteiro e recortam
     * aqui pelo responsável de cada linha. A busca compara o nome sem acento ({@link Buscas#semAcento}).
     */
    private List<Classificada> classificar(FiltroDaLista f) {
        FiltrosDeLista.Responsaveis r = f.responsaveis();
        UUID unico = r.ids().size() == 1 && !r.semResponsavel() ? r.ids().iterator().next() : null;
        List<Classificada> todas = classificar(f, linhas(atualizacoes.linhasDoPainel(unico), unico));
        // Pontos de atenção na mesma leitura (uma consulta agrupada), para lista, página e contagens nunca divergirem.
        var pontos = atencao.contagens(todas.stream().filter(AtualizacaoService::enviada).map(c -> c.linha().atualizacaoId()).toList());
        if (pontos == null) return todas;
        return todas.stream()
            .map(c -> new Classificada(c.linha(), c.regras(), enviada(c) ? pontos.getOrDefault(c.linha().atualizacaoId(), 0L) : null))
            .filter(c -> !f.comAtencao() || (c.pontos() != null && c.pontos() > 0)).toList();
    }
    private static boolean enviada(Classificada c) {
        return c.linha().atualizacaoId() != null && List.of("ENVIADA","REVISADA").contains(c.linha().estado());
    }

    private static List<Classificada> classificar(FiltroDaLista f, List<LinhaAtualizacao> linhas) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        FiltrosDeLista.Responsaveis r = f.responsaveis();
        String termo = Buscas.semAcento(f.busca());
        String procurado = termo.length() > 100 ? termo.substring(0, 100) : termo;
        return linhas.stream()
            .filter(l -> r.aceita(l.responsavelId()))
            .filter(l -> procurado.isEmpty() || Buscas.semAcento(l.nomeAluno()).contains(procurado))
            .map(l -> new Classificada(l, RegrasAtualizacao.calcular(hoje,l.data(),l.atrasoAte(),l.estado()), null)).toList();
    }
    private static boolean pertence(String situacao, Classificada c, LocalDate de, LocalDate ate) {
        String fase = c.regras().fase();
        boolean aberta = !List.of("ENVIADA","REVISADA").contains(fase);
        if (de != null) {
            LocalDate data = c.linha().data();
            if (data == null || data.isBefore(de) || data.isAfter(ate)) return false;
            if ("PROXIMAS".equals(situacao)) return aberta;
        }
        return switch (situacao) {
            case "PARA_REVISAR" -> "ENVIADA".equals(fase);
            case "ATRASADAS" -> "ATRASADA".equals(fase);
            case "AVISARAM_ATRASO" -> c.linha().atrasoAte() != null && aberta;
            case "PROXIMAS" -> c.regras().diasParaData() >= 0 && c.regras().diasParaData() <= 7 && aberta;
            default -> false;
        };
    }
    private PastaPlano pastaAtiva(UUID alunoId) {
        return vigente.de(alunoId).orElse(null);
    }
    private PastaPlano exigirPastaAtiva(UUID alunoId) {
        PastaPlano pasta = pastaAtiva(alunoId);
        if (pasta == null) throw new NaoEncontradoException("Atualização não encontrada.");
        return pastas.travarParaAtualizacao(pasta.getId()).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada."));
    }
    /** Enviada: a versão fixada no envio. Aberta: a vigente (pasta, depois aluno, depois o padrão), resolvida na hora. */
    private QuestionarioResolver.Resolvida modelo(PastaPlano pasta, Atualizacao a) {
        if (a != null && a.getQuestionarioVersaoId() != null) return questionarios.fixa(a.getQuestionarioVersaoId());
        var aluno = alunos.findById(pasta.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        return questionarios.vigente(pasta.getQuestionarioId(), aluno.getQuestionarioId());
    }
    private Atualizacao buscar(UUID id) { return atualizacoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada.")); }
    private void exigirAluno(UUID id) { Exigir.existe(alunos.findById(id), () -> new NaoEncontradoException("Aluno não encontrado.")); }
    private static void exigirAtual(PastaPlano pasta, UUID pastaId) {
        if (!pasta.getId().equals(pastaId))
            throw new ConflictException("Esta atualização não é mais a atual. Recarregue.", "ATUALIZACAO_NAO_ATUAL");
    }
    private static void exigirNaoEnviada(Atualizacao a) {
        if (a != null && !"ABERTA".equals(a.getEstado())) throw new ConflictException("Esta atualização já foi enviada.", "ATUALIZACAO_JA_ENVIADA");
    }
    private static boolean violou(DataIntegrityViolationException e, String restricao) {
        for (Throwable t = e; t != null; t = t.getCause())
            if (t instanceof org.hibernate.exception.ConstraintViolationException c && restricao.equals(c.getConstraintName())) return true;
        return false;
    }
    private static final java.time.format.DateTimeFormatter DATA_BR = java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static ValidacaoException invalidos(String campo, String mensagem) {
        return new ValidacaoException("Confira os campos.", "ATUALIZACAO_INVALIDA", List.of(new ApiError.FieldError(campo,mensagem)));
    }
    private Detalhe detalhe(Atualizacao a) { return detalhe(pastas.findById(a.getPastaId()).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada.")),a); }
    private static boolean enviada(Atualizacao a) { return a != null && !"ABERTA".equals(a.getEstado()); }
    /** Lê os pontos da atualização enviada; nada (nem leitura) com a chave desligada ou antes do envio. */
    private Detalhe detalhe(PastaPlano pasta, Atualizacao a) {
        var pontos = enviada(a) ? atencao.dasAtualizacoes(List.of(a.getId())) : null;
        return detalhe(pasta, a, pontos == null ? null : pontos.get(a.getId()));
    }
    private Detalhe detalhe(PastaPlano pasta, Atualizacao a, List<AvaliadorDeAtencao.Fato> pontos) {
        LocalDate data = a == null ? pasta.getFim() : a.getDataAtualizacao();
        var regras = RegrasAtualizacao.calcular(LocalDate.now(Fuso.BRASILIA),data,a == null ? null : a.getAtrasoAte(),a == null ? null : a.getEstado());
        var modelo = modelo(pasta, a);
        var aluno = alunos.findById(pasta.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        String autor=a==null || a.getFeedbackPor()==null ? null : usuarios.findById(a.getFeedbackPor())
                .filter(u -> u.getConsultoriaId().equals(aluno.getConsultoriaId())).map(br.com.treinos.api.auth.Usuario::getNome).orElse(null);
        var feedback = a == null || a.getFeedbackEm() == null ? null : new Feedback(a.getFeedback(),a.getFeedbackEm(),a.getFeedbackEditadoEm(),a.getFeedbackVistoEm() == null,autor);
        return new Detalhe(a == null ? null : a.getId(),pasta.getId(),aluno.getId(),aluno.getNome(),data,regras.fase(),regras.diasParaData(),regras.diasDeAtraso(),
            a == null ? null : a.getAtrasoAte(),a == null ? null : a.getAtrasoMotivo(),modelo.numero(),modelo.versaoId(),modelo.nome(),json.readTree(modelo.conteudo()),
            a == null ? json.createObjectNode() : json.readTree(a.getRespostas()),a == null ? null : a.getEnviadaEm(),feedback,a == null ? null : a.getVersao(),resumos.calcular(aluno.getId(),pasta.getInicio(),data),pontos);
    }
}
