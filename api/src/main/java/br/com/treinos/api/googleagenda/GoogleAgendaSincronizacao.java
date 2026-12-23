package br.com.treinos.api.googleagenda;

import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.equipe.PermissoesDoUsuario;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Compromisso;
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
import java.util.stream.Collectors;

/**
 * O job do Google Agenda. Cada rodada, só com {@code TREINOS_GOOGLE_AGENDA_HABILITADO}: encerra o que foi desconectado (ou de
 * membro desativado) e envia a fila, lendo o estado ATUAL de cada compromisso: está marcado para o membro = grava o evento;
 * apagado, cancelado, de outro responsável ou membro sem {@code AGENDA_LER} = apaga. O id do evento é o do compromisso, então
 * repetir nunca duplica. Toda chamada ao Google é fora de transação e o log só leva o motivo curto.
 */
@Component
public class GoogleAgendaSincronizacao {

    private static final Logger LOG = LoggerFactory.getLogger(GoogleAgendaSincronizacao.class);

    static final int LOTE = 50;
    static final int RESERVA_EM_SEGUNDOS = 600;
    static final int TENTATIVAS = 20;

    private final GoogleAgendaRepositorio repositorio;
    private final GoogleAgendaService servico;
    private final GoogleCliente google;
    private final GoogleAgendaProperties propriedades;
    private final UsuarioRepository usuarios;
    private final PermissoesDoUsuario permissoes;
    private final TransactionTemplate transacao;

    GoogleAgendaSincronizacao(GoogleAgendaRepositorio repositorio, GoogleAgendaService servico, GoogleCliente google,
                              GoogleAgendaProperties propriedades, UsuarioRepository usuarios, PermissoesDoUsuario permissoes,
                              PlatformTransactionManager transacoes) {
        this.repositorio = repositorio;
        this.servico = servico;
        this.google = google;
        this.propriedades = propriedades;
        this.usuarios = usuarios;
        this.permissoes = permissoes;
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
        repositorio.paraEncerrar(LOTE).forEach(servico::encerrar);
        List<Item> lote = transacao.execute(s -> repositorio.reservar(LOTE, RESERVA_EM_SEGUNDOS));
        Map<java.util.UUID, List<Item>> porConexao = lote.stream().collect(Collectors.groupingBy(Item::conexaoId));
        porConexao.values().forEach(this::enviar);
    }

    private void enviar(List<Item> itens) {
        Conexao c = repositorio.porId(itens.getFirst().consultoriaId(), itens.getFirst().conexaoId()).orElse(null);
        if (c == null || !c.conectada()) {
            itens.forEach(repositorio::concluir);
            return;
        }
        String acesso;
        boolean veAAgenda;
        try {
            acesso = google.renovar(servico.decifrar(c));
            veAAgenda = veAAgenda(c);
        } catch (GoogleCliente.Revogado e) {
            repositorio.interromper(c, e.getMessage());
            return;
        } catch (RuntimeException e) {
            LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
            itens.forEach(i -> repositorio.falhou(i, TENTATIVAS));
            return;
        }
        for (Item item : itens) {
            try {
                String eventoId = item.compromissoId().toString().replace("-", "");
                Compromisso k = veAAgenda
                        ? repositorio.paraEnviar(c.consultoriaId(), c.usuarioId(), item.compromissoId()).orElse(null) : null;
                if (k == null) {
                    google.apagarEvento(acesso, c.agendaId(), eventoId);
                } else {
                    google.gravarEvento(acesso, c.agendaId(), evento(eventoId, k));
                }
                repositorio.concluir(item);
            } catch (GoogleCliente.AgendaNaoEncontrada e) {
                servico.revogarSemFalhar(servico.decifrar(c));
                repositorio.interromper(c, e.getMessage());
                return;
            } catch (RuntimeException e) {
                LOG.warn("Google Agenda não sincronizado ({}).", GoogleAgendaService.motivo(e));
                repositorio.falhou(item, TENTATIVAS);
            }
        }
    }

    /** O único ponto que monta o que sai do app: título só com o tipo, sem nome de aluno, observação ou contato. */
    static GoogleCliente.Evento evento(String id, Compromisso k) {
        String titulo = switch (k.tipo()) {
            case "CONSULTA" -> "Consulta";
            case "RETORNO" -> "Retorno";
            case "AVALIACAO" -> "Avaliação";
            default -> "Compromisso";
        };
        return new GoogleCliente.Evento(id, titulo, k.local(), k.link() == null ? null : "Link da chamada: " + k.link(),
                k.inicio(), k.fim());
    }

    /** Permissão vem do banco: quem perdeu a Agenda deixa de recebê-la no Google. */
    private boolean veAAgenda(Conexao c) {
        return TenantContext.executarComo(c.consultoriaId(), () -> transacao.execute(s -> usuarios.findById(c.usuarioId())
                .filter(u -> c.consultoriaId().equals(u.getConsultoriaId()) && u.isAtivo())
                .map(u -> permissoes.codigos(u).contains("AGENDA_LER")).orElse(false)));
    }
}
