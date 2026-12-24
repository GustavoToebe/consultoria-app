package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.Alteracao;
import br.com.treinos.api.agente.AgenteDtos.ConversaDetalhe;
import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.AgenteDtos.Creditos;
import br.com.treinos.api.agente.AgenteDtos.MensagemDaConversa;
import br.com.treinos.api.agente.AgenteDtos.RespostaDoAgente;
import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import br.com.treinos.api.agente.ferramentas.CatalogoDeFerramentas;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.alunos.AlunoService;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.ViaAssistente;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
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
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Orquestra uma mensagem do treinador: trava de uso, reserva de crédito, laço modelo e ferramentas (na thread da requisição, porque o
 * tenant e a segurança são ThreadLocal) e acerto do crédito. O assistente só consulta; permissão, carteira e aceite são relidos do
 * banco durante o turno ({@link AcessoDaConversa}). Não é {@code @Transactional}: nenhuma transação fica aberta durante a
 * chamada ao provedor; cada ferramenta e cada gravação tem a sua transação curta. Nada aqui vai a log (texto, plano e aluno são
 * dado sensível): só contagens e o nome da classe do erro.
 */
@Service
public class AgenteService {

    private static final Logger LOG = LoggerFactory.getLogger(AgenteService.class);
    private static final DateTimeFormatter HOJE = DateTimeFormatter.ofPattern("EEEE, dd/MM/yyyy", Locale.forLanguageTag("pt-BR"));
    static final String TEXTO_DA_FALHA = "Não consegui concluir agora. Tente de novo em instantes.";
    static final String TEXTO_DA_RECUSA = "Não posso ajudar com esse pedido.";
    /** Ferramentas por rodada: o resto recebe erro (todo tool_use precisa de um resultado) sem ser executado. */
    static final int FERRAMENTAS_MAXIMAS_POR_RODADA = 8;
    static final String TEXTO_SEM_SALDO = "Parei aqui: os créditos de IA da consultoria acabaram.";
    static final String TEXTO_ACESSO_MUDOU = "Seu acesso mudou enquanto eu respondia, então não vou entregar a resposta.";
    static final String TEXTO_OCULTO = "Mensagem oculta: seu acesso atual não permite mostrar esta conversa.";
    static final String TITULO_OCULTO = "Conversa oculta";
    static final String TEXTO_SEM_RESPOSTA = "Não consegui chegar a uma resposta. Pode reformular o pedido?";

    private final AgenteProperties propriedades;
    private final ProvedorDoAgente provedor;
    private final CreditosDoAgente creditos;
    private final CatalogoDeFerramentas catalogo;
    private final ConversasDoAgente conversas;
    private final MemoriaDoAgente memoria;
    private final RascunhosDoAgente rascunhos;
    private final AcessoDaConversa acesso;
    private final LimiteTentativas limite;
    private final AlunoService alunos;
    private final AlunosDoEscopo escopo;
    private final JsonMapper json;

    public AgenteService(AgenteProperties propriedades, ProvedorDoAgente provedor, CreditosDoAgente creditos, CatalogoDeFerramentas catalogo,
                         ConversasDoAgente conversas, MemoriaDoAgente memoria, RascunhosDoAgente rascunhos,
                         AcessoDaConversa acesso, LimiteTentativas limite, AlunoService alunos, AlunosDoEscopo escopo, JsonMapper json) {
        this.propriedades = propriedades;
        this.provedor = provedor;
        this.creditos = creditos;
        this.catalogo = catalogo;
        this.conversas = conversas;
        this.memoria = memoria;
        this.rascunhos = rascunhos;
        this.acesso = acesso;
        this.limite = limite;
        this.alunos = alunos;
        this.escopo = escopo;
        this.json = json;
    }

    public UUID criarConversa(UUID alunoContextoId) {
        UsuarioAutenticado eu = acesso.pessoa();
        conferirAluno(alunoContextoId);
        return conversas.criar(eu.usuarioId(), alunoContextoId).getId();
    }

