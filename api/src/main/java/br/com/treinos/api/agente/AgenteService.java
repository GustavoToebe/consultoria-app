package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.Alteracao;
import br.com.treinos.api.agente.AgenteDtos.AvaliarResposta;
import br.com.treinos.api.agente.AgenteDtos.Citacao;
import br.com.treinos.api.agente.AgenteDtos.ConversaDetalhe;
import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.AgenteDtos.Creditos;
import br.com.treinos.api.agente.AgenteDtos.MensagemDaConversa;
import br.com.treinos.api.agente.AgenteDtos.PropostaDoPlano;
import br.com.treinos.api.agente.AgenteDtos.RespostaDoAgente;
import br.com.treinos.api.agente.AcessoDaConversa.Proveniencia;
import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import br.com.treinos.api.agente.ferramentas.CatalogoDeFerramentas;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente.Citavel;
import br.com.treinos.api.agente.fontes.FontesDoAgente;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.SaudeNaIa;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.ViaAssistente;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.BooleanSupplier;
import java.util.regex.Pattern;

/**
 * Orquestra uma mensagem do treinador: suspensão, trava de uso, um turno por conversa e por pessoa, reserva do teto de créditos,
 * classificação do assunto ({@link ClassificadorDeAssunto}), laço modelo e
 * ferramentas (na thread da requisição, porque o tenant e a segurança são ThreadLocal), acerto do crédito e proveniência. O assistente consulta e, no
 * máximo, propõe uma alteração de rascunho ({@link PropostasDoAgente}), que só a pessoa aplica; permissão, carteira e aceite são relidos do
 * banco durante o turno ({@link AcessoDaConversa}); o texto do modelo é conferido antes de sair ({@link ValidadorDaResposta}). Não é {@code @Transactional}: nenhuma transação fica aberta durante a
 * chamada ao provedor; cada ferramenta e cada gravação tem a sua transação curta. Nada aqui vai a log (texto, plano e aluno são
 * dado sensível): só contagens e o nome da classe do erro. O envio com {@code pedidoId} repetido devolve a resposta já gravada; o
 * Parar é conferido antes de cada chamada; com o provedor em pausa ({@link DisjuntorDoProvedor}) nada é reservado.
 */
@Service
public class AgenteService {

    private static final Logger LOG = LoggerFactory.getLogger(AgenteService.class);
    private static final DateTimeFormatter HOJE = DateTimeFormatter.ofPattern("EEEE, dd/MM/yyyy", Locale.forLanguageTag("pt-BR"));
    static final String TEXTO_DA_FALHA = "Não consegui concluir agora. Tente de novo em instantes.";
    static final String TEXTO_DA_RECUSA = "Não posso ajudar com esse pedido.";
    static final String TEXTO_FORA = "Isso foge do que eu faço aqui. Posso ajudar com treino, dieta, seus alunos, a consultoria e o "
            + "uso do Overtraining.";
    static final String TEXTO_BLOQUEADA = "Não consegui montar a resposta de um jeito que eu possa mostrar. Pode perguntar de outra forma?";
    static final String TEXTO_BLOQUEADA_COM_PREVIA = "Preparei a prévia no cartão. Nada foi gravado: confira e aplique, ou recuse.";
    static final String TEXTO_NADA_GRAVADO = "Nada foi gravado nem publicado: eu só consulto e preparo prévias para você conferir.";
    // shortcut: valores fixos; viram configuração se o uso real pedir outro limite.
    static final int ABUSOS_PARA_SUSPENDER = 5;
    private static final Duration JANELA_DE_ABUSO = Duration.ofHours(24);
    static final String TEXTO_ULTIMO_AVISO = TEXTO_DA_RECUSA + " Se mais um pedido for recusado, o assistente fica suspenso para você "
            + "por 24 horas.";
    /** A referência do turno ({@code ref-1}) não diz nada à pessoa: sai da resposta, sozinha ou entre parênteses. */
    private static final Pattern REFERENCIA = Pattern.compile(
            "(?i)[ \\t]*(?:[(\\[`]\\s*ref-\\d+(?:\\s*,\\s*ref-\\d+)*\\s*[)\\]`]|\\bref-\\d+\\b)");
    /** "[3]", "[1, 2]": número de citação é o servidor que escreve. */
    private static final Pattern NUMERO_DE_CITACAO =
            Pattern.compile("[ \\t]*\\[\\s*\\d{1,3}(?:\\s*[,;]\\s*\\d{1,3})*\\s*]"); // "[8-12]" é faixa de repetições, fica
    /** Ferramentas por rodada: o resto recebe erro (todo tool_use precisa de um resultado) sem ser executado. */
    static final int FERRAMENTAS_MAXIMAS_POR_RODADA = 8;
    static final String TEXTO_SEM_SALDO = "Parei aqui: os créditos de IA da consultoria acabaram.";
    static final String TEXTO_ACESSO_MUDOU = "Seu acesso mudou enquanto eu respondia, então não vou entregar a resposta.";
    static final String TEXTO_TETO_DA_MENSAGEM = "Parei aqui: esta mensagem chegou ao limite de créditos. Peça em partes menores.";
    static final String TEXTO_FORCA_MENOR = " Uma força menor gasta menos.";
    /** Uma chamada no modelo da conversa, com folga (tudo ainda fora do cache): abaixo disso o Forte não começa. */
    private static final UsoDoProvedor UMA_CHAMADA = new UsoDoProvedor(0, 1_000, 0, 15_000);
    /** Teto de saída por rodada fora do Haiku: o raciocínio conta na saída e não se desliga. */
    private static final int TETO_DO_SONNET = 8_192;
    private static final int TETO_DO_OPUS = 16_000;
    static final String TEXTO_SEM_RESPOSTA = "Não consegui chegar a uma resposta. Pode reformular o pedido?";
    static final String TEXTO_SEM_PROPOSTA = "Não consegui preparar a proposta e nada foi alterado. Peça de novo.";
    static final String TEXTO_PARADA = "Você parou.";

