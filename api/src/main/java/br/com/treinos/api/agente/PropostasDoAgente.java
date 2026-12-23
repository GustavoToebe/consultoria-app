package br.com.treinos.api.agente;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.AgenteDtos.AcaoProposta;
import br.com.treinos.api.agente.AgenteDtos.Requisicao;
import br.com.treinos.api.agente.AgenteProposta.Situacao;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.MotivoDoAcessoDesativado;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.dieta.PlanoDietaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pagamentos.CobrancaParaOAssistente;
import br.com.treinos.api.pagamentos.FormaDePagamento;
import br.com.treinos.api.planos.PlanoBase;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Ações sensíveis (dinheiro, exclusão, acesso) que o assistente propõe e a pessoa confirma duas vezes
 * (docs/planos/assistente-acoes-sensiveis.md). O modelo só escolhe a ação e o aluno: título, alvo e efeito saem do banco a cada leitura,
 * com a permissão de agora. Quem executa é a rota comum, liberada por {@link ExecucaoDaProposta}. Cada passo é uma transação curta com o
 * evento de auditoria dele; os resumos são fixos, sem valor nem data.
 */
@Service
public class PropostasDoAgente {

    static final Duration VALIDADE = Duration.ofMinutes(15);
    /** O mesmo texto para nenhuma, várias ou não ajustável: o modelo não fica sabendo da situação de pagamento. */
    static final String SEM_COBRANCA_UNICA =
            "Não achei uma cobrança única para esta ação. Peça o mês do vencimento ou oriente a fazer no Financeiro.";
    static final String SEM_ACESSO_A_MUDAR = "Não dá para preparar esta ação para este aluno. Oriente a conferir Acesso ao app, na ficha.";
    static final String SEM_PEDIDO = "Só mostro este cartão quando o treinador pede, nas palavras dele, a ação e o aluno (pelo nome, completo "
            + "se houver mais de um parecido). Peça isso a ele.";
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final String QUITOU = "Sem outra cobrança vencida, uma pausa de acesso por atraso sai sozinha.";
    private static final Set<Situacao> ABERTAS = Set.of(Situacao.PROPOSTA, Situacao.CONFIRMADA, Situacao.LIBERADA);

    /** O alvo como está agora; {@code vale}: a ação ainda cabe nele. */
    private record Alvo(String nomeDoAluno, String texto, Long versao, boolean vale) {
    }