    /** Só as da própria pessoa; a sessão de suporte não lista nada. A que não se pode mais ver sai sem título e sem aluno. */
    public List<ConversaResumo> conversas() {
        UsuarioAutenticado eu = AgenteSessao.usuario();
        if (eu.suporte()) return List.of();
        List<ConversaResumo> lista = conversas.doUsuario(eu.usuarioId());
        var visiveis = acesso.visiveis(lista.stream().map(ConversaResumo::id).toList());
        return lista.stream().map(c -> visiveis.containsKey(c.id()) ? c
                : new ConversaResumo(c.id(), TITULO_OCULTO, null, c.criadoEm(), c.atualizadoEm())).toList();
    }

    public CreditosDoAgente.Saldo saldo() {
        return creditos.saldo();
    }

    /** Desfaz uma alteração do assistente (só de conversa do próprio usuário); 409 {@code CONFLITO_EDICAO} se o plano mudou depois. */
    public Alteracao desfazer(UUID alteracaoId) {
        conversas.alteracaoDoUsuario(alteracaoId, acesso.pessoa().usuarioId());
        ViaAssistente.marcar(memoria.identidade().nome(), null);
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
        boolean visivel = acesso.visiveis(List.of(conversaId)).containsKey(conversaId);
        Map<UUID, List<Alteracao>> porMensagem = !visivel ? Map.of()
                : conversas.alteracoesDe(ms.stream().map(AgenteMensagem::getId).toList()).stream()
                        .collect(Collectors.groupingBy(AgenteAlteracao::getMensagemId, Collectors.mapping(this::alteracao, Collectors.toList())));
        // cartões de publicar e de ação não voltam: o assistente não os oferece mais
        return new ConversaDetalhe(c.getId(), visivel ? c.getAlunoContextoId() : null, ms.stream()
                // resposta ainda em branco (turno em andamento) não tem o que esconder: o app sabe que o pedido chegou
                .map(m -> new MensagemDaConversa(m.getId(), m.getPapel(),
                        visivel || m.getTexto().isBlank() ? m.getTexto() : TEXTO_OCULTO, m.getCriadoEm(),
                        porMensagem.getOrDefault(m.getId(), List.of()), List.of(), List.of())).toList());
    }