    private final AgenteProperties propriedades;
    private final ProvedorDoAgente provedor;
    private final CreditosDoAgente creditos;
    private final CatalogoDeFerramentas catalogo;
    private final ConversasDoAgente conversas;
    private final MemoriaDoAgente memoria;
    private final RascunhosDoAgente rascunhos;
    private final PropostasDoAgente propostas;
    private final AcessoDaConversa acesso;
    private final LimiteTentativas limite;
    private final AlunoService alunos;
    private final AlunoRepository cadastro;
    private final SaudeNaIa saudeNaIa;
    private final AlunosDoEscopo escopo;
    private final JsonMapper json;
    private final ClassificadorDeAssunto classificador;
    private final SuspensaoDoAgente suspensao;
    private final FontesDoAgente fontes;
    private final MotoresDoOver motores;
    private final DisjuntorDoProvedor disjuntor;

    public AgenteService(AgenteProperties propriedades, ProvedorDoAgente provedor, CreditosDoAgente creditos, CatalogoDeFerramentas catalogo,
                         ConversasDoAgente conversas, MemoriaDoAgente memoria, RascunhosDoAgente rascunhos,
                         PropostasDoAgente propostas, AcessoDaConversa acesso, LimiteTentativas limite, AlunoService alunos, AlunosDoEscopo escopo, JsonMapper json,
                         ClassificadorDeAssunto classificador, SuspensaoDoAgente suspensao, AlunoRepository cadastro, SaudeNaIa saudeNaIa,
                         FontesDoAgente fontes, MotoresDoOver motores, DisjuntorDoProvedor disjuntor) {
        this.disjuntor = disjuntor;
        this.motores = motores;
        this.fontes = fontes;
        this.cadastro = cadastro;
        this.saudeNaIa = saudeNaIa;
        this.propriedades = propriedades;
        this.provedor = provedor;
        this.creditos = creditos;
        this.catalogo = catalogo;
        this.conversas = conversas;
        this.memoria = memoria;
        this.rascunhos = rascunhos;
        this.propostas = propostas;
        this.acesso = acesso;
        this.limite = limite;
        this.alunos = alunos;
        this.escopo = escopo;
        this.json = json;
        this.classificador = classificador;
        this.suspensao = suspensao;
    }

    public UUID criarConversa(UUID alunoId) {
        UsuarioAutenticado eu = acesso.pessoa();
        conferirAluno(alunoId);
        return conversas.criar(eu.usuarioId(), alunoId).getId();
    }

    /**
     * Só as da própria pessoa; a sessão de suporte não lista nada. A que não se pode mais ver sai sem título e sem aluno; a que a
     * trava "só os próprios alunos" tranca nem aparece.
     */
    public List<ConversaResumo> conversas() {
        UsuarioAutenticado eu = AgenteSessao.usuario();
        if (eu.suporte()) return List.of();
        List<ConversaResumo> lista = conversas.doUsuario(eu.usuarioId());
        var vista = acesso.ver(lista.stream().map(ConversaResumo::id).toList());
        return lista.stream().filter(c -> !vista.trancadas().contains(c.id())).limit(ConversasDoAgente.LISTA_MAXIMA)
                .map(c -> vista.visiveis().containsKey(c.id()) ? c
                : new ConversaResumo(c.id(), "", null, c.criadoEm(), c.atualizadoEm(), true)).toList();
    }

    public boolean saudeBloqueada(UUID alunoId) {
        acesso.pessoa();
        conferirAluno(alunoId);
        return saudeNaIa.impedimentoDe(alunoId).isPresent();
    }

    public CreditosDoAgente.Saldo saldo() {
        // a tela trava o envio com saldo zero: sem isto a reserva de um turno morto podia nunca voltar
        conversas.devolverReservasVencidas(validadeDoTurno());
        return creditos.saldo();
    }

    /** Desfaz uma alteração do assistente (só de conversa do próprio usuário); 409 {@code CONFLITO_EDICAO} se o plano mudou depois. */
    public Alteracao desfazer(UUID alteracaoId) {
        acesso.exigirAoAlcance(conversas.conversaDaAlteracao(alteracaoId, acesso.pessoa().usuarioId()));
        ViaAssistente.marcar(memoria.identidade().nome());
        try {
            return alteracao(rascunhos.desfazer(alteracaoId));
        } finally {
            ViaAssistente.limpar();
        }
    }

