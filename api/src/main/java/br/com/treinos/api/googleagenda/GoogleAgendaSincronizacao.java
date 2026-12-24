package br.com.treinos.api.googleagenda;

import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Conexao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Item;
import br.com.treinos.api.tenant.TenantContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O job do Google Agenda. Cada rodada, só com {@code TREINOS_GOOGLE_AGENDA_HABILITADO}: encerra o que foi desconectado, o de
 * membro desativado ou sem {@code AGENDA_LER} e o de consultoria cancelada, e envia a fila (de consultoria suspensa ela
 * espera), lendo o estado ATUAL de cada item (compromisso, evento pessoal, ocorrência alterada ou retorno de interessado):
 * ainda é do membro = grava o evento; apagado, cancelado, concluído ou de outra pessoa = apaga. O id do evento é o do
 * item, então repetir nunca duplica. O que vai é montado só em {@link EventosDoGoogle}. Toda chamada ao Google é fora de
 * transação e o log só leva o motivo curto.
 */
@Component
public class GoogleAgendaSincronizacao {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaSincronizacao.class);

    static final int LOTE = 20;
    static final int RESERVA_EM_SEGUNDOS = 600;
    static final int TENTATIVAS = 20;

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleAgendaService servico;
    private final GoogleCliente google;
    private final GoogleAgendaProperties propriedades;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final ContaLocalRepositorio contas;
    private final TransactionTemplate transacao;

    GoogleAgendaSincronizacao(GoogleAgendaRepositorio repositorio, GoogleAgendaService servico, GoogleCliente google,
                              GoogleAgendaProperties propriedades, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                              ContaLocalRepositorio contas, PlatformTransactionManager transacoes) {
        this.repositorio = repositorio;
        this.servico = servico;
        this.google = google;
        this.propriedades = propriedades;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
        this.contas = contas;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
    void rodarAgendado() {
        if (!propriedades.envioAgendado()) {
            return;
        }
        try {
            rodar();
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda falhou ({}).", GoogleAgendaService.motivo(e));
        }
    }

    /** Uma rodada. Chave desligada = não faz nada. Os testes a chamam à mão. */
    public void rodar() {
        if (!propriedades.habilitado()) {
            return;
        }
        // shortcut: confere todas as ligadas a cada rodada; com milhares de conexões, virar SQL ou espaçar.
        repositorio.conectadas().forEach(this::marcarSeNaoPodeMais);
        repositorio.paraEncerrar(LOTE).forEach(servico::encerrar);
        List<Item> lote = transacao.execute(s -> repositorio.reservar(LOTE, RESERVA_EM_SEGUNDOS));
        Map<UUID, List<Item>> porConexao = lote.stream().collect(Collectors.groupingBy(Item::conexaoId));
        porConexao.values().forEach(this::enviar);
    }

    private void marcarSeNaoPodeMais(Conexao c) {
        try {
            boolean cancelada = contas.direitos(c.consultoriaId()).map(d -> "CANCELADA".equals(d.situacao())).orElse(false);
            if (cancelada || !veAAgenda(c)) {
                transacao.executeWithoutResult(s -> repositorio.pedirEncerramento(c.consultoriaId(), c.id()));
            }
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não conferido ({}).", GoogleAgendaService.motivo(e));
        }
    }

    private void enviar(List<Item> itens) {
        Conexao c = repositorio.porId(itens.getFirst().consultoriaId(), itens.getFirst().conexaoId()).orElse(null);
        if (c == null || !c.conectada()) {
            return; // desligou depois do arrendamento: a fila espera (ou sai junto com a conexão)
        }
        String acesso;
        try {
            acesso = google.renovar(servico.decifrar(c));
        } catch (GoogleCliente.Revogado e) {
            repositorio.interromper(c, e.getMessage(), true);
            return;
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
            itens.forEach(i -> repositorio.falhou(i, TENTATIVAS));
            return;
        }
        for (int i = 0; i < itens.size(); i++) {
            Item item = itens.get(i);
            try {
                String eventoId = item.compromissoId().toString().replace("-", "");
                GoogleCliente.Evento evento = evento(c, item, eventoId).orElse(null);
                if (evento == null) {
                    google.apagarEvento(acesso, c.agendaId(), eventoId);
                } else {
                    google.gravarEvento(acesso, c.agendaId(), evento);
                }
                repositorio.concluir(item);
            } catch (GoogleCliente.AgendaNaoEncontrada e) {
                servico.revogarSemFalhar(servico.decifrar(c));
                repositorio.interromper(c, e.getMessage(), false);
                return;
            } catch (GoogleCliente.Indisponivel e) {
                // Google fora ou lento: não gasta o tempo máximo em cada item restante desta conexão.
                LOG.warn("Google Agenda não sincronizado ({}).", e.getMessage());
                itens.subList(i, itens.size()).forEach(r -> repositorio.falhou(r, TENTATIVAS));
                return;
            } catch (RuntimeException e) {
                LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
                repositorio.falhou(item, TENTATIVAS);
            }
        }
    }

    /** O que deve estar no Google deste membro, pelo estado atual; vazio = não deve estar. */
    private Optional<GoogleCliente.Evento> evento(Conexao c, Item item, String eventoId) {
        UUID consultoria = c.consultoriaId();
        UUID id = item.compromissoId();
        return switch (item.origem()) {
            case "EVENTO" -> repositorio.serie(consultoria, c.usuarioId(), id).flatMap(s -> {
                var excecoes = repositorio.excecoes(consultoria, id);
                return EventosDoGoogle.temOcorrencia(s, excecoes)
                        ? Optional.of(EventosDoGoogle.serie(eventoId, s, excecoes)) : Optional.empty();
            });
            case "OCORRENCIA" -> repositorio.ocorrencia(consultoria, c.usuarioId(), id)
                    .filter(o -> EventosDoGoogle.muda(o.excecao()))
                    .map(o -> EventosDoGoogle.ocorrencia(eventoId, o.serie(), o.excecao()));
            case "RETORNO" -> repositorio.retorno(consultoria, c.usuarioId(), id)
                    .map(data -> EventosDoGoogle.retorno(eventoId, data));
            default -> repositorio.compromisso(consultoria, c.usuarioId(), id)
                    .map(k -> EventosDoGoogle.compromisso(eventoId, k));
        };
    }

    /** Permissão vem do banco: quem perdeu a Agenda deixa de recebê-la no Google. */
    private boolean veAAgenda(Conexao c) {
        return TenantContext.executarComo(c.consultoriaId(), () -> transacao.execute(s -> usuarios.findById(c.usuarioId())
                .filter(u -> c.consultoriaId().equals(u.getConsultoriaId()) && u.isAtivo())
                .map(u -> permissoes.codigos(u).contains("AGENDA_LER")).orElse(false)));
    }
}
