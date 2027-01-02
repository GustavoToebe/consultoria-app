package br.com.treinos.api.atualizacoes;

import br.com.treinos.api.gamificacao.AtividadeDoAluno;
import org.springframework.context.ApplicationEventPublisher;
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

/**
 * As ocorrências de atualização das pastas (uma linha cada; plano atualizacoes-recorrentes-11-12.md). Travar a pasta serializa
 * o envio, o aviso de atraso e o {@code AtualizacoesDaPasta.sincronizar}.
 */
@Service
public class AtualizacaoService {
    /**
     * {@code atualizacaoId} diz qual ocorrência o aluno está respondendo; só uma da pasta vigente aceita escrita. Conferido no
     * serviço, sem {@code @NotNull}: shortcut: o corpo do app antigo (sem OTA) leva só {@code pastaId}, que vai para a ocorrência
     * principal da pasta, a mesma que o {@code GET /aluno/atualizacao} mostrou (D15); {@code pastaId} sai no passo 5, quando os
     * aparelhos estiverem no app novo.
     */
    public record EnviarRequest(UUID atualizacaoId, UUID pastaId, @NotNull UUID questionarioVersaoId, @NotNull JsonNode respostas) { }
    /** Mesma regra de {@link EnviarRequest} para {@code atualizacaoId} e {@code pastaId}. */
    public record AtrasoRequest(UUID atualizacaoId, UUID pastaId, @NotNull LocalDate novaData, @Size(max = 300) String motivo) { }
    /**
     * Outra ocorrência não enviada da pasta vigente, além da que o aluno vê agora: as que já abriram ou estão atrasadas e a
     * próxima de cada item. Só datas e a frequência (o app agenda os lembretes e mostra "Depois desta: mais N").
     */
    public record Outra(UUID id, LocalDate data, LocalDate atrasoAte, String fase, AtualizacaoItem.Tipo tipo, Integer semanas) { }
    public record FeedbackRequest(@NotBlank @Size(max = 4000) String texto, @NotNull Long versao) { }
    public record RevisarRequest(@NotNull Long versao) { }
    public record Feedback(String texto, Instant em, Instant editadoEm, boolean naoLido, String nomeAutor) { }
    public record Detalhe(UUID id, UUID pastaId, UUID alunoId, String nomeAluno, LocalDate dataAtualizacao,
            String fase, long diasParaData, long diasDeAtraso, LocalDate atrasoAte, String atrasoMotivo,
            int questionarioVersaoNumero, UUID questionarioVersaoId, String questionarioNome, JsonNode modelo, JsonNode respostas, Instant enviadaEm,
            Feedback feedback, Long versao, ResumoPeriodoService.Resumo resumo,
            /* Pontos de atenção congelados no envio (regras de atenção); nulo com a chave desligada ou antes do envio. */
            List<AvaliadorDeAtencao.Fato> atencao,
            /* A ocorrência: o item (frequência) e a sequência dele; questionarioId é o do questionário respondido (só equipe). */
            UUID itemId, AtualizacaoItem.Tipo tipo, Integer semanas, int sequencia, UUID questionarioId,
            /* Só em GET /aluno/atualizacao e GET /alunos/{id}/atualizacao: as outras não enviadas (ver Outra); nas demais, nulo. */
            List<Outra> outras) {
        /**
         * O que vai para o aluno: o nome do questionário é de trabalho do treinador ("Iniciantes", "Pós-lesão") e não sai; os
         * pontos de atenção também não (regras e pontos são material do treinador, D5).
         */
        public Detalhe paraAluno() {
            return new Detalhe(id, pastaId, alunoId, nomeAluno, dataAtualizacao, fase, diasParaData, diasDeAtraso, atrasoAte,
                    atrasoMotivo, questionarioVersaoNumero, questionarioVersaoId, null, modelo, respostas, enviadaEm, feedback,
                    versao, resumo, null, itemId, tipo, semanas, sequencia, null, outras);
        }
        Detalhe comOutras(List<Outra> lista) {
            return new Detalhe(id, pastaId, alunoId, nomeAluno, dataAtualizacao, fase, diasParaData, diasDeAtraso, atrasoAte,
                    atrasoMotivo, questionarioVersaoNumero, questionarioVersaoId, questionarioNome, modelo, respostas, enviadaEm, feedback,
                    versao, resumo, atencao, itemId, tipo, semanas, sequencia, questionarioId, lista);
        }
    }
    private final AtualizacaoRepository atualizacoes;
    private final AtualizacaoItemRepository itens;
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
    private final jakarta.persistence.EntityManager entityManager;
    private final ApplicationEventPublisher eventos;
    private final br.com.treinos.api.notificacoes.AvisosParaAEquipe avisos;