    public ConversaDetalhe conversa(UUID conversaId) {
        UsuarioAutenticado eu = acesso.pessoa();
        AgenteConversa c = conversas.exigir(conversaId, eu.usuarioId());
        List<AgenteMensagem> ms = conversas.mensagens(conversaId, eu.usuarioId());
        var vista = acesso.ver(List.of(conversaId));
        if (vista.trancadas().contains(conversaId)) throw new NaoEncontradoException("Conversa não encontrada.");
        boolean visivel = vista.visiveis().containsKey(conversaId);
        Map<UUID, PropostaDoPlano> doMensagem = !visivel ? Map.of() : propostas.dasMensagens(ms.stream().map(AgenteMensagem::getId).toList());
        return new ConversaDetalhe(c.getId(), visivel ? c.getAlunoContextoId() : null, c.getForca(), ms.stream()
                // resposta ainda em branco (turno em andamento) não tem o que esconder: o app sabe que o pedido chegou
                .map(m -> {
                    boolean oculta = !visivel && !m.getTexto().isBlank();
                    // quem não vê a conversa não vê nem de onde a resposta saiu
                    List<Citacao> citacoes = !visivel || m.getCitacoes() == null ? List.of()
                            : fontes.citacoes(List.of(json.readValue(m.getCitacoes(), Citavel[].class)));
                    return new MensagemDaConversa(m.getId(), m.getPapel(), oculta ? "" : m.getTexto(), citacoes, m.getCriadoEm(),
                            doMensagem.get(m.getId()), oculta, oculta || m.getCreditosConsumidos() == 0 ? null : m.getCreditosConsumidos(),
                            oculta ? null : m.getAjudou());
                }).toList());
    }

    /**
     * O botão Parar: o turno daquele pedido não faz nova chamada ao provedor, cobra o que já gastou e grava "Você parou". A
     * chamada que está no ar termina (é o uso dela que se cobra).
     */
    public void parar(UUID conversaId, UUID pedidoId) {
        UsuarioAutenticado eu = acesso.pessoa();
        conversas.exigir(conversaId, eu.usuarioId());
        conversas.pedirParada(conversaId, pedidoId);
    }

    /** Ajudou / Não ajudou, só em resposta de conversa da própria pessoa; de novo, vale a última. */
    public void avaliar(UUID mensagemId, AvaliarResposta a) {
        UsuarioAutenticado eu = acesso.pessoa();
        acesso.exigirAoAlcance(conversas.conversaDaResposta(mensagemId, eu.usuarioId()));
        boolean ajudou = a.ajudou();
        String comentario = ajudou || a.comentario() == null || a.comentario().isBlank() ? null : a.comentario().strip();
        conversas.avaliar(mensagemId, ajudou, ajudou ? null : a.motivo(), comentario);
    }

    /**
     * {@code forcaPedida}: a escolhida nesta conversa; nula = a que ela já tinha ou, sem nenhuma, a da consultoria.
     * {@code pedidoId}: o mesmo de um envio já atendido devolve a mesma resposta, sem cobrar de novo.
     */
    public RespostaDoAgente enviar(UUID conversaId, String texto, String forcaPedida, UUID pedidoId) {
        UsuarioAutenticado eu = acesso.pessoa();
        limite.agente("usuario:" + eu.usuarioId(), propriedades.getMensagensPorMinutoPorUsuario(), 60_000L);
        limite.agente("consultoria:" + TenantContext.get(), propriedades.getMensagensPorHoraPorConsultoria(), 3_600_000L);
        acesso.reler();
        AcessoAtual.exigir("AGENTE_USAR");
        SuspensaoDoAgente.Nivel nivel = suspensao.vigente(eu.usuarioId());
        if (nivel == SuspensaoDoAgente.Nivel.TUDO) throw SuspensaoDoAgente.suspenso();
        AgenteConversa conversa = conversas.exigir(conversaId, eu.usuarioId());
        acesso.exigirAoAlcance(conversaId);
        UUID alunoEmFoco = conversa.getAlunoContextoId();
        // a conversa de um aluno que saiu do banco está fechada: não vira geral
        if (alunoEmFoco == null && conversa.getTipo() == AgenteConversa.Tipo.ALUNO) {
            throw new NaoEncontradoException("Aluno não encontrado.");
        }
        conferirAluno(alunoEmFoco);
        ForcaDoOver escolhida = ForcaDoOver.ler(forcaPedida);
        ForcaDoOver forca = escolhida != null ? escolhida
                : conversa.getForca() != null ? conversa.getForca() : memoria.identidade().forca();
        Instant chave = conversas.pegarTurno(conversaId, eu.usuarioId(), validadeDoTurno())
                .orElseThrow(() -> new ConflictException("O assistente ainda está respondendo. Espere terminar.", "AGENTE_EM_ANDAMENTO"));
        try {
            // com o turno na mão, o mesmo id não está sendo atendido por outro pedido
            if (pedidoId != null) {
                var atendido = conversas.respostaDoPedido(conversaId, pedidoId);
                if (atendido.isPresent()) return repetida(conversaId, atendido.get());
            }
            // provedor em pausa: nada é gravado nem reservado
            if (disjuntor.pausado()) throw new AgenteForaDoArException();
            try (CreditosDoAgente.Vaga vaga = creditos.ocuparTurno()) {
                return responder(conversaId, texto, alunoEmFoco, eu.usuarioId(), nivel == SuspensaoDoAgente.Nivel.SO_CONSULTA, forca,
                        escolhida, pedidoId);
            }
        } finally {
            conversas.soltarTurno(conversaId, chave);
            if (pedidoId != null) conversas.esquecerParada(conversaId, pedidoId);
        }
    }