    public RespostaDoAgente enviar(UUID conversaId, String texto, UUID alunoContextoId) {
        UsuarioAutenticado eu = acesso.pessoa();
        limite.agente("usuario:" + eu.usuarioId(), propriedades.getMensagensPorMinutoPorUsuario(), 60_000L);
        limite.agente("consultoria:" + TenantContext.get(), propriedades.getMensagensPorHoraPorConsultoria(), 3_600_000L);
        acesso.reler();
        AcessoAtual.exigir("AGENTE_USAR");
        AgenteConversa conversa = conversas.exigir(conversaId, eu.usuarioId());
        UUID alunoEmFoco = alunoContextoId != null ? alunoContextoId : conversa.getAlunoContextoId();
        conferirAluno(alunoEmFoco);
        // antes de abrir o turno, para o que se escreve agora não entrar na conta; nulo = o histórico não é reenviado
        Set<UUID> alunosDoHistorico = acesso.visiveis(List.of(conversaId)).get(conversaId);
        List<UUID> acompanhados = new ArrayList<>();
        acompanhados.add(alunoEmFoco);
        if (alunosDoHistorico != null) acompanhados.addAll(alunosDoHistorico);
        AcessoDaConversa.Vigia vigia = acesso.vigiar(acompanhados);

        try {
            creditos.garantirLinha();
        } catch (DataAccessException | TransactionException e) {
            // a primeira mensagem de duas chamadas simultâneas: a linha da outra já vale
        }
        Reserva reserva = creditos.reservar(); // 409 CREDITOS_IA_ESGOTADOS sem saldo

        ConversasDoAgente.Turno turno;
        try {
            turno = conversas.abrirTurno(conversaId, texto, alunoEmFoco);
        } catch (RuntimeException e) {
            creditos.devolver(reserva);
            throw e;
        }
        ContextoDoAgente ctx = new ContextoDoAgente(turno.mensagemDoAssistenteId(), alunoEmFoco, texto, "");
        BigDecimal gasto = BigDecimal.ZERO; // USD, somado chamada a chamada no preço do modelo e da faixa de cada uma
        boolean dePlano = false;
        String resposta = null;
        boolean falhou = false;
        boolean revogado = false;
        try {
            // tudo que as ferramentas gravarem sai na auditoria com o nome do assistente, a pedido de quem escreveu
            ViaAssistente.marcar(memoria.identidade().nome(), null);
            ArrayNode mensagens = mensagensIniciais(alunosDoHistorico == null ? List.of() : turno.historico(), texto, alunoEmFoco);
            // sem o dia de hoje, "passa para dia 20" não vira data
            String sistemaDaConsultoria = memoria.textoDoSistema() + "\n\nHoje é " + HOJE.format(LocalDate.now(Fuso.BRASILIA)) + ".";
            long limiteDeTempo = System.nanoTime() + propriedades.getTempoLimiteSegundos() * 1_000_000_000L;
            for (int rodada = 0; rodada <= propriedades.getRodadasDeFerramentasMaximas(); rodada++) {
                if (System.nanoTime() > limiteDeTempo) {
                    falhou = true;
                    break;
                }
                // o que já se gastou passou do que há (a reserva mais o saldo): não há nova chamada
                if (gasto.signum() > 0 && CustoDoAgente.creditos(gasto, propriedades) > 1 + creditos.saldo().disponivelTotal()) {
                    resposta = TEXTO_SEM_SALDO;
                    break;
                }
                // a definição das ferramentas segue na última rodada (o provedor a exige com tool_use no histórico); o resultado dela é ignorado
                boolean ultima = rodada == propriedades.getRodadasDeFerramentasMaximas();
                // o prazo é conferido acima, antes de cada HTTP, e o que sobra limita o tempo da chamada (nunca passa do total)
                var pedido = new ProvedorDoAgente.Pedido(PromptDoAgente.SISTEMA, sistemaDaConsultoria,
                        catalogo.definicoesPermitidas(), mensagens,
                        dePlano ? propriedades.getMaxTokensPorRodadaDePlano() : propriedades.getMaxTokensPorRodada(),
                        Duration.ofNanos(limiteDeTempo - System.nanoTime()), dePlano);
                var r = provedor.completar(pedido);
                gasto = gasto.add(CustoDoAgente.usd(r.uso(), dePlano, propriedades));
                resposta = textoDe(r.conteudo());
                if ("refusal".equals(r.paradaPor())) {
                    resposta = TEXTO_DA_RECUSA;
                    break;
                }
                if (!"tool_use".equals(r.paradaPor()) || ultima) {
                    break;
                }
                // montar ou revisar treino/dieta: o que o modelo da conversa pediu é descartado e a mesma rodada é refeita no modelo
                // de plano, que segue até o fim desta mensagem
                if (!dePlano && !propriedades.getModeloDePlano().equals(propriedades.getModelo()) && pedePlano(r.conteudo())) {
                    dePlano = true;
                    rodada--;
                    continue;
                }
                // o aluno pedido já é acompanhado antes de a ferramenta rodar: perdê-lo durante a primeira leitura também conta
                if (!vigia.continua(citadosEPedidos(r.conteudo(), ctx))) {
                    revogado = true;
                    break;
                }
                mensagens.addObject().put("role", "assistant").set("content", r.conteudo());
                mensagens.addObject().put("role", "user").set("content", executarFerramentas(r.conteudo(), ctx));
                // o que acabou de ser lido passa a ser acompanhado, e não segue ao provedor se o acesso caiu no meio
                if (!vigia.continua(ctx.alunosCitados())) {
                    revogado = true;
                    break;
                }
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

        if (falhou) {
            // sem nenhuma rodada concluída o provedor não consumiu nada: devolve tudo. Com rodadas já consumidas (a falha veio depois,
            // por tempo ou rede), cobra só o que elas custaram: o provedor já nos cobrou por elas.
            long cobrado = gasto.signum() == 0 ? devolvendo(reserva)
                    : creditos.liquidar(reserva, CustoDoAgente.creditos(gasto, propriedades));
            conversas.concluirTurno(turno.mensagemDoAssistenteId(), TEXTO_DA_FALHA, (int) cobrado, ctx);
            throw new AgenteProvedorIndisponivelException();
        }
        long cobrado = creditos.liquidar(reserva, CustoDoAgente.creditos(gasto, propriedades));
        String entregue = revogado ? TEXTO_ACESSO_MUDOU
                : resposta == null || resposta.isBlank() ? TEXTO_SEM_RESPOSTA : resposta;
        conversas.concluirTurno(turno.mensagemDoAssistenteId(), entregue, (int) cobrado, ctx);
        var s = creditos.saldo();
        // o assistente não altera nada: etapas, alterações, cartões e preferência saem vazios (mesmo formato de antes)
        return new RespostaDoAgente(turno.mensagemDoAssistenteId(), entregue, List.of(), List.of(), List.of(), List.of(), null,
                new Creditos(cobrado, s.disponivelTotal(), s.disponivelMensal(), s.saldoAvulso(), s.percentualDisponivel()));
    }

    private long devolvendo(Reserva reserva) {
        creditos.devolver(reserva);
        return 0;
    }

    private Alteracao alteracao(AgenteAlteracao a) {
        List<String> ds = new ArrayList<>();
        json.readTree(a.getDescricoes()).forEach(n -> ds.add(n.asText()));
        return new Alteracao(a.getId(), a.getTipo(), a.getPlanoId(), a.getAlunoId(), ds, a.getDesfeitoEm() != null,
                rascunhos.aPublicar(a.getTipo(), a.getPlanoId()));
    }

    /** O aluno em foco tem de ser de quem pode lê-lo (outra consultoria ou fora do escopo da pessoa = 404). */
    private void conferirAluno(UUID alunoId) {
        if (alunoId == null) return;
        AcessoAtual.exigir("ALUNO_LER");
        escopo.exigir(alunoId); // o detalhe não aplica "só os próprios alunos": nas rotas /alunos quem trava é o filtro
        alunos.detalhe(alunoId);
    }

    private ArrayNode mensagensIniciais(List<AgenteMensagem> historico, String texto, UUID alunoEmFoco) {
        ArrayNode ms = json.createArrayNode();
        for (AgenteMensagem m : historico) {
            if (m.getTexto().isBlank()) continue; // turno que falhou antes de responder
            ms.addObject().put("role", AgenteMensagem.USUARIO.equals(m.getPapel()) ? "user" : "assistant").put("content", m.getTexto());
        }
        String foco = alunoEmFoco == null ? "" : "[Aluno em foco: " + alunoEmFoco + "]\n";
        ms.addObject().put("role", "user").put("content", foco + texto);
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
                blocos.addObject().put("type", "text").put("text", r.conteudo());
                r.anexos().forEach(blocos::add);
            }
            if (r.erro()) res.put("is_error", true);
        }
        return resultados;
    }

    private static List<UUID> citadosEPedidos(ArrayNode conteudo, ContextoDoAgente ctx) {
        List<UUID> ids = new ArrayList<>(ctx.alunosCitados());
        for (JsonNode b : conteudo) {
            if (!"tool_use".equals(b.path("type").asText(""))) continue;
            try {
                ids.add(UUID.fromString(b.path("input").path("alunoId").asText("")));
            } catch (IllegalArgumentException semAluno) {
                // ferramenta sem aluno, ou id inválido (a própria ferramenta recusa)
            }
        }
        return ids;
    }

    private static boolean pedePlano(ArrayNode conteudo) {
        for (JsonNode b : conteudo) {
            if ("tool_use".equals(b.path("type").asText("")) && CatalogoDeFerramentas.DE_PLANO.contains(b.path("name").asText(""))) return true;
        }
        return false;
    }

    private static String textoDe(ArrayNode conteudo) {
        StringBuilder sb = new StringBuilder();
        for (JsonNode b : conteudo) {
            if ("text".equals(b.path("type").asText(""))) sb.append(b.path("text").asText(""));
        }
        return sb.toString().strip();
    }
}