    public AtualizacaoService(AtualizacaoRepository atualizacoes, AtualizacaoItemRepository itens, QuestionarioResolver questionarios,
            PastaRepository pastas, PastaVigente vigente, AlunoRepository alunos,
            RegistroPesoRepository pesos, ResumoPeriodoService resumos, ValidadorAtualizacao validador, JsonMapper json,
            br.com.treinos.api.auth.UsuarioRepository usuarios, FotoService fotos,
            br.com.treinos.api.equipe.MembrosDoFiltro membros, ItensDoPlanoService itensDoPlano, AtencaoDaAtualizacao atencao,
            br.com.treinos.api.push.PushService push, br.com.treinos.api.auditoria.Auditoria auditoria,
            jakarta.persistence.EntityManager entityManager, ApplicationEventPublisher eventos,
            br.com.treinos.api.notificacoes.AvisosParaAEquipe avisos) {
        this.avisos = avisos;
        this.eventos = eventos;
        this.entityManager = entityManager;
        this.atencao = atencao; this.push = push; this.auditoria = auditoria;
        this.usuarios=usuarios; this.fotos=fotos; this.membros=membros; this.itensDoPlano=itensDoPlano;
        this.atualizacoes = atualizacoes; this.itens = itens; this.questionarios = questionarios; this.pastas = pastas;
        this.vigente = vigente; this.alunos = alunos; this.pesos = pesos;
        this.resumos = resumos; this.validador = validador; this.json = json;
    }
    @Transactional(readOnly = true)
    public Detalhe atual(UsuarioAutenticado eu) { return atualDoAluno(AlunoAppService.alunoDaSessao(eu)); }
    @Transactional(readOnly = true)
    public Detalhe atualDoAluno(UUID alunoId) {
        exigirAluno(alunoId);
        PastaPlano pasta = pastaAtiva(alunoId);
        List<Atualizacao> linhas = pasta == null ? List.of() : atualizacoes.findByPastaIdOrderByDataAtualizacaoAscIdAsc(pasta.getId());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Atualizacao atual = principalDoAluno(hoje, linhas);
        // Sem pasta, pasta sem ocorrência, ou consultoria sem nenhum questionário de atualização (zerada, ou ainda sem criar): não
        // há o que responder. Sem isto o pacote do aluno (GET /aluno/painel) inteiro dava 404 por causa do questionário.
        if (atual == null || !temModelo(pasta, atual)) return new Detalhe(null,null,alunoId,null,null,"NENHUMA",0,0,null,null,0,null,null,null,null,null,null,null,null,null,null,null,null,0,null,List.of());
        return detalhe(pasta, atual).comOutras(outras(hoje, linhas, atual));
    }

    /** As não enviadas além da principal: as abertas ou atrasadas e a próxima de cada item, em ordem de data. */
    private List<Outra> outras(LocalDate hoje, List<Atualizacao> linhas, Atualizacao principal) {
        Map<UUID, AtualizacaoItem> porItem = new java.util.HashMap<>();
        java.util.Set<UUID> comProxima = new java.util.HashSet<>();
        List<Outra> lista = new java.util.ArrayList<>();
        for (Atualizacao a : linhas) {
            if (!"ABERTA".equals(a.getEstado()) || a.getId().equals(principal.getId())) continue;
            String fase = fase(hoje, a);
            boolean aberta = "ABERTA".equals(fase) || "ATRASADA".equals(fase);
            if (!aberta && !comProxima.add(a.getItemId())) continue;
            AtualizacaoItem item = porItem.computeIfAbsent(a.getItemId(), id -> itens.findById(id).orElse(null));
            lista.add(new Outra(a.getId(), a.getDataAtualizacao(), a.getAtrasoAte(), fase, item == null ? null : item.getTipo(),
                    item == null ? null : item.getSemanas()));
        }
        return lista;
    }

    /** A que o aluno vê (D7); o corpo antigo do envio e do atraso mira a mesma. */
    private static Atualizacao principalDoAluno(LocalDate hoje, List<Atualizacao> linhas) {
        return OcorrenciasDaPasta.principal(linhas, a -> fase(hoje, a), Atualizacao::getDataAtualizacao,
                a -> a.getFeedbackEm() != null && a.getFeedbackVistoEm() == null, false);
    }