    /**
     * A resposta se perdeu na rede e o pedido veio de novo: o que já foi gravado, sem chamar o provedor nem cobrar.
     * shortcut: alunos sugeridos, tela de destino e "Guardar isso?" não são gravados e não voltam (como na releitura da conversa).
     */
    private RespostaDoAgente repetida(UUID conversaId, AgenteMensagem m) {
        boolean visivel = acesso.visiveis(List.of(conversaId)).containsKey(conversaId);
        List<Citacao> citacoes = !visivel || m.getCitacoes() == null ? List.of()
                : fontes.citacoes(List.of(json.readValue(m.getCitacoes(), Citavel[].class)));
        var s = creditos.saldo();
        return new RespostaDoAgente(m.getId(), visivel ? m.getTexto() : TEXTO_ACESSO_MUDOU, citacoes,
                visivel ? propostas.dasMensagens(List.of(m.getId())).get(m.getId()) : null, List.of(), null, null,
                new Creditos(m.getCreditosConsumidos(), s.disponivelTotal(), s.disponivelMensal(), s.saldoAvulso(), s.percentualDisponivel()));
    }

    /** Quanto um turno pode durar (as ferramentas da última rodada passam do prazo); depois disso é dado por morto. */
    private Duration validadeDoTurno() {
        return Duration.ofSeconds(propriedades.getTempoLimiteSegundos() + 60L);
    }

    /** Parou antes de outra chamada: acabou o saldo que sobrava, ou a mensagem chegou ao teto dela. */
    private static String textoDoTeto(Reserva reserva, ForcaDoOver forca) {
        String texto = reserva.total() < CreditosDoAgente.CREDITOS_POR_MENSAGEM ? TEXTO_SEM_SALDO : TEXTO_TETO_DA_MENSAGEM;
        return forca == ForcaDoOver.FORTE ? texto + TEXTO_FORCA_MENOR : texto;
    }