    private final AgentePropostaRepository propostas;
    private final CobrancaParaOAssistente cobrancas;
    private final PlanoTreinoRepository treinos;
    private final PlanoDietaRepository dietas;
    private final AlunoRepository alunos;
    private final AlunosDoEscopo escopo;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    public PropostasDoAgente(AgentePropostaRepository propostas, CobrancaParaOAssistente cobrancas, PlanoTreinoRepository treinos,
                             PlanoDietaRepository dietas, AlunoRepository alunos, AlunosDoEscopo escopo, Auditoria auditoria,
                             PlatformTransactionManager transacoes) {
        this.propostas = propostas;
        this.cobrancas = cobrancas;
        this.treinos = treinos;
        this.dietas = dietas;
        this.alunos = alunos;
        this.escopo = escopo;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** A pessoa de agora pode propor e confirmar esta ação? Sessão de suporte da Central, nunca. */
    public boolean pode(AcaoSensivel acao) {
        return !AgenteSessao.usuario().suporte() && AcessoAtual.pode("AGENTE_USAR")
                && acao.permissoes().stream().allMatch(AcessoAtual::pode)
                && (acao.area() != AcaoSensivel.Area.DINHEIRO || cobrancas.ligado());
    }

    // ---- proposta (chamada pelas ferramentas) ----

    /** Cria o cartão; nada do sistema muda. As recusas têm texto fixo (vão ao modelo). A faixa da data quem confere é a ferramenta. */
    public void propor(ContextoDoAgente ctx, AcaoSensivel acao, UUID alunoId, UUID planoId, YearMonth mesDoVencimento, LocalDate data,
                       FormaDePagamento forma) {
        if (!pode(acao)) throw new AccessDeniedException("Sem permissão.");
        if (ctx.propostaId() != null) {
            throw new ErroDaFerramenta("Só uma ação destas por mensagem. O primeiro cartão já está na conversa; peça a próxima depois dele.");
        }
        escopo.exigir(alunoId);
        UUID id = transacao.execute(t -> {
            Aluno aluno = alunos.findById(alunoId).filter(a -> !a.isAnonimizado())
                    .orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
            conferirPedido(ctx, acao, aluno, mesDoVencimento, data, forma);
            Instant agora = Instant.now();
            UUID alvoId = alvoDaProposta(acao, alunoId, planoId, mesDoVencimento, data);
            var p = propostas.saveAndFlush(new AgenteProposta(ctx.mensagemId(), AgenteSessao.usuario().usuarioId(), alunoId, acao, alvoId,
                    data, forma, agora, agora.plus(VALIDADE)));
            auditar("AGENTE_ACAO_PROPOSTA", p, "Mostrou o cartão de confirmação");
            return p.getId();
        });
        ctx.propostaId(id);
    }

    private void conferirPedido(ContextoDoAgente ctx, AcaoSensivel acao, Aluno aluno, YearMonth mes, LocalDate data,
                                FormaDePagamento forma) {
        var pedido = new PedidoDaPessoa(ctx.ultimasMensagensDaPessoa());
        boolean citado = aluno.getId().equals(ctx.alunoContextoId()) || pedido.citou(aluno.getNome(), alunos.nomesDosOutros(aluno.getId()));
        if (!citado || !pedido.pediu(acao)) throw new ErroDaFerramenta(SEM_PEDIDO);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        if (data != null && !pedido.disse(data, hoje)) {
            throw new ErroDaFerramenta("A data precisa ser a que o treinador escreveu. Pergunte a data (dia e mês).");
        }
        if (mes != null && !pedido.disse(mes, hoje, aluno.getNome())) {
            throw new ErroDaFerramenta(
                    "O mês da cobrança precisa ser o que o treinador escreveu. Se ele não disse, não informe o mês; se precisar, pergunte.");
        }
        if (forma != null && !pedido.disse(forma)) {
            throw new ErroDaFerramenta(
                    "A forma do pagamento precisa ser a que o treinador escreveu. Pergunte se foi dinheiro, Pix, transferência ou outra.");
        }
    }

    private UUID alvoDaProposta(AcaoSensivel acao, UUID alunoId, UUID planoId, YearMonth mes, LocalDate data) {
        return switch (acao) {
            case COBRANCA_VENCIMENTO -> cobrancas.unicaAberta(alunoId, mes)
                    .filter(c -> c.podeMudarVencimento() && !data.equals(c.vencimento()))
                    .map(CobrancaParaOAssistente.Alvo::id).orElseThrow(() -> new ErroDaFerramenta(SEM_COBRANCA_UNICA));
            case COBRANCA_PAGAMENTO -> cobrancas.unicaAberta(alunoId, mes)
                    .map(CobrancaParaOAssistente.Alvo::id).orElseThrow(() -> new ErroDaFerramenta(SEM_COBRANCA_UNICA));
            case TREINO_EXCLUIR, DIETA_EXCLUIR -> ler(acao, alunoId, planoId).filter(Alvo::vale).map(a -> planoId)
                    .orElseThrow(() -> new ErroDaFerramenta("Só dá para excluir por aqui um plano deste aluno que nunca foi publicado."));
            case ACESSO_DESATIVAR, ACESSO_REATIVAR -> ler(acao, alunoId, alunoId).filter(Alvo::vale).map(a -> alunoId)
                    .orElseThrow(() -> new ErroDaFerramenta(SEM_ACESSO_A_MUDAR));
        };
    }

    // ---- leitura ----

    public AcaoProposta ver(UUID id) {
        return transacao.execute(t -> visao(exigir(id)));
    }

    /** As propostas de cada mensagem. Quem chama já conferiu que as mensagens são de uma conversa da pessoa. */
    public Map<UUID, List<AcaoProposta>> dasMensagens(Collection<UUID> mensagemIds) {
        return transacao.execute(t -> propostas.findByMensagemIdIn(mensagemIds).stream()
                .collect(Collectors.groupingBy(AgenteProposta::getMensagemId, Collectors.mapping(this::visao, Collectors.toList()))));
    }

    /** Só do dono; de outra pessoa, de outra consultoria ou inexistente é o mesmo 404. */
    private AgenteProposta exigir(UUID id) {
        return daPessoa(id).orElseThrow(() -> new NaoEncontradoException("Proposta não encontrada."));
    }

    private Optional<AgenteProposta> daPessoa(UUID id) {
        var eu = AgenteSessao.usuario();
        return eu.suporte() ? Optional.empty() : propostas.findById(id).filter(p -> p.getUsuarioId().equals(eu.usuarioId()));
    }

    /** Sem a permissão de agora (ou fora de "só os próprios alunos") o alvo e o efeito saem vazios. */
    private AcaoProposta visao(AgenteProposta p) {
        AcaoSensivel acao = p.getAcao();
        Optional<Alvo> alvo = pode(acao) && escopo.alcancaTodos(List.of(p.getAlunoId()))
                ? ler(acao, p.getAlunoId(), p.getAlvoId()) : Optional.empty();
        return new AcaoProposta(p.getId(), acao.name(), acao.area().name(), p.getAlunoId(), acao.titulo(),
                alvo.map(Alvo::texto).orElse(null), alvo.map(a -> efeito(p, a)).orElse(List.of()), acao.exigeNome(),
                p.situacaoEm(Instant.now()).name(), p.getExpiraEm());
    }

    private Optional<Alvo> ler(AcaoSensivel acao, UUID alunoId, UUID alvoId) {
        Aluno aluno = alunos.findById(alunoId).filter(a -> !a.isAnonimizado()).orElse(null);
        if (aluno == null) return Optional.empty();
        return switch (acao) {
            case COBRANCA_VENCIMENTO, COBRANCA_PAGAMENTO -> cobrancas.ler(alvoId).filter(c -> c.alunoId().equals(alunoId))
                    .map(c -> new Alvo(aluno.getNome(),
                            aluno.getNome() + " · cobrança " + c.rotulo() + " · vencimento " + DIA.format(c.vencimento()),
                            c.versao(), acao == AcaoSensivel.COBRANCA_VENCIMENTO ? c.podeMudarVencimento() : c.aberta()));
            case TREINO_EXCLUIR -> treinos.findById(alvoId).filter(p -> alunoId.equals(p.getAlunoId())).map(p -> plano(aluno, "treino", p));
            case DIETA_EXCLUIR -> dietas.findById(alvoId).filter(p -> alunoId.equals(p.getAlunoId())).map(p -> plano(aluno, "dieta", p));
            case ACESSO_DESATIVAR, ACESSO_REATIVAR ->
                    Optional.of(new Alvo(aluno.getNome(), aluno.getNome(), versaoDoAcesso(aluno.getAcessoDesativadoMotivo()),
                            cabeNoAcesso(acao, aluno)));
        };
    }

    private static Alvo plano(Aluno aluno, String tipo, PlanoBase p) {
        return new Alvo(aluno.getNome(), aluno.getNome() + " · " + tipo + " \"" + p.getTitulo() + "\"", p.getVersao(),
                !p.isArquivado() && p.getVersaoPublicada() == 0);
    }

    /** O que a rota aceitaria mudar. A pausa por atraso é do Financeiro: sem a permissão, a recusa é a mesma de qualquer outro motivo. */
    private static boolean cabeNoAcesso(AcaoSensivel acao, Aluno a) {
        MotivoDoAcessoDesativado motivo = a.getAcessoDesativadoMotivo();
        if (motivo == MotivoDoAcessoDesativado.ATRASO && !AcessoAtual.pode("FINANCEIRO_ALTERAR")) return false;
        if (acao == AcaoSensivel.ACESSO_DESATIVAR) return a.getUsuarioId() != null && motivo != MotivoDoAcessoDesativado.MANUAL;
        return motivo != null && a.isAtivo();
    }

    /** O acesso não tem versão: o que não pode mudar entre o que a pessoa viu e a execução é o motivo da desativação. */
    private static long versaoDoAcesso(MotivoDoAcessoDesativado motivo) {
        return motivo == null ? 0 : switch (motivo) {
            case MANUAL -> 1;
            case ATRASO -> 2;
        };
    }

    private static List<String> efeito(AgenteProposta p, Alvo alvo) {
        List<String> linhas = efeitoDaAcao(p);
        // A pausa só é citada a quem pode tirá-la: sem o Financeiro o cartão não revela atraso.
        if (p.getAcao().area() != AcaoSensivel.Area.PERMISSOES || alvo.versao() != versaoDoAcesso(MotivoDoAcessoDesativado.ATRASO)
                || !AcessoAtual.pode("FINANCEIRO_ALTERAR")) {
            return linhas;
        }
        return Stream.concat(Stream.of(p.getAcao() == AcaoSensivel.ACESSO_REATIVAR
                ? "O acesso está pausado por atraso: reativar também tira essa pausa."
                : "O acesso está pausado por atraso: a pausa vira desativação, e só \"Reativar acesso\" libera."), linhas.stream()).toList();
    }

    private static List<String> efeitoDaAcao(AgenteProposta p) {
        return switch (p.getAcao()) {
            case COBRANCA_VENCIMENTO -> List.of("Novo vencimento: " + DIA.format(p.getData()) + ".",
                    "O link de pagamento atual deixa de valer; gere outro se precisar.",
                    "Os lembretes pendentes são refeitos pela data nova.", QUITOU);
            case COBRANCA_PAGAMENTO -> List.of("Pagamento em " + DIA.format(p.getData()) + ", por " + nome(p.getForma()) + ".",
                    "A cobrança passa a constar como paga. É só o registro: nenhum dinheiro é movido.",
                    "Se for a parcela única do plano comercial, a contratação é encerrada.", QUITOU);
            case TREINO_EXCLUIR, DIETA_EXCLUIR -> List.of("O plano sai da ficha e não há como trazê-lo de volta pela tela.",
                    "O aluno nunca o viu: ele não foi publicado.");
            case ACESSO_DESATIVAR -> List.of("O aluno sai do app agora e não entra de novo até alguém reativar.",
                    "Nada é apagado: planos, registros e cobranças ficam.");
            case ACESSO_REATIVAR -> List.of("O aluno volta a usar o app com o e-mail e a senha que já tinha.");
        };
    }

    private static String nome(FormaDePagamento forma) {
        return switch (forma) {
            case DINHEIRO -> "dinheiro";
            case PIX_DIRETO -> "Pix direto";
            case TRANSFERENCIA -> "transferência";
            default -> "outra forma";
        };
    }

    // ---- confirmações ----

    /** Primeira confirmação: relê o alvo e guarda a versão que a pessoa está vendo. Pode repetir até a segunda (o alvo pode ter mudado). */
    public AcaoProposta confirmar(UUID id) {
        AgenteProposta p = exigir(id);
        Set<Situacao> de = Set.of(Situacao.PROPOSTA, Situacao.CONFIRMADA);
        exigirSituacao(p, de);
        Alvo alvo = alvoQueVale(p);
        transacao.executeWithoutResult(t -> {
            avancar(p, de, Situacao.CONFIRMADA, alvo.versao());
            auditar("AGENTE_ACAO_CONFIRMADA", p, "Fez a primeira confirmação");
        });
        return ver(id);
    }

    /** Segunda confirmação: só com o alvo igual ao da primeira. Devolve a requisição que o app faz UMA vez, na rota comum. */
    public Requisicao reconfirmar(UUID id, String nomeDigitado) {
        AgenteProposta p = exigir(id);
        exigirSituacao(p, Set.of(Situacao.CONFIRMADA));
        Alvo alvo = alvoQueVale(p);
        if (!Objects.equals(alvo.versao(), p.getVersaoVista())) throw mudou();
        if (p.getAcao().exigeNome() && (nomeDigitado == null
                || !Buscas.semAcento(alvo.nomeDoAluno().strip()).equals(Buscas.semAcento(nomeDigitado.strip())))) {
            throw new ValidacaoException("O nome digitado não é o do aluno.", "NOME_NAO_CONFERE",
                    List.of(new ApiError.FieldError("nomeDigitado", "Digite o nome do aluno como aparece no cartão.")));
        }
        transacao.executeWithoutResult(t -> {
            avancar(p, Set.of(Situacao.CONFIRMADA), Situacao.LIBERADA, alvo.versao());
            auditar("AGENTE_ACAO_RECONFIRMADA", p, "Fez a segunda confirmação");
        });
        return requisicao(p, alvo.versao());
    }

    public AcaoProposta recusar(UUID id) {
        AgenteProposta p = exigir(id);
        exigirSituacao(p, ABERTAS);
        transacao.executeWithoutResult(t -> {
            if (propostas.encerrar(id, p.getUsuarioId(), ABERTAS, Situacao.RECUSADA) == 0) throw jaUsada();
            auditar("AGENTE_ACAO_RECUSADA", p, "Recusou o cartão");
        });
        return ver(id);
    }

    private static Requisicao requisicao(AgenteProposta p, Long versao) {
        String metodo = p.getAcao().metodo();
        String caminho = p.getAcao().caminho(p.getAlvoId());
        return switch (p.getAcao()) {
            case COBRANCA_VENCIMENTO -> new Requisicao(metodo, caminho, Map.of("vencimento", p.getData(), "versao", versao));
            case COBRANCA_PAGAMENTO -> new Requisicao(metodo, caminho, Map.of("data", p.getData(), "forma", p.getForma(), "versao", versao));
            case TREINO_EXCLUIR, DIETA_EXCLUIR -> new Requisicao(metodo, caminho + "?versao=" + versao, null);
            case ACESSO_DESATIVAR, ACESSO_REATIVAR -> new Requisicao(metodo, caminho, null);
        };
    }

    /**
     * Permissão, alcance e alvo relidos do banco. O que deixou de valer encerra a proposta e fica no log, antes da recusa: 403 sem a
     * permissão, 404 fora de "só os próprios alunos", 409 com o alvo mudado (paga, publicada, já desativado).
     */
    private Alvo alvoQueVale(AgenteProposta p) {
        if (!pode(p.getAcao())) {
            naoExecutada(p);
            throw new AccessDeniedException("Seu perfil não permite esta ação.");
        }
        if (!escopo.alcancaTodos(List.of(p.getAlunoId()))) {
            naoExecutada(p);
            throw new NaoEncontradoException("Proposta não encontrada.");
        }
        Optional<Alvo> alvo = transacao.execute(t -> ler(p.getAcao(), p.getAlunoId(), p.getAlvoId()).filter(Alvo::vale));
        if (alvo.isEmpty()) {
            naoExecutada(p);
            throw mudou();
        }
        return alvo.get();
    }

    private void naoExecutada(AgenteProposta p) {
        transacao.executeWithoutResult(t -> {
            if (propostas.encerrar(p.getId(), p.getUsuarioId(), ABERTAS, Situacao.FALHOU) == 1) auditarNaoExecutada(p);
        });
    }

    private void avancar(AgenteProposta p, Set<Situacao> de, Situacao para, Long versaoVista) {
        if (propostas.avancar(p.getId(), p.getUsuarioId(), de, para, versaoVista, Instant.now()) == 0) throw jaUsada();
    }

    private static void exigirSituacao(AgenteProposta p, Set<Situacao> aceitas) {
        Situacao s = p.situacaoEm(Instant.now());
        if (aceitas.contains(s)) return;
        throw switch (s) {
            case EXPIRADA -> new ConflictException("Esta confirmação venceu. Peça de novo ao assistente.", "PROPOSTA_EXPIRADA");
            case PROPOSTA, CONFIRMADA -> new ConflictException("Faça as duas confirmações, na ordem.", "PROPOSTA_FORA_DE_ORDEM");
            default -> jaUsada();
        };
    }

    private static ConflictException jaUsada() {
        return new ConflictException("Esta confirmação já foi usada. Confira na tela e, se precisar, peça de novo.", "PROPOSTA_JA_USADA");
    }

    private static ConflictException mudou() {
        return new ConflictException("Isto mudou depois do cartão. Confira a situação atual antes de confirmar.", "CONFLITO_EDICAO");
    }

    // ---- execução (só o ExecucaoDaProposta chama) ----

    /**
     * Reserva a execução da proposta liberada para ESTA requisição (mesma pessoa, método, caminho e, na exclusão, a versão confirmada).
     * Qualquer outra coisa é 409 e a rota não roda. Duas ao mesmo tempo: o {@code UPDATE} condicional deixa passar uma.
     */
    AgenteProposta iniciar(String cabecalho, String metodo, String caminho, String versaoNoEndereco) {
        AgenteProposta p = idDe(cabecalho).flatMap(this::daPessoa).filter(x -> x.getAcao().metodo().equals(metodo)
                        && x.getAcao().caminho(x.getAlvoId()).equals(caminho)
                        && (x.getAcao().area() != AcaoSensivel.Area.EXCLUSAO || String.valueOf(x.getVersaoVista()).equals(versaoNoEndereco)))
                .orElseThrow(() -> new ConflictException("Esta confirmação não vale para esta ação. Nada foi feito.", "PROPOSTA_INVALIDA"));
        exigirSituacao(p, Set.of(Situacao.LIBERADA));
        // A rota do acesso não recebe versão: o motivo confirmado é conferido aqui.
        // shortcut: uma pausa criada entre esta leitura e a rota ainda passa; se acontecer, levar o motivo para o service.
        if (p.getAcao().area() == AcaoSensivel.Area.PERMISSOES && !Objects.equals(p.getVersaoVista(),
                transacao.execute(t -> ler(p.getAcao(), p.getAlunoId(), p.getAlvoId()).map(Alvo::versao).orElse(null)))) {
            naoExecutada(p);
            throw mudou();
        }
        transacao.executeWithoutResult(t -> avancar(p, Set.of(Situacao.LIBERADA), Situacao.EXECUTANDO, p.getVersaoVista()));
        return p;
    }

    void concluir(AgenteProposta p, boolean deuCerto) {
        transacao.executeWithoutResult(t -> {
            int mudou = propostas.encerrar(p.getId(), p.getUsuarioId(), Set.of(Situacao.EXECUTANDO),
                    deuCerto ? Situacao.EXECUTADA : Situacao.FALHOU);
            if (mudou == 1 && !deuCerto) auditarNaoExecutada(p);
        });
    }

    private static Optional<UUID> idDe(String cabecalho) {
        try {
            return Optional.of(UUID.fromString(cabecalho));
        } catch (IllegalArgumentException malformado) {
            return Optional.empty();
        }
    }

    private void auditarNaoExecutada(AgenteProposta p) {
        auditar("AGENTE_ACAO_NAO_EXECUTADA", p, "A ação proposta pelo assistente não foi executada");
    }

    private void auditar(String evento, AgenteProposta p, String oQue) {
        auditoria.registrarEvento(evento, p.getAcao().entidade(), p.getAlvoId(), oQue + ": " + p.getAcao().titulo() + ".");
    }
}