    private static String fase(LocalDate hoje, Atualizacao a) {
        return RegrasAtualizacao.calcular(hoje, a.getDataAtualizacao(), a.getAtrasoAte(), a.getEstado()).fase();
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
        Atualizacao alvo = ocorrenciaDoPedido(alunoId, r.atualizacaoId(), r.pastaId());
        Atualizacao repetida = reenvioDoCorpoAntigo(alunoId, r);
        if (repetida != null) alvo = repetida;
        // Reenvio do que já foi gravado (rede caiu depois do commit) devolve o estado sem alterar nada,
        // mesmo que a pasta já tenha mudado; por isso vem antes da checagem de pasta vigente.
        if (alvo != null && !"ABERTA".equals(alvo.getEstado())) return detalhe(alvo);
        PastaPlano pasta = exigirPastaAtiva(alunoId);
        // Dois envios simultâneos: o segundo espera a trava da pasta e relê a linha, achando o primeiro já gravado (200).
        Atualizacao atual = exigirAtual(pasta, releDepoisDaTrava(alvo));
        if (!"ABERTA".equals(atual.getEstado())) return detalhe(pasta, atual);
        LocalDate data = atual.getDataAtualizacao();
        if (LocalDate.now(Fuso.BRASILIA).isBefore(data.minusDays(1)))
            throw invalidos("data", "O formulário libera um dia antes da atualização.");
        var modelo = modelo(pasta, atual);
        // O app confere o id da versão que o aluno respondeu: se o treinador publicou outra no meio, recarrega.
        if (!r.questionarioVersaoId().equals(modelo.versaoId())) throw new ConflictException("O modelo mudou. Recarregue o formulário.", "MODELO_ATUALIZACAO_ALTERADO");
        JsonNode conteudo = json.readTree(modelo.conteudo());
        // ITENS_DO_PLANO: o servidor confere os ids contra a versão publicada da pasta e grava o nome (lista lida só se preciso).
        JsonNode respostas = validador.validar(conteudo, r.respostas(), fotos.ligadas(), "ATUALIZACAO_INVALIDA",
                LocalDate.now(Fuso.BRASILIA), itensDoPlano.da(alunoId, pasta, data));
        atual.enviar(json.writeValueAsString(respostas), Instant.now(), modelo.versaoId());
        atualizacoes.saveAndFlush(atual);
        ligarFotos(conteudo, respostas, alunoId, pasta.getId(), atual.getId());
        // O peso vem da pergunta do tipo PESO (se o questionário tiver e o aluno tiver respondido).
        var respostaPeso = respostas.path(idDaPergunta(conteudo, "PESO"));
        if (respostaPeso.isNumber()) gravarPeso(eu, alunoId, data, respostaPeso.decimalValue());
        // Regras de atenção (R3): avaliadas e congeladas aqui, na mesma transação; o reenvio idempotente saiu lá em cima e não reavalia.
        AtualizacaoItem item = item(atual);
        var fatos = atencao.avaliarEGravar(atual.getId(), alunoId, modelo.questionarioId(), data, conteudo, respostas,
                () -> resumos.calcular(alunoId, inicioDaJanela(pasta, item, data), data).diasComTreino());
        // R7: com algum ponto, o push ao responsável entra na fila nesta mesma transação (outbox; o rollback leva os dois).
        if (fatos != null && !fatos.isEmpty()) push.enfileirarAtencaoAoResponsavel(br.com.treinos.api.tenant.TenantContext.get(), alunoId, atual.getId());
        eventos.publishEvent(new AtividadeDoAluno(br.com.treinos.api.tenant.TenantContext.get(), alunoId));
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
        Atualizacao alvo = ocorrenciaDoPedido(alunoId, r.atualizacaoId(), r.pastaId());
        PastaPlano pasta = exigirPastaAtiva(alunoId);
        Atualizacao atual = exigirAtual(pasta, releDepoisDaTrava(alvo));
        exigirNaoEnviada(atual);
        LocalDate data = atual.getDataAtualizacao();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        // Faixa de planejamento (C76) antes da regra data..data+15: com a data da pasta absurda, a janela também seria.
        FaixaDeData.exigir(hoje, "ATUALIZACAO_INVALIDA", FaixaDeData.PLANEJAMENTO.campo("novaData", "Nova data", r.novaData()));
        if (!RegrasAtualizacao.novaDataValida(hoje, data, r.novaData())) {
            LocalDate minimo = hoje.isAfter(data) ? hoje : data;
            throw invalidos("novaData", "Escolha uma data de " + DATA_BR.format(minimo) + " até "
                    + DATA_BR.format(data.plusDays(RegrasAtualizacao.DIAS_MAXIMOS_DE_ATRASO)) + ".");
        }
        atual.avisarAtraso(r.novaData(),Buscas.opcional(r.motivo()),Instant.now());
        Atualizacao salva = atualizacoes.saveAndFlush(atual);
        avisos.atrasoAvisado(alunoId, salva.getId(), r.novaData());
        return detalhe(pasta,salva);
    }
    @Transactional(readOnly = true)
    public List<Detalhe> historico(UsuarioAutenticado eu) { return doAluno(AlunoAppService.alunoDaSessao(eu)); }
    @Transactional(readOnly = true)
    public List<Detalhe> doAluno(UUID alunoId) {
        exigirAluno(alunoId);
        // As ABERTA vazias (ocorrências futuras ou sem aviso) não são histórico; como antes, só o que o aluno enviou ou avisou.
        List<Atualizacao> lista = atualizacoes.findByAlunoIdOrderByDataAtualizacaoDesc(alunoId).stream().filter(Atualizacao::isDadoDoAluno).toList();
        // Os pontos de atenção de todas numa consulta só (nulo com a chave desligada).
        var pontos = atencao.dasAtualizacoes(lista.stream().filter(AtualizacaoService::enviada).map(Atualizacao::getId).toList());
        return lista.stream()
            .map(a -> detalhe(pastas.findById(a.getPastaId()).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada.")),a,
                    pontos == null || !enviada(a) ? null : pontos.get(a.getId()))).toList();
    }
    /** As que o aluno enviou, para o assistente ler as respostas: quando há o que ler, a leitura fica na auditoria. */
    @Transactional
    public List<Detalhe> enviadasParaOAssistente(UUID alunoId) {
        var enviadas = doAluno(alunoId).stream().filter(d -> d.enviadaEm() != null).toList();
        if (!enviadas.isEmpty()) {
            auditoria.registrarEvento("ATUALIZACAO_LIDA_POR_IA", "ALUNO", alunoId, "O assistente leu respostas das atualizações do aluno.");
        }
        return enviadas;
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
     * {@code tipo}/{@code semanas}: a frequência do item da ocorrência. O {@code id} nunca é nulo.
     */
    public record ItemDaLista(UUID id, UUID pastaId, UUID alunoId, String nomeAluno, LocalDate dataAtualizacao,
            String fase, long diasParaData, long diasDeAtraso, LocalDate atrasoAte, Long pontosDeAtencao, boolean pastaAnterior,
            AtualizacaoItem.Tipo tipo, Integer semanas, UUID responsavelId, LocalDate fimDaPasta,
            Instant enviadaEm, LocalDate inicioDaPasta, List<PontoDaLista> atencao, Long diasComTreino) {
        ItemDaLista comDetalhes(Instant enviada, LocalDate inicio, List<PontoDaLista> pontos, Long dias) {
            return new ItemDaLista(id, pastaId, alunoId, nomeAluno, dataAtualizacao, fase, diasParaData, diasDeAtraso, atrasoAte,
                    pontosDeAtencao, pastaAnterior, tipo, semanas, responsavelId, fimDaPasta, enviada, inicio, pontos, dias);
        }
    }
    /**
     * Um ponto de atenção na linha da lista (só nos itens de {@code /pagina}): o fato gravado no envio e o rótulo da pergunta na
     * versão que o aluno respondeu (o curto, senão o completo; nulo sem pergunta ou fora da versão). O app monta o texto com a
     * mesma função do detalhe. Na ordem do detalhe: perguntas na ordem do questionário, as de fora da versão, dias com treino e peso.
     */
    public record PontoDaLista(String tipo, String perguntaId, String rotulo, java.math.BigDecimal limiteVigente, java.math.BigDecimal valorObservado) {
        /** Dado derivado de saúde: nada de valor no texto. */
        @Override
        public String toString() {
            return "PontoDaLista[" + tipo + "]";
        }
    }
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
            c.regras().fase(),c.regras().diasParaData(),c.regras().diasDeAtraso(),c.linha().atrasoAte(),c.pontos(),c.linha().pastaAnterior(),
            c.linha().tipo(),c.linha().semanas() == null ? null : c.linha().semanas().intValue(),
            c.linha().responsavelId(),c.linha().fimDaPasta(),c.linha().enviadaEm(),null,null,null)).toList();
    }
    /**
     * Uma página da lista (C8): {@code total} é o da situação com os mesmos filtros; os itens, na ordem que a tela mostra.
     * {@code variosResponsaveis}: a lista inteira (não só a página) tem alunos de mais de um responsável.
     */
    public record PaginaDeAtualizacoes(List<ItemDaLista> itens, long total, boolean variosResponsaveis) { }
    /** Ordem da página: quem enviou há mais tempo, o fim da pasta ou o nome do aluno. Sem ordem, a data da atualização. */
    public enum Ordem { ENVIO, FIM_DA_PASTA, NOME }
    public static final int TAMANHO_DA_PAGINA = 30;
    private static final int TAMANHO_MAXIMO = 100;

    /**
     * Sem {@code ordem}, pela data da atualização, a mais antiga primeiro (em {@code ENVIO}, o que não foi enviado vai para o fim
     * nessa mesma ordem); desempate pelo nome do aluno e pelo id da ocorrência (há várias por pasta), para a página nunca repetir
     * nem pular linha. shortcut: classifica a lista toda em memória e recorta (a fase vem de {@code RegrasAtualizacao}, não de
     * SQL), como a lista inteira já fazia; passar para SQL se a consultoria chegar a milhares de alunos ativos.
     */
    @Transactional(readOnly = true)
    public PaginaDeAtualizacoes pagina(String situacao, FiltroDaLista f, Ordem ordem, Integer pagina, Integer tamanho) {
        List<ItemDaLista> todos = new java.util.ArrayList<>(listar(situacao, f));
        todos.sort(comparador(ordem));
        int tam = tamanho == null ? TAMANHO_DA_PAGINA : Math.max(1, Math.min(tamanho, TAMANHO_MAXIMO));
        long de = Math.min((long) Math.max(0, pagina == null ? 0 : pagina) * tam, todos.size());
        return new PaginaDeAtualizacoes(comDetalhes(todos.subList((int) de, (int) Math.min(de + tam, todos.size()))), todos.size(),
            todos.stream().map(ItemDaLista::responsavelId).filter(java.util.Objects::nonNull).distinct().limit(2).count() > 1);
    }

    private static java.util.Comparator<ItemDaLista> comparador(Ordem ordem) {
        java.util.Comparator<ItemDaLista> porNome = java.util.Comparator.<ItemDaLista, String>comparing(i -> Buscas.semAcento(i.nomeAluno()))
            .thenComparing(ItemDaLista::id);
        java.util.Comparator<ItemDaLista> porData = crescente(ItemDaLista::dataAtualizacao).thenComparing(porNome);
        return switch (ordem) {
            case null -> porData;
            case ENVIO -> crescente(ItemDaLista::enviadaEm).thenComparing(porData);
            case FIM_DA_PASTA -> crescente(ItemDaLista::fimDaPasta).thenComparing(porNome);
            case NOME -> porNome;
        };
    }
    private static <T extends Comparable<? super T>> java.util.Comparator<ItemDaLista> crescente(java.util.function.Function<ItemDaLista, T> campo) {
        return java.util.Comparator.comparing(campo, java.util.Comparator.nullsLast(java.util.Comparator.naturalOrder()));
    }

    /**
     * Só a página ganha o que a linha mostra além da contagem (envio, início da pasta e os pontos descritos): poucas leituras por
     * lote (as ocorrências, as pastas, os fatos e as versões distintas), nunca a lista inteira. Contagens e abas não mudam.
     */
    private List<ItemDaLista> comDetalhes(List<ItemDaLista> itens) {
        List<UUID> ids = itens.stream().map(ItemDaLista::id).filter(java.util.Objects::nonNull).toList();
        Map<UUID, Atualizacao> porId = new java.util.HashMap<>();
        atualizacoes.findAllById(ids).forEach(a -> porId.put(a.getId(), a));
        Map<UUID, LocalDate> inicios = new java.util.HashMap<>();
        pastas.findAllById(itens.stream().map(ItemDaLista::pastaId).distinct().toList()).forEach(p -> inicios.put(p.getId(), p.getInicio()));
        var fatos = atencao.dasAtualizacoes(porId.values().stream().filter(AtualizacaoService::enviada).map(Atualizacao::getId).toList());
        Map<UUID, Map<String, String>> rotulos = new java.util.HashMap<>();
        Map<UUID, Long> dias = diasComTreinoDaPagina(itens, porId, inicios);
        return itens.stream().map(i -> {
            Atualizacao a = i.id() == null ? null : porId.get(i.id());
            List<AvaliadorDeAtencao.Fato> doItem = a == null || fatos == null || !enviada(a) ? null : fatos.get(a.getId());
            List<PontoDaLista> pontos = doItem == null ? null : pontosDaLinha(doItem,
                    a.getQuestionarioVersaoId() == null ? Map.of() : rotulos.computeIfAbsent(a.getQuestionarioVersaoId(), this::rotulosDaVersao));
            return i.comDetalhes(a == null ? null : a.getEnviadaEm(), inicios.get(i.pastaId()), pontos, i.id() == null ? null : dias.get(i.id()));
        }).toList();
    }

    /**
     * Dias com treino de cada ocorrência enviada da página, na mesma janela do detalhe (D9, {@code inicioDaJanela}) e numa leitura só
     * (sem N+1). Só as enviadas: antes do envio não há período a contar, e a lista nunca mostra um 0 inventado (o campo vai nulo).
     */
    private Map<UUID, Long> diasComTreinoDaPagina(List<ItemDaLista> itens, Map<UUID, Atualizacao> porId, Map<UUID, LocalDate> inicios) {
        List<ResumoPeriodoService.Janela> janelas = itens.stream()
            .filter(i -> i.id() != null && i.alunoId() != null && i.dataAtualizacao() != null && porId.get(i.id()) != null && enviada(porId.get(i.id())))
            .map(i -> {
                LocalDate inicio = inicios.get(i.pastaId());
                LocalDate de = i.tipo() == null ? inicio : OcorrenciasDaPasta.inicioDaJanela(inicio, i.tipo(), i.semanas(), i.dataAtualizacao());
                return new ResumoPeriodoService.Janela(i.id(), i.alunoId(), de, i.dataAtualizacao());
            }).filter(j -> j.de() != null).toList();
        return resumos.diasComTreino(janelas);
    }

    /** Rótulo de cada pergunta da versão (o curto, senão o completo), na ordem do questionário. */
    private Map<String, String> rotulosDaVersao(UUID versaoId) {
        Map<String, String> rotulos = new LinkedHashMap<>();
        for (JsonNode secao : json.readTree(questionarios.fixa(versaoId).conteudo()).path("secoes")) {
            for (JsonNode p : secao.path("perguntas")) {
                String curto = p.path("rotuloCurto").asString("").strip();
                String rotulo = curto.isEmpty() ? p.path("rotulo").asString("").strip() : curto;
                rotulos.put(p.path("id").asString(""), rotulo.isEmpty() ? "Pergunta" : rotulo);
            }
        }
        return rotulos;
    }

    /** Os fatos na ordem do detalhe ({@code dominio/pontosDeAtencao.ts}): perguntas da versão, de fora dela, dias com treino, peso. */
    static List<PontoDaLista> pontosDaLinha(List<AvaliadorDeAtencao.Fato> fatos, Map<String, String> rotulos) {
        List<String> ordem = new java.util.ArrayList<>(rotulos.keySet());
        java.util.function.ToIntFunction<AvaliadorDeAtencao.Fato> grupo = f -> "POUCOS_TREINOS".equals(f.tipo()) ? 2
                : "PESO_MUDOU".equals(f.tipo()) ? 3 : f.perguntaId() != null && rotulos.containsKey(f.perguntaId()) ? 0 : 1;
        List<String> tipos = java.util.Arrays.stream(br.com.treinos.api.atencao.TipoDeRegra.values()).map(Enum::name).toList();
        java.util.function.ToIntFunction<AvaliadorDeAtencao.Fato> tipo = f -> tipos.contains(f.tipo()) ? tipos.indexOf(f.tipo()) : Integer.MAX_VALUE;
        return fatos.stream().sorted(java.util.Comparator.comparingInt(grupo)
                .thenComparingInt(f -> f.perguntaId() == null ? 0 : Math.max(0, ordem.indexOf(f.perguntaId())))
                .thenComparingInt(tipo))
            .map(f -> new PontoDaLista(f.tipo(), f.perguntaId(), f.perguntaId() == null ? null : rotulos.get(f.perguntaId()),
                    f.limiteVigente(), f.valorObservado())).toList();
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
        // Aluno de pasta sem ocorrência (sem itens) só conta como "com pasta vigente"; não entra nas abas.
        List<LinhaAtualizacao> todas = new java.util.ArrayList<>(vigentes.stream()
                .filter(l -> l.temOcorrencia() && !"ENVIADA".equals(l.estado())).toList());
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
    /** Enviada: a versão fixada no envio. Aberta: a vigente (o do item, depois o do aluno, depois o padrão), resolvida na hora. */
    private QuestionarioResolver.Resolvida modelo(PastaPlano pasta, Atualizacao a) {
        if (a.getQuestionarioVersaoId() != null) return questionarios.fixa(a.getQuestionarioVersaoId());
        var aluno = alunos.findById(pasta.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        AtualizacaoItem item = item(a);
        return questionarios.vigente(item == null ? null : item.getQuestionarioId(), aluno.getQuestionarioId());
    }
    private AtualizacaoItem item(Atualizacao a) { return itens.findById(a.getItemId()).orElse(null); }
    /** Janela dos dias com treino da ocorrência (D9): semanas ou mês do item; FIM e DATA, a pasta inteira. */
    private static LocalDate inicioDaJanela(PastaPlano pasta, AtualizacaoItem item, LocalDate data) {
        return item == null ? pasta.getInicio() : OcorrenciasDaPasta.inicioDaJanela(pasta.getInicio(), item.getTipo(), item.getSemanas(), data);
    }
    /**
     * A ocorrência do pedido do aluno, ou nula: pelo id (só a dele) ou, no corpo antigo, a principal da pasta pedida, a mesma
     * que o aluno vê (D15). Pasta que não é dele (ou de outra consultoria) = 404; pasta sem ocorrência, ou sem nenhum dos dois
     * ids, nula (vira 409 {@code ATUALIZACAO_NAO_ATUAL}, como a pasta que não é mais a vigente, em {@link #exigirAtual}).
     */
    private Atualizacao ocorrenciaDoPedido(UUID alunoId, UUID atualizacaoId, UUID pastaId) {
        if (atualizacaoId != null) return atualizacoes.findById(atualizacaoId).filter(a -> a.getAlunoId().equals(alunoId)).orElse(null);
        if (pastaId == null) return null;
        Exigir.existe(pastas.findById(pastaId).filter(p -> p.getAlunoId().equals(alunoId)),
                () -> new NaoEncontradoException("Atualização não encontrada."));
        return principalDoAluno(LocalDate.now(Fuso.BRASILIA), linhasDoAluno(pastaId, alunoId));
    }
    private List<Atualizacao> linhasDoAluno(UUID pastaId, UUID alunoId) {
        return atualizacoes.findByPastaIdOrderByDataAtualizacaoAscIdAsc(pastaId).stream().filter(a -> a.getAlunoId().equals(alunoId)).toList();
    }
    /** Até quanto depois do envio um corpo antigo igual ainda é tratado como reenvio (ver {@link #reenvioDoCorpoAntigo}). */
    private static final java.time.Duration JANELA_DO_REENVIO_ANTIGO = java.time.Duration.ofMinutes(10);
    /**
     * O corpo antigo não diz qual ocorrência é: depois de um envio cuja resposta se perdeu, a principal já é a seguinte, e repetir
     * o toque gravaria as mesmas respostas nela. Por isso, a enviada mais recente da pasta, há até 10 minutos, na mesma versão e
     * com as mesmas respostas (depois da limpeza do validador) é o reenvio (200 sem gravar). shortcut: a janela pode engolir um
     * envio legítimo: com duas ocorrências vencidas (duas semanais, A e B) e respostas idênticas em menos de 10 min, o envio de B
     * vira 200 sem gravar, B segue ABERTA e só passa a aceitar o mesmo corpo depois dos 10 min; a falha é segura (nunca grava as
     * respostas de A em B). Também, resposta que o validador reescreve conforme a data (nome dos itens do plano) não casa e segue
     * como envio novo. Quando trocar: quando o app antigo sumir (depois da OTA com o {@code atualizacaoId}), remover o corpo legado.
     */
    private Atualizacao reenvioDoCorpoAntigo(UUID alunoId, EnviarRequest r) {
        if (r.atualizacaoId() != null || r.pastaId() == null) return null;
        Instant desde = Instant.now().minus(JANELA_DO_REENVIO_ANTIGO);
        Atualizacao ultima = linhasDoAluno(r.pastaId(), alunoId).stream()
                .filter(a -> a.getEnviadaEm() != null && a.getEnviadaEm().isAfter(desde))
                .max(java.util.Comparator.comparing(Atualizacao::getEnviadaEm)).orElse(null);
        if (ultima == null || !r.questionarioVersaoId().equals(ultima.getQuestionarioVersaoId())) return null;
        PastaPlano pasta = pastas.findById(r.pastaId()).orElse(null);
        if (pasta == null) return null;
        try {
            JsonNode limpas = validador.validar(json.readTree(questionarios.fixa(ultima.getQuestionarioVersaoId()).conteudo()),
                    r.respostas(), fotos.ligadas(), "ATUALIZACAO_INVALIDA", LocalDate.now(Fuso.BRASILIA),
                    itensDoPlano.da(alunoId, pasta, ultima.getDataAtualizacao()));
            return json.readTree(json.writeValueAsString(limpas)).equals(json.readTree(ultima.getRespostas())) ? ultima : null;
        } catch (ValidacaoException outraResposta) {
            return null; // não é o reenvio; o fluxo normal valida de novo e devolve o erro certo
        }
    }
    /**
     * A linha foi lida antes da trava da pasta; um envio, aviso ou {@code sincronizar} simultâneo pode tê-la mudado ou apagado.
     * Sai do contexto e é lida de novo do banco (apagada = nula, que vira 409).
     */
    private Atualizacao releDepoisDaTrava(Atualizacao alvo) {
        if (alvo == null) return null;
        entityManager.detach(alvo);
        return atualizacoes.findById(alvo.getId()).orElse(null);
    }
    private Atualizacao buscar(UUID id) { return atualizacoes.findById(id).orElseThrow(() -> new NaoEncontradoException("Atualização não encontrada.")); }
    private void exigirAluno(UUID id) { Exigir.existe(alunos.findById(id), () -> new NaoEncontradoException("Aluno não encontrado.")); }
    /** Só uma ocorrência da pasta vigente aceita escrita; de outra pasta, de outro aluno ou apagada pelo sincronizar, 409. */
    private static Atualizacao exigirAtual(PastaPlano pasta, Atualizacao alvo) {
        if (alvo == null || !pasta.getId().equals(alvo.getPastaId()))
            throw new ConflictException("Esta atualização não é mais a atual. Recarregue.", "ATUALIZACAO_NAO_ATUAL");
        return alvo;
    }
    private static void exigirNaoEnviada(Atualizacao a) {
        if (!"ABERTA".equals(a.getEstado())) throw new ConflictException("Esta atualização já foi enviada.", "ATUALIZACAO_JA_ENVIADA");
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
    private static boolean enviada(Atualizacao a) { return !"ABERTA".equals(a.getEstado()); }
    /** Lê os pontos da atualização enviada; nada (nem leitura) com a chave desligada ou antes do envio. */
    private Detalhe detalhe(PastaPlano pasta, Atualizacao a) {
        var pontos = enviada(a) ? atencao.dasAtualizacoes(List.of(a.getId())) : null;
        return detalhe(pasta, a, pontos == null ? null : pontos.get(a.getId()));
    }
    private Detalhe detalhe(PastaPlano pasta, Atualizacao a, List<AvaliadorDeAtencao.Fato> pontos) {
        LocalDate data = a.getDataAtualizacao();
        var regras = RegrasAtualizacao.calcular(LocalDate.now(Fuso.BRASILIA),data,a.getAtrasoAte(),a.getEstado());
        var modelo = modelo(pasta, a);
        var aluno = alunos.findById(pasta.getAlunoId()).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        String autor=a.getFeedbackPor()==null ? null : usuarios.findById(a.getFeedbackPor())
                .filter(u -> u.getConsultoriaId().equals(aluno.getConsultoriaId())).map(br.com.treinos.api.auth.Usuario::getNome).orElse(null);
        var feedback = a.getFeedbackEm() == null ? null : new Feedback(a.getFeedback(),a.getFeedbackEm(),a.getFeedbackEditadoEm(),a.getFeedbackVistoEm() == null,autor);
        AtualizacaoItem item = item(a);
        return new Detalhe(a.getId(),pasta.getId(),aluno.getId(),aluno.getNome(),data,regras.fase(),regras.diasParaData(),regras.diasDeAtraso(),
            a.getAtrasoAte(),a.getAtrasoMotivo(),modelo.numero(),modelo.versaoId(),modelo.nome(),json.readTree(modelo.conteudo()),
            json.readTree(a.getRespostas()),a.getEnviadaEm(),feedback,a.getVersao(),resumos.calcular(aluno.getId(),inicioDaJanela(pasta, item, data),data),pontos,
            a.getItemId(), item == null ? null : item.getTipo(), item == null ? null : item.getSemanas(), a.getSequencia(), modelo.questionarioId(), null);
    }
}