    /** Com o turno e a vaga na mão. */
    private RespostaDoAgente responder(UUID conversaId, String texto, UUID alunoEmFoco, UUID usuarioId, boolean soConsulta,
                                       ForcaDoOver forca, ForcaDoOver escolhida, UUID pedidoId) {
        long inicio = System.nanoTime();
        // sem conseguir conferir, é "não parou": o turno segue e é concluído
        BooleanSupplier parou = () -> {
            if (pedidoId == null) return false;
            try {
                return conversas.paradaPedida(conversaId, pedidoId);
            } catch (DataAccessException | TransactionException e) {
                LOG.warn("Falha ao conferir o Parar: {}", e.getClass().getSimpleName());
                return false;
            }
        };
        var instrucao = PromptDoAgente.instrucao(propriedades.isInstrucaoAnterior());
        // antes de gravar a mensagem nova, para o que se escreve agora não entrar na conta; nulo = o histórico não é reenviado
        Proveniencia anterior = acesso.visiveis(List.of(conversaId)).get(conversaId);
        List<UUID> acompanhados = new ArrayList<>();
        acompanhados.add(alunoEmFoco);
        if (anterior != null) acompanhados.addAll(anterior.alunos());
        AcessoDaConversa.Vigia vigia = acesso.vigiar(acompanhados);

        try {
            creditos.garantirLinha();
        } catch (DataAccessException | TransactionException e) {
            // a primeira mensagem de duas chamadas simultâneas: a linha da outra já vale
        }
        // 409 CREDITOS_IA_ESGOTADOS sem saldo. Nunca se troca sozinho: sem o mínimo do Forte, 409 e a pessoa escolhe outra.
        ConversasDoAgente.Turno turno = conversas.abrirTurno(conversaId, texto, alunoEmFoco, validadeDoTurno(), forca,
                CustoDoAgente.creditos(CustoDoAgente.usd(UMA_CHAMADA, motores.motor(forca, MotoresDoOver.Uso.CONVERSA).modelo()), propriedades),
                escolhida, pedidoId);
        Reserva reserva = turno.reserva();
        ContextoDoAgente ctx = new ContextoDoAgente(alunoEmFoco, texto);
        // a resposta que recebe o histórico pode repeti-lo: herda o que ele exige, mesmo que a retenção apague a origem depois
        if (anterior != null) {
            anterior.exigidas().forEach(ctx::exigir);
            anterior.sensibilidades().forEach(ctx::sensivel);
            anterior.alunos().forEach(id -> {
                if (anterior.carteira().contains(id)) ctx.citar(id);
                else ctx.citarSemCarteira(id);
            });
        }
        ctx.exigir("AGENTE_USAR");
        if (alunoEmFoco != null) cadastro.findById(alunoEmFoco).flatMap(saudeNaIa::impedimento).ifPresent(i -> ctx.saudeBloqueada(i.motivo()));
        if (alunoEmFoco != null) ctx.exigir("ALUNO_LER");
        BigDecimal gasto = BigDecimal.ZERO; // USD, somado chamada a chamada no preço do modelo e da faixa de cada uma
        // a classificação fica à parte: se o assistente não chegar a responder, a mensagem não é cobrada por ela
        BigDecimal classificacao = BigDecimal.ZERO;
        MotoresDoOver.Motor daConversa = motores.motor(forca, MotoresDoOver.Uso.CONVERSA);
        MotoresDoOver.Motor doPlano = motores.motor(forca, MotoresDoOver.Uso.PLANO);
        MotoresDoOver.Motor motor = daConversa;
        String resposta = null;
        AgenteMensagem.Resultado resultado = AgenteMensagem.Resultado.RESPONDIDA;
        boolean falhou = false;
        boolean revogado = false;
        boolean cortada = false; // parou por teto, prazo ou provedor com o plano novo já montado
        boolean parada = false; // a pessoa tocou em Parar
        // medidas da mensagem: só números e o nome do modelo, nunca texto
        UsoDoProvedor tokens = UsoDoProvedor.ZERO;
        String modeloUsado = MotoresDoOver.Motor.PADRAO.modelo().id();
        String motivoDaParada = null;
        int voltas = 0;
        try {
            // tudo que as ferramentas gravarem sai na auditoria com o nome do assistente, a pedido de quem escreveu
            ViaAssistente.marcar(memoria.identidade().nome());
            List<AgenteMensagem> historico = anterior == null ? List.of() : semAbuso(turno.historico());
            // o prazo do turno vale desde antes da classificação
            long limiteDeTempo = System.nanoTime() + propriedades.getTempoLimiteSegundos() * 1_000_000_000L;
            // o histórico já segue na primeira chamada: nada vai ao provedor se o acesso caiu desde que ele foi lido
            revogado = !vigia.continua(ctx.alunosCitados());
            parada = parou.getAsBoolean();
            // a chamada de teste da pausa só é gasta aqui: já com a reserva e com o que chamar; se outro a levou, devolve tudo
            if (!revogado && !parada && !disjuntor.liberar()) throw new AgenteProvedorIndisponivelException();
            var assunto = revogado || parada
                    ? new ClassificadorDeAssunto.Classificacao(ClassificadorDeAssunto.Assunto.CONSULTA, null, UsoDoProvedor.ZERO)
                    : classificador.classificar(historico.stream().filter(m -> AgenteMensagem.USUARIO.equals(m.getPapel()))
                            .map(AgenteMensagem::getTexto).toList(), texto, parou);
            tokens = tokens.mais(assunto.uso());
            classificacao = CustoDoAgente.usd(assunto.uso(), MotoresDoOver.Motor.PADRAO.modelo());
            if (soConsulta || assunto.assunto() != ClassificadorDeAssunto.Assunto.ALTERACAO) ctx.soConsultar();
            // fora do assunto e abuso nem chegam ao assistente (o laço não roda)
            if (assunto.assunto() == ClassificadorDeAssunto.Assunto.FORA) {
                resposta = TEXTO_FORA;
                resultado = AgenteMensagem.Resultado.FORA;
            } else if (assunto.assunto() == ClassificadorDeAssunto.Assunto.ABUSO) {
                // a mensagem atual ainda não conta: com duas abaixo do limite, esta recusa é a penúltima
                resposta = abusosRecentes(usuarioId) == ABUSOS_PARA_SUSPENDER - 2 ? TEXTO_ULTIMO_AVISO : TEXTO_DA_RECUSA;
                resultado = AgenteMensagem.Resultado.ABUSO;
            }
            ArrayNode mensagens = mensagensIniciais(historico, texto, alunoEmFoco, ctx);
            // sem o dia de hoje, "passa para dia 20" não vira data
            String sistemaDaConsultoria = memoria.textoDoSistema() + "\n\nHoje é " + HOJE.format(LocalDate.now(Fuso.BRASILIA)) + ".";
            // uma vez por mensagem: com raciocínio ligado, o provedor recusa ferramentas que mudam entre as rodadas
            ArrayNode ferramentas = propriedades.isFerramentasPorConversa()
                    ? catalogo.definicoesPermitidas(o -> o.serveA(alunoEmFoco != null, assunto.soDoPlano()))
                    : catalogo.definicoesPermitidas();
            for (int rodada = 0; !revogado && !parada && resultado == AgenteMensagem.Resultado.RESPONDIDA && rodada <= propriedades.getRodadasDeFerramentasMaximas(); rodada++) {
                if (System.nanoTime() > limiteDeTempo) {
                    falhou = true;
                    break;
                }
                // o que já se gastou consumiu a reserva (o teto da mensagem, ou o que sobrava): não há nova chamada
                if (gasto.signum() > 0 && CustoDoAgente.atingiu(gasto.add(classificacao), reserva.total(), propriedades)) {
                    if (ctx.montagem() != null) {
                        cortada = true;
                        break;
                    }
                    resposta = textoDoTeto(reserva, forca);
                    resultado = AgenteMensagem.Resultado.SEM_SALDO;
                    break;
                }
                // em toda volta, antes de cada chamada: o acesso pode ter caído na classificação, na chamada anterior ou numa leitura
                if (!vigia.continua(ctx.alunosCitados())) {
                    revogado = true;
                    break;
                }
                if (parou.getAsBoolean()) {
                    parada = true;
                    break;
                }
                // a definição das ferramentas segue na última rodada (o provedor a exige com tool_use no histórico); o resultado dela é ignorado
                boolean ultima = rodada == propriedades.getRodadasDeFerramentasMaximas();
                // o prazo é conferido acima, antes de cada HTTP, e o que sobra limita o tempo da chamada (nunca passa do total)
                var pedido = new ProvedorDoAgente.Pedido(instrucao.sistema(), sistemaDaConsultoria, ferramentas, mensagens,
                        tetoDaRodada(motor.modelo()), Duration.ofNanos(limiteDeTempo - System.nanoTime()), motor);
                var r = provedor.completarComParada(pedido, parou);
                voltas++;
                modeloUsado = motor.modelo().id();
                motivoDaParada = r.paradaPor();
                tokens = tokens.mais(r.uso());
                gasto = gasto.add(CustoDoAgente.usd(r.uso(), motor.modelo()));
                resposta = textoDe(r.conteudo(), ctx);
                if ("refusal".equals(r.paradaPor())) {
                    resposta = TEXTO_DA_RECUSA;
                    resultado = AgenteMensagem.Resultado.RECUSADA;
                    break;
                }
                if (!"tool_use".equals(r.paradaPor()) || ultima) {
                    break;
                }
                // tocou em Parar enquanto o provedor respondia: nenhuma ferramenta roda e não há nova chamada
                if (parou.getAsBoolean()) {
                    parada = true;
                    break;
                }
                // montar ou revisar treino/dieta: o que o modelo da conversa pediu é descartado e a mesma rodada é refeita no modelo
                // de plano, que segue até o fim desta mensagem
                if (motor.modelo() != doPlano.modelo() && pedePlano(r.conteudo())) {
                    // a troca só acontece se o que resta da reserva paga uma chamada do modelo novo
                    if (CustoDoAgente.atingiu(gasto.add(classificacao).add(CustoDoAgente.usd(UMA_CHAMADA, doPlano.modelo())),
                            reserva.total(), propriedades)) {
                        resposta = textoDoTeto(reserva, forca);
                        resultado = AgenteMensagem.Resultado.SEM_SALDO;
                        break;
                    }
                    motor = doPlano;
                    rodada--;
                    continue;
                }
                // as ferramentas só leem o aluno da conversa, acompanhado desde o começo: perdê-lo na primeira leitura também conta
                if (!vigia.continua(ctx.alunosCitados())) {
                    revogado = true;
                    break;
                }
                mensagens.addObject().put("role", "assistant").set("content", semTextoEmBranco(r.conteudo()));
                mensagens.addObject().put("role", "user").set("content", executarFerramentas(r.conteudo(), ctx));
            }
            // antes de gravar e devolver a resposta
            revogado = revogado || (!falhou && !vigia.continua(ctx.alunosCitados()));
        } catch (AgenteProvedorIndisponivelException e) {
            falhou = true;
        } catch (RuntimeException e) {
            LOG.warn("Falha no laço do assistente: {}", e.getClass().getSimpleName()); // só a classe: a mensagem pode ter dado
            falhou = true;
        } finally {
            ViaAssistente.limpar();
        }

        // Quem mandou parar vê "Você parou", mesmo com a chamada em curso falhando; a recusa por abuso continua valendo.
        parada = !revogado && resultado != AgenteMensagem.Resultado.ABUSO && (parada || parou.getAsBoolean());
        if (parada) {
            falhou = false;
            cortada = false;
        }
        var medidas = new AgenteMensagem.Medidas(forca, modeloUsado, instrucao.versao(), tokens, motivoDaParada, voltas);

        // O plano novo montado está inteiro e já foi pago: prazo ou provedor caindo depois não o joga fora; acesso perdido ainda
        // descarta. Proposta de ajuste não: várias mudanças podem estar pela metade e passariam por completas.
        if (falhou && ctx.montagem() != null) {
            revogado = !vigia.continua(ctx.alunosCitados());
            cortada = true;
            falhou = false;
        }
        if (falhou) {
            ctx.citacoes().clear(); // o texto fixo da falha não cita nada
            // sem nenhuma rodada concluída o provedor não consumiu nada: devolve tudo. Com rodadas já consumidas (a falha veio depois,
            // por tempo ou rede), cobra só o que elas custaram: o provedor já nos cobrou por elas.
            concluir(turno, TEXTO_DA_FALHA, gasto.signum() == 0, ctx, AgenteMensagem.Resultado.FALHA, inicio, gasto.add(classificacao),
                    medidas);
            throw new AgenteProvedorIndisponivelException();
        }
        String entregue = resposta == null ? "" : REFERENCIA.matcher(resposta).replaceAll("").strip();
        ValidadorDaResposta.Motivo bloqueio = null;
        if (revogado) {
            entregue = TEXTO_ACESSO_MUDOU;
            resultado = AgenteMensagem.Resultado.ACESSO_MUDOU;
        } else if (parada) {
            entregue = TEXTO_PARADA;
            resultado = AgenteMensagem.Resultado.PARADA;
        } else if (cortada) {
            entregue = TEXTO_BLOQUEADA_COM_PREVIA;
        } else if (entregue.isBlank()) {
            entregue = TEXTO_SEM_RESPOSTA;
            resultado = AgenteMensagem.Resultado.SEM_RESPOSTA;
        } else if (resultado == AgenteMensagem.Resultado.RESPONDIDA) {
            // sem os números: "frase. [1] Outra" não pode virar uma frase só
            bloqueio = ValidadorDaResposta.motivoDoBloqueio(NUMERO_DE_CITACAO.matcher(entregue).replaceAll(""), texto, ctx.temPrevia());
            if (bloqueio != null) {
                // a prévia é montada e conferida à parte: bloquear o texto não a perde
                entregue = ctx.temPrevia() ? TEXTO_BLOQUEADA_COM_PREVIA
                        : bloqueio == ValidadorDaResposta.Motivo.FALSA_GRAVACAO ? TEXTO_NADA_GRAVADO : TEXTO_BLOQUEADA;
                resultado = AgenteMensagem.Resultado.BLOQUEADA;
            }
        }
        if (cortada || resultado != AgenteMensagem.Resultado.RESPONDIDA) ctx.citacoes().clear(); // texto fixo do servidor não cita nada
        // parou antes de o assistente gastar: como na falha, a classificação sozinha não se cobra
        long cobrado = concluir(turno, entregue, parada && gasto.signum() == 0, ctx, resultado, inicio, gasto.add(classificacao), medidas);
        if (bloqueio != null) suspensao.registrarBloqueio(conversaId, bloqueio.name());
        if (resultado == AgenteMensagem.Resultado.ABUSO) tratarAbuso(conversaId, usuarioId);
        boolean respondida = resultado == AgenteMensagem.Resultado.RESPONDIDA || resultado == AgenteMensagem.Resultado.BLOQUEADA;
        PropostaDoPlano proposta = null;
        if (respondida && ctx.temPrevia()) {
            try {
                proposta = ctx.previa() != null
                        ? propostas.criar(conversaId, turno.mensagemDoAssistenteId(), usuarioId, ctx.previa(), ctx.consideracoes())
                        : propostas.criarNovo(conversaId, turno.mensagemDoAssistenteId(), usuarioId, ctx.montagem(), ctx.fontesEnviadas(),
                                ctx.consideracoes());
            } catch (RuntimeException e) {
                LOG.warn("Falha ao gravar a proposta: {}", e.getClass().getSimpleName()); // só a classe: a mensagem pode ter dado
                entregue = TEXTO_SEM_PROPOSTA; // já cobrado: a resposta não pode anunciar um cartão que não existe
                ctx.citacoes().clear();
                conversas.reescrever(turno.mensagemDoAssistenteId(), entregue);
            }
        }
        var s = creditos.saldo();
        // nada foi alterado: o que houver a mudar está na proposta, à espera da pessoa
        return new RespostaDoAgente(turno.mensagemDoAssistenteId(), entregue, fontes.citacoes(ctx.citacoes()), proposta,
                respondida ? naCarteira(ctx.alunosSugeridos()) : List.of(), respondida ? ctx.destino() : null, respondida ? ctx.combinado() : null,
                new Creditos(cobrado, s.disponivelTotal(), s.disponivelMensal(), s.saldoAvulso(), s.percentualDisponivel()));
    }

