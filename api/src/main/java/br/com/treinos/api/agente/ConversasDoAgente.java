package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.AgenteDtos.RegistroExportado;
import br.com.treinos.api.agente.CreditosDoAgente.Reserva;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Persistência das conversas do assistente (cada chamada, uma transação curta: o orquestrador não segura transação durante a
 * chamada ao provedor). Conversa é só de quem a abriu: de outra pessoa da equipe, ou de outra consultoria, é 404.
 */
@Service
public class ConversasDoAgente {

    /** Quantas mensagens anteriores vão ao modelo como histórico (as mais recentes). */
    static final int HISTORICO_MAXIMO = 12;

    /** Ids, histórico e créditos reservados de um turno recém-aberto. */
    public record Turno(UUID mensagemDoUsuarioId, UUID mensagemDoAssistenteId, List<AgenteMensagem> historico, Reserva reserva) {
    }

    private final AgenteConversaRepository conversas;
    private final AgenteMensagemRepository mensagens;
    private final AgenteAlteracaoRepository alteracoes;
    private final AgenteEnvolvidosRepository envolvidos;
    private final UsuarioRepository usuarios;
    private final CreditosDoAgente creditos;
    private final JsonMapper json;

    /** Quantas conversas a lista devolve. shortcut: sem paginação (retenção de 90 dias); paginar se alguém passar disso. */
    static final int LISTA_MAXIMA = 50;
    private static final int TITULO_MAXIMO = 80;

    public ConversasDoAgente(AgenteConversaRepository conversas, AgenteMensagemRepository mensagens, AgenteAlteracaoRepository alteracoes,
                             AgenteEnvolvidosRepository envolvidos, UsuarioRepository usuarios, CreditosDoAgente creditos,
                             JsonMapper json) {
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.alteracoes = alteracoes;
        this.envolvidos = envolvidos;
        this.usuarios = usuarios;
        this.creditos = creditos;
        this.json = json;
    }

    /** As conversas da pessoa (nunca as de outra), com o começo do primeiro pedido como título. */
    @Transactional(readOnly = true)
    public List<ConversaResumo> doUsuario(UUID usuarioId) {
        // com a trava quem chama ainda descarta as trancadas e só então corta em LISTA_MAXIMA
        // shortcut: sem limite na consulta (a retenção de 90 dias segura o tamanho); paginar se pesar.
        List<AgenteConversa> lista = conversas.doUsuario(usuarioId,
                AlunosDoEscopo.ativo() ? Limit.unlimited() : Limit.of(LISTA_MAXIMA));
        if (lista.isEmpty()) return List.of();
        Map<UUID, String> titulos = new HashMap<>();
        mensagens.findByConversaIdInAndPapelOrderByCriadoEmAsc(lista.stream().map(AgenteConversa::getId).toList(), AgenteMensagem.USUARIO)
                .forEach(m -> titulos.putIfAbsent(m.getConversaId(), titulo(m.getTexto())));
        return lista.stream().map(c -> new ConversaResumo(c.getId(), titulos.getOrDefault(c.getId(), ""), c.getAlunoContextoId(),
                c.getCriadoEm(), c.getAtualizadoEm(), false)).toList();
    }

    private static String titulo(String texto) {
        String t = texto.strip().replaceAll("\\s+", " ");
        return t.length() <= TITULO_MAXIMO ? t : t.substring(0, TITULO_MAXIMO - 1).stripTrailing() + "…";
    }

    @Transactional
    public AgenteConversa criar(UUID usuarioId, UUID alunoContextoId) {
        return conversas.save(new AgenteConversa(usuarioId, alunoContextoId, Instant.now()));
    }

    @Transactional(readOnly = true)
    public AgenteConversa exigir(UUID conversaId, UUID usuarioId) {
        return conversas.findById(conversaId).filter(c -> c.getUsuarioId().equals(usuarioId))
                .orElseThrow(() -> new NaoEncontradoException("Conversa não encontrada."));
    }

    @Transactional(readOnly = true)
    public List<AgenteMensagem> mensagens(UUID conversaId, UUID usuarioId) {
        exigir(conversaId, usuarioId);
        return mensagens.findByConversaIdOrderByCriadoEmAsc(conversaId);
    }

    /** A conversa a que a alteração pertence, se for do usuário (404 se não: o Desfazer não vale para a conversa de outra pessoa). */
    @Transactional(readOnly = true)
    public UUID conversaDaAlteracao(UUID alteracaoId, UUID usuarioId) {
        AgenteAlteracao a = alteracoes.findById(alteracaoId).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        AgenteMensagem m = mensagens.findById(a.getMensagemId()).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        exigir(m.getConversaId(), usuarioId);
        return m.getConversaId();
    }

    public void pedirParada(UUID conversaId, UUID pedidoId) {
        conversas.pedirParada(conversaId, pedidoId);
    }

    @Transactional(readOnly = true)
    public boolean paradaPedida(UUID conversaId, UUID pedidoId) {
        return conversas.paradasPedidas(conversaId, pedidoId) > 0;
    }

