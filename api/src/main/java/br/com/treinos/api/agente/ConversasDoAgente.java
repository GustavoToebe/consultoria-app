package br.com.treinos.api.agente;

import br.com.treinos.api.agente.AgenteDtos.ConversaResumo;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente.Publicacao;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Persistência das conversas do assistente (cada chamada, uma transação curta: o orquestrador não segura transação durante a
 * chamada ao provedor). Conversa é só de quem a abriu: de outra pessoa da equipe, ou de outra consultoria, é 404.
 */
@Service
public class ConversasDoAgente {

    /** Quantas mensagens anteriores vão ao modelo como histórico (as mais recentes). */
    static final int HISTORICO_MAXIMO = 12;

    /** Ids e histórico de um turno recém-aberto. */
    public record Turno(UUID mensagemDoUsuarioId, UUID mensagemDoAssistenteId, List<AgenteMensagem> historico) {
    }

    private final AgenteConversaRepository conversas;
    private final AgenteMensagemRepository mensagens;
    private final AgenteAlteracaoRepository alteracoes;
    private final JsonMapper json;

    /** Quantas conversas a lista devolve. shortcut: sem paginação (retenção de 90 dias); paginar se alguém passar disso. */
    static final int LISTA_MAXIMA = 50;
    private static final int TITULO_MAXIMO = 80;

    public ConversasDoAgente(AgenteConversaRepository conversas, AgenteMensagemRepository mensagens, AgenteAlteracaoRepository alteracoes,
                             JsonMapper json) {
        this.conversas = conversas;
        this.mensagens = mensagens;
        this.alteracoes = alteracoes;
        this.json = json;
    }

    /** As conversas da pessoa (nunca as de outra), com o começo do primeiro pedido como título. */
    @Transactional(readOnly = true)
    public List<ConversaResumo> doUsuario(UUID usuarioId) {
        List<AgenteConversa> lista = conversas.doUsuario(usuarioId, Limit.of(LISTA_MAXIMA));
        if (lista.isEmpty()) return List.of();
        Map<UUID, String> titulos = new HashMap<>();
        mensagens.findByConversaIdInAndPapelOrderByCriadoEmAsc(lista.stream().map(AgenteConversa::getId).toList(), AgenteMensagem.USUARIO)
                .forEach(m -> titulos.putIfAbsent(m.getConversaId(), titulo(m.getTexto())));
        return lista.stream().map(c -> new ConversaResumo(c.getId(), titulos.getOrDefault(c.getId(), ""), c.getAlunoContextoId(),
                c.getCriadoEm(), c.getAtualizadoEm())).toList();
    }

    private static String titulo(String texto) {
        String t = texto.strip().replaceAll("\\s+", " ");
        return t.length() <= TITULO_MAXIMO ? t : t.substring(0, TITULO_MAXIMO - 1).stripTrailing() + "…";
    }

    public List<Publicacao> publicacoes(AgenteMensagem m) {
        return m.getPublicacoes() == null ? List.of() : List.of(json.readValue(m.getPublicacoes(), Publicacao[].class));
    }

    /** Planos que a mensagem propôs publicar ou alterou; vazio se ela não é de uma conversa da pessoa. */
    @Transactional(readOnly = true)
    public Set<UUID> planosDaMensagem(UUID mensagemId, UUID usuarioId) {
        AgenteMensagem m = mensagens.findById(mensagemId)
                .filter(x -> conversas.findById(x.getConversaId()).filter(c -> c.getUsuarioId().equals(usuarioId)).isPresent())
                .orElse(null);
        if (m == null) return Set.of();
        Set<UUID> planos = new HashSet<>();
        publicacoes(m).forEach(p -> planos.add(p.planoId()));
        alteracoes.findByMensagemId(mensagemId).forEach(a -> planos.add(a.getPlanoId()));
        return planos;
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

    @Transactional(readOnly = true)
    public List<AgenteAlteracao> alteracoesDe(List<UUID> mensagemIds) {
        return mensagemIds.isEmpty() ? List.of() : alteracoes.findByMensagemIdIn(mensagemIds);
    }

    /** A conversa a que a alteração pertence é do usuário? (404 se não: o Desfazer não vale para a conversa de outra pessoa.) */
    @Transactional(readOnly = true)
    public AgenteAlteracao alteracaoDoUsuario(UUID alteracaoId, UUID usuarioId) {
        AgenteAlteracao a = alteracoes.findById(alteracaoId).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        AgenteMensagem m = mensagens.findById(a.getMensagemId()).orElseThrow(() -> new NaoEncontradoException("Alteração não encontrada."));
        exigir(m.getConversaId(), usuarioId);
        return a;
    }

    /** Grava a pergunta e uma resposta ainda vazia (as alterações apontam para o id dela desde a primeira ferramenta). */
    @Transactional
    public Turno abrirTurno(UUID conversaId, String texto, UUID alunoContextoId) {
        Instant agora = Instant.now();
        AgenteConversa c = conversas.findById(conversaId).orElseThrow(() -> new NaoEncontradoException("Conversa não encontrada."));
        List<AgenteMensagem> anteriores = mensagens.findByConversaIdOrderByCriadoEmAsc(conversaId);
        List<AgenteMensagem> recentes = anteriores.subList(Math.max(0, anteriores.size() - HISTORICO_MAXIMO), anteriores.size());
        AgenteMensagem pergunta = mensagens.save(new AgenteMensagem(conversaId, alunoContextoId, AgenteMensagem.USUARIO, texto, agora));
        AgenteMensagem resposta = mensagens.save(new AgenteMensagem(conversaId, alunoContextoId, AgenteMensagem.ASSISTENTE, "", agora.plusMillis(1)));
        c.tocar(alunoContextoId, agora);
        conversas.save(c);
        return new Turno(pergunta.getId(), resposta.getId(), List.copyOf(recentes));
    }

    @Transactional
    public void concluirTurno(UUID mensagemDoAssistenteId, String texto, int creditos, ContextoDoAgente ctx) {
        mensagens.findById(mensagemDoAssistenteId).ifPresent(m -> m.concluir(texto, creditos,
                ctx.publicacoes().isEmpty() ? null : json.writeValueAsString(ctx.publicacoes()),
                ctx.alunosCitados().isEmpty() ? null : json.writeValueAsString(ctx.alunosCitados())));
    }

    @Transactional(readOnly = true)
    public List<AgenteAlteracao> alteracoesDaMensagem(UUID mensagemId) {
        return alteracoes.findByMensagemId(mensagemId);
    }

    /**
     * Retenção: apaga as mensagens escritas antes do limite (alterações em cascata) e depois as conversas antigas que ficaram sem
     * mensagem; devolve quantas conversas saíram. Do tenant atual.
     */
    @Transactional
    public int apagarAntesDe(Instant limite) {
        mensagens.apagarAntesDe(limite);
        return conversas.apagarVaziasAntesDe(limite);
    }

}