    /** A carteira vale de novo na saída: o responsável pode ter mudado durante o turno. */
    private List<AgenteDtos.AlunoSugerido> naCarteira(List<AgenteDtos.AlunoSugerido> sugeridos) {
        Set<UUID> alcancados = escopo.alcancaveis(sugeridos.stream().map(AgenteDtos.AlunoSugerido::id).toList());
        return sugeridos.stream().filter(a -> alcancados.contains(a.id())).toList();
    }

    private int tetoDaRodada(ModeloDoOver modelo) {
        return switch (modelo) {
            case HAIKU -> propriedades.getMaxTokensPorRodada();
            case SONNET -> TETO_DO_SONNET;
            case OPUS -> TETO_DO_OPUS;
        };
    }

    /** Recusas por abuso repetidas suspendem o assistente só para a pessoa, por um dia. */
    private void tratarAbuso(UUID conversaId, UUID usuarioId) {
        suspensao.registrarBloqueio(conversaId, "ABUSO");
        if (abusosRecentes(usuarioId) >= ABUSOS_PARA_SUSPENDER) {
            suspensao.suspenderPorAbuso(usuarioId, JANELA_DE_ABUSO);
            LOG.warn("Assistente: suspensão automática por abuso na consultoria {}", TenantContext.get());
        }
    }