    public void esquecerParada(UUID conversaId, UUID pedidoId) {
        conversas.esquecerParada(conversaId, pedidoId);
    }

    /**
     * A resposta já dada a este pedido, para devolvê-la sem cobrar de novo. Turno que morreu sem resultado solta o id e o
     * pedido é processado outra vez (o que falhou já o soltou ao concluir). Quem chama tem o turno da conversa.
     */
    @Transactional
    public Optional<AgenteMensagem> respostaDoPedido(UUID conversaId, UUID pedidoId) {
        Optional<AgenteMensagem> m = mensagens.findByConversaIdAndPedidoId(conversaId, pedidoId);
        if (m.isPresent() && m.get().getResultado() == null) {
            m.get().soltarPedido();
            return Optional.empty();
        }
        return m;
    }

    /** A conversa de uma resposta que a pessoa pode avaliar: dela e já concluída; o resto é 404. */
    @Transactional(readOnly = true)
    public UUID conversaDaResposta(UUID mensagemId, UUID usuarioId) {
        AgenteMensagem m = mensagens.findById(mensagemId)
                .filter(x -> AgenteMensagem.ASSISTENTE.equals(x.getPapel()) && x.getResultado() != null)
                .orElseThrow(() -> new NaoEncontradoException("Resposta não encontrada."));
        exigir(m.getConversaId(), usuarioId);
        return m.getConversaId();
    }

    @Transactional
    public void avaliar(UUID mensagemId, boolean ajudou, AgenteMensagem.MotivoDaAvaliacao motivo, String comentario) {
        mensagens.findById(mensagemId).ifPresent(m -> m.avaliar(ajudou, motivo, comentario));
    }

    @Transactional(readOnly = true)
    public long abusosDesde(UUID usuarioId, Instant desde) {
        return mensagens.abusosDesde(usuarioId, desde);
    }

    /** As conversas e propostas que tratam do aluno, para a exportação dele: só data, quem, tipo e situação, nunca o texto. */
    @Transactional(readOnly = true)
    public List<RegistroExportado> exportarDoAluno(UUID alunoId) {
        Instant agora = Instant.now();
        return Stream.concat(
                envolvidos.conversasDoAluno(alunoId, alunoId.toString()).stream()
                        .map(l -> new RegistroExportado("CONVERSA", (Instant) l[0], (String) l[1], null)),
                envolvidos.propostasDoAluno(alunoId).stream().map(l -> {
                    var situacao = (PropostaDePlano.Situacao) l[3];
                    boolean vencida = situacao == PropostaDePlano.Situacao.ABERTA && !agora.isBefore((Instant) l[4]);
                    return new RegistroExportado("PROPOSTA_DE_" + l[2], (Instant) l[0], (String) l[1],
                            vencida ? "VENCIDA" : situacao.name());
                })).toList();
    }

    /** Um turno por conversa e por pessoa; vazio = já há um em andamento. Devolve a chave para {@link #soltarTurno}. */
    @Transactional
    public Optional<Instant> pegarTurno(UUID conversaId, UUID usuarioId, Duration duracao) {
        // sem a trava na linha da pessoa, dois turnos dela em conversas diferentes passariam juntos pelo "not exists"
        usuarios.buscarParaAlterar(usuarioId);
        return conversas.pegarTurno(conversaId, usuarioId, Instant.now(), duracao);
    }

    @Transactional
    public void soltarTurno(UUID conversaId, Instant chave) {
        conversas.soltarTurno(conversaId, chave);
    }

    /**
     * Devolve a reserva de turno que passou do prazo sem acertá-la (deploy no meio, falha ao gravar). Do tenant atual.
     * shortcut: só roda quando alguém da consultoria consulta o saldo ou envia; rotina própria se isso deixar saldo preso.
     */
    @Transactional
    public void devolverReservasVencidas(Duration validade) {
        creditos.devolverLeiturasVencidas(); // as da leitura com IA têm prazo próprio
        Instant limite = Instant.now().minus(validade);
        if (!mensagens.existsByReservaCicloNotNullAndCriadoEmBefore(limite)) return;
        creditos.travar(); // antes de ler as linhas: quem chega depois já as vê sem a reserva
        mensagens.comReservaAntesDe(limite).forEach(m -> creditos.devolver(m.retirarReserva()));
    }

    /**
     * Reserva os créditos e grava a pergunta e uma resposta ainda vazia, com a reserva, tudo junto (sem saldo, 409 e nada fica).
     * {@code minimo}: uma chamada da força; {@code escolhida}: a pedida nesta conversa, gravada só se o turno abrir.
     */
    @Transactional
    public Turno abrirTurno(UUID conversaId, String texto, UUID alunoContextoId, Duration validade, ForcaDoOver forca,
                            long minimo, ForcaDoOver escolhida) {
        return abrirTurno(conversaId, texto, alunoContextoId, validade, forca, minimo, escolhida, null);
    }