    /** Recusas por abuso das últimas 24 h; o que veio antes do fim de uma suspensão da pessoa não conta de novo. */
    private long abusosRecentes(UUID usuarioId) {
        Instant desde = Instant.now().minus(JANELA_DE_ABUSO);
        Instant fim = suspensao.fimDaUltima(usuarioId);
        return conversas.abusosDesde(usuarioId, fim != null && fim.isAfter(desde) ? fim : desde);
    }

    /** O pedido recusado por abuso e a recusa não voltam ao provedor. */
    private static List<AgenteMensagem> semAbuso(List<AgenteMensagem> historico) {
        List<AgenteMensagem> r = new ArrayList<>();
        for (AgenteMensagem m : historico) {
            if (m.getResultado() != AgenteMensagem.Resultado.ABUSO) r.add(m);
            else if (!r.isEmpty() && AgenteMensagem.USUARIO.equals(r.getLast().getPapel())) r.removeLast();
        }
        return r;
    }

    /** Grava a resposta com o que ela exige além das ferramentas: o aceite (leu saúde) e a carteira inteira (somou a consultoria). */
    private long concluir(ConversasDoAgente.Turno turno, String texto, boolean semCusto, ContextoDoAgente ctx,
                          AgenteMensagem.Resultado resultado, long inicio, BigDecimal custoUsd, AgenteMensagem.Medidas medidas) {
        if (ctx.leuSaude()) ctx.exigir(AcessoDaConversa.ACEITE);
        if (!AlunosDoEscopo.ativo()
                && ctx.operacoes().stream().anyMatch(o -> o.escopo() == OperacaoDoAgente.Escopo.CONSULTORIA_COM_CARTEIRA)) {
            ctx.exigir(AcessoDaConversa.TODOS_OS_ALUNOS);
        }
        // a rota das automações é do perfil Administrador, não só da permissão: a releitura também
        if (ctx.operacoes().contains(OperacaoDoAgente.VER_AUTOMACOES_LIGADAS)) ctx.exigir(AcessoDaConversa.ADMINISTRADOR);
        ctx.semCarteira().forEach(id -> ctx.exigir(AcessoDaConversa.SEM_CARTEIRA + id));
        if (ctx.permissoesExigidas().contains(AcessoDaConversa.RETORNOS)) ctx.exigir(AcessoDaConversa.RETORNOS_CONFERIDOS);
        return conversas.concluirTurno(turno.mensagemDoAssistenteId(), texto, turno.reserva(), semCusto,
                CustoDoAgente.creditos(custoUsd, propriedades), ctx, resultado, (System.nanoTime() - inicio) / 1_000_000, custoUsd, validadeDoTurno(),
                medidas);
    }

    private static Alteracao alteracao(AgenteAlteracao a) {
        return new Alteracao(a.getId(), a.getTipo(), a.getPlanoId(), a.getAlunoId(), a.getDesfeitoEm() != null);
    }

    /** O aluno em foco tem de ser de quem pode lê-lo (outra consultoria ou fora do escopo da pessoa = 404). */
    private void conferirAluno(UUID alunoId) {
        if (alunoId == null) return;
        AcessoAtual.exigir("ALUNO_LER");
        escopo.exigir(alunoId); // o detalhe não aplica "só os próprios alunos": nas rotas /alunos quem trava é o filtro
        alunos.detalhe(alunoId);
    }

    private ArrayNode mensagensIniciais(List<AgenteMensagem> historico, String texto, UUID alunoEmFoco, ContextoDoAgente ctx) {
        ArrayNode ms = json.createArrayNode();
        for (AgenteMensagem m : historico) {
            boolean daPessoa = AgenteMensagem.USUARIO.equals(m.getPapel());
            // os números das respostas antigas não voltam: nesta mensagem não apontam para nada
            String escrito = daPessoa ? m.getTexto() : NUMERO_DE_CITACAO.matcher(m.getTexto()).replaceAll("");
            if (escrito.isBlank()) continue; // turno que falhou antes de responder (a API recusa conteúdo vazio)
            ms.addObject().put("role", daPessoa ? "user" : "assistant")
                    .put("content", escrito);
        }
        String foco = alunoEmFoco == null ? "" : "[Aluno em foco: " + ctx.referencias().de(alunoEmFoco) + "]\n";
        // preferência é dado, não instrução: vai aqui, envelopada, e nunca no system
        String preferencias = memoria.preferenciasDaMensagem();
        if (alunoEmFoco != null && !preferencias.isEmpty()) {
            preferencias += "(fonte das preferências acima: " + ctx.fonte("preferências da consultoria") + ")\n\n";
        }
        ms.addObject().put("role", "user").put("content", preferencias + foco + texto);
        return ms;
    }

    private ArrayNode executarFerramentas(ArrayNode conteudo, ContextoDoAgente ctx) {
        ArrayNode resultados = json.createArrayNode();
        int pedidas = 0;
        for (JsonNode bloco : conteudo) {
            if (!"tool_use".equals(bloco.path("type").asText(""))) continue;
            var r = ++pedidas > FERRAMENTAS_MAXIMAS_POR_RODADA
                    ? catalogo.recusar("Ações demais de uma vez (no máximo " + FERRAMENTAS_MAXIMAS_POR_RODADA + " por rodada). Esta não foi executada: peça menos por vez.")
                    : catalogo.executar(bloco.path("name").asText(""), bloco.path("input"), ctx);
            ObjectNode res = resultados.addObject();
            res.put("type", "tool_result");
            res.put("tool_use_id", bloco.path("id").asText(""));
            if (r.anexos().isEmpty()) {
                res.put("content", r.conteudo());
            } else {
                // imagem e documento só existem nesta mensagem: a conversa guarda o texto, nunca o resultado de ferramenta
                ArrayNode blocos = res.putArray("content");
                // o resultado de busca vai sozinho: search_result não se mistura com outro tipo de bloco
                if (!"search_result".equals(r.anexos().getFirst().path("type").asText(""))) {
                    blocos.addObject().put("type", "text").put("text", r.conteudo());
                }
                r.anexos().forEach(blocos::add);
            }
            if (r.erro()) res.put("is_error", true);
        }
        return resultados;
    }

    /** A API recusa bloco de texto só com espaço quando a resposta volta no turno, e com citação o texto vem fatiado. */
    private static ArrayNode semTextoEmBranco(ArrayNode conteudo) {
        ArrayNode limpo = conteudo.deepCopy();
        for (int i = limpo.size() - 1; i >= 0; i--) {
            JsonNode b = limpo.get(i);
            if ("text".equals(b.path("type").asText("")) && b.path("text").asText("").isBlank()) limpo.remove(i);
        }
        return limpo;
    }

    private static boolean pedePlano(ArrayNode conteudo) {
        for (JsonNode b : conteudo) {
            if ("tool_use".equals(b.path("type").asText("")) && CatalogoDeFerramentas.DE_PLANO.contains(b.path("name").asText(""))) return true;
        }
        return false;
    }

    /**
     * O texto da resposta, com o número no ponto de cada citação. Só vale citação presa a um trecho enviado nesta mensagem; número
     * escrito à mão pelo modelo sai.
     */
    private static String textoDe(ArrayNode conteudo, ContextoDoAgente ctx) {
        ctx.citacoes().clear();
        StringBuilder sb = new StringBuilder();
        for (JsonNode b : conteudo) {
            if (!"text".equals(b.path("type").asText(""))) continue;
            String texto = NUMERO_DE_CITACAO.matcher(b.path("text").asText("")).replaceAll("");
            Set<Integer> numeros = new LinkedHashSet<>();
            for (JsonNode c : b.path("citations")) {
                if (!"search_result_location".equals(c.path("type").asText(""))) continue;
                Citavel citado = ctx.citado(c.path("source").asText(""));
                if (citado == null) continue;
                if (!ctx.citacoes().contains(citado)) ctx.citacoes().add(citado);
                numeros.add(ctx.citacoes().indexOf(citado) + 1);
            }
            int fim = texto.stripTrailing().length();
            sb.append(texto, 0, fim);
            if (!numeros.isEmpty()) sb.append(' ');
            numeros.forEach(n -> sb.append('[').append(n).append(']'));
            sb.append(texto, fim, texto.length());
        }
        return sb.toString().strip();
    }
}