    @Transactional
    public Turno abrirTurno(UUID conversaId, String texto, UUID alunoContextoId, Duration validade, ForcaDoOver forca,
                            long minimo, ForcaDoOver escolhida, UUID pedidoId) {
        devolverReservasVencidas(validade);
        // antes da conferência do mínimo: ler o saldo sem a trava deixaria outro pedido gastá-lo no meio
        creditos.travar();
        creditos.exigirParaAForca(forca, minimo);
        Reserva reserva = creditos.reservarMensagem();
        Instant agora = Instant.now();
        AgenteConversa c = conversas.findById(conversaId).orElseThrow(() -> new NaoEncontradoException("Conversa não encontrada."));
        List<AgenteMensagem> anteriores = mensagens.findByConversaIdOrderByCriadoEmAsc(conversaId);
        List<AgenteMensagem> recentes = anteriores.subList(Math.max(0, anteriores.size() - HISTORICO_MAXIMO), anteriores.size());
        AgenteMensagem pergunta = mensagens.save(new AgenteMensagem(conversaId, alunoContextoId, AgenteMensagem.USUARIO, texto, agora));
        AgenteMensagem resposta = mensagens.save(new AgenteMensagem(conversaId, alunoContextoId, AgenteMensagem.ASSISTENTE, "", agora.plusMillis(1)));
        resposta.reservar(reserva);
        resposta.pedir(pedidoId);
        c.tocar(alunoContextoId, agora);
        if (escolhida != null) c.escolher(escolhida);
        conversas.save(c);
        return new Turno(pergunta.getId(), resposta.getId(), List.copyOf(recentes), reserva);
    }

    /**
     * Acerta os créditos e grava a resposta com a proveniência (o que ela exige para ser lida) e as métricas, sem texto, tudo junto.
     * {@code semCusto}: o provedor não consumiu nada e a reserva volta inteira. Devolve quantos créditos a mensagem custou.
     */
    @Transactional
    public long concluirTurno(UUID mensagemDoAssistenteId, String texto, Reserva reserva, boolean semCusto, long custoEmCreditos,
                              ContextoDoAgente ctx, AgenteMensagem.Resultado resultado, long duracaoMs, BigDecimal custoUsd,
                              Duration validade, AgenteMensagem.Medidas medidas) {
        creditos.travar();
        AgenteMensagem m = mensagens.findById(mensagemDoAssistenteId).orElse(null); // nula: a conversa saiu no meio do turno
        // sem a linha, só vale a reserva em memória dentro do prazo: depois dele ela pode já ter voltado (devolveria em dobro)
        Reserva gravada = m == null ? (duracaoMs < validade.toMillis() ? reserva : null) : m.retirarReserva();
        // sem reserva na linha, o turno passou do prazo e ela já voltou: cobra o custo sem devolver de novo
        Reserva aberta = gravada != null ? gravada : new Reserva(0, 0, reserva.cicloInicio());
        long cobrado = 0;
        if (semCusto) creditos.devolver(aberta);
        else cobrado = creditos.liquidar(aberta, custoEmCreditos);
        AgenteMensagem.Modo modo = resultado == AgenteMensagem.Resultado.FORA || resultado == AgenteMensagem.Resultado.ABUSO
                ? AgenteMensagem.Modo.FORA : ctx.temPrevia() ? AgenteMensagem.Modo.PROPOR
                : ctx.operacoes().equals(Set.of(OperacaoDoAgente.BUSCAR_AJUDA)) ? AgenteMensagem.Modo.AJUDA : AgenteMensagem.Modo.CONSULTA;
        if (m != null) {
            m.concluir(texto, (int) cobrado,
                    ctx.alunosCitados().isEmpty() ? null : json.writeValueAsString(ctx.alunosCitados()));
            m.citar(ctx.citacoes().isEmpty() ? null : json.writeValueAsString(ctx.citacoes()));
            m.provar(json.writeValueAsString(ctx.permissoesExigidas()), json.writeValueAsString(ctx.sensibilidades()));
            m.medir(modo, resultado, duracaoMs, custoUsd);
            m.registrar(medidas, json.writeValueAsString(ctx.operacoes().stream().map(OperacaoDoAgente::nome).sorted().toList()));
            if (resultado == AgenteMensagem.Resultado.FALHA) m.soltarPedido();
        }
        return cobrado;
    }

    /** Troca o texto de uma resposta já concluída (a proposta que ela anunciava não pôde ser gravada). */
    @Transactional
    public void reescrever(UUID mensagemId, String texto) {
        mensagens.findById(mensagemId).ifPresent(m -> m.reescrever(texto));
    }

    /**
     * Retenção: apaga as mensagens escritas antes do limite (alterações em cascata) e depois as conversas antigas que ficaram sem
     * mensagem; devolve quantas conversas saíram. Do tenant atual.
     */
    @Transactional
    public int apagarAntesDe(Instant limite) {
        devolverReservasVencidas(Duration.between(limite, Instant.now())); // a linha leva a reserva junto: devolve antes
        mensagens.apagarAntesDe(limite);
        return conversas.apagarVaziasAntesDe(limite);
    }

}
