package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.ReservaDtos.ReservaExportada;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Os dados pessoais de quem reservou, para a privacidade e a retenção: exportar e apagar as reservas de um aluno (pela
 * inscrição que virou ele e pelos e-mails dele) e tirar o nome do evento na agenda do profissional.
 */
@Service
public class ReservaDoAluno {

    private final ReservaRepository reservas;
    private final ReservaLinkRepository links;
    private final EventoAgendaRepository eventos;
    private final ExcecaoDeEventoRepository excecoes;

    public ReservaDoAluno(ReservaRepository reservas, ReservaLinkRepository links, EventoAgendaRepository eventos,
                          ExcecaoDeEventoRepository excecoes) {
        this.reservas = reservas;
        this.links = links;
        this.eventos = eventos;
        this.excecoes = excecoes;
    }

    @Transactional(readOnly = true)
    public List<ReservaExportada> exportar(UUID inscricaoId, String... emails) {
        return daPessoa(inscricaoId, emails).stream().map(r -> new ReservaExportada(r.getCriadaEm(),
                links.findById(r.getLinkId()).map(ReservaLink::getNome).orElse(null), r.getInicio(), r.getFim(),
                r.getSituacao().name(), r.getNome(), r.getWhatsapp(), r.getEmail(), r.getCienciaTexto())).toList();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID inscricaoId, String... emails) {
        List<Reserva> dele = daPessoa(inscricaoId, emails);
        dele.forEach(this::tirarNome);
        reservas.deleteAll(dele);
        reservas.flush();
    }

    private List<Reserva> daPessoa(UUID inscricaoId, String... emails) {
        List<String> lista = new ArrayList<>(Stream.of(emails).filter(Objects::nonNull)
                .map(e -> e.strip().toLowerCase(Locale.ROOT)).filter(e -> !e.isEmpty()).toList());
        lista.add(""); // a lista do "in" nunca fica vazia
        return reservas.daPessoa(inscricaoId, lista);
    }

    /**
     * Tira o nome do evento da reserva e das cópias dele (série dividida pelo treinador: mesmo profissional e mesmo título,
     * sem reserva própria), inclusive dos títulos trocados numa ocorrência.
     */
    void tirarNome(Reserva reserva) {
        Set<UUID> deOutras = new HashSet<>(reservas.eventosDeReservas());
        deOutras.remove(reserva.getEventoId());
        List<EventoAgenda> dele = new ArrayList<>(eventos.findByDonoIdAndTitulo(reserva.getMembroId(),
                ReservaPublicaService.titulo(reserva.getNome())));
        if (reserva.getEventoId() != null) {
            eventos.findById(reserva.getEventoId()).filter(e -> !dele.contains(e)).ifPresent(dele::add);
        }
        for (EventoAgenda e : dele) {
            if (deOutras.contains(e.getId())) {
                continue;
            }
            e.definirConteudo(e.getAgendaId(), "Reserva", e.getDescricao(), e.getLocal(), e.getDataInicio(), e.getHoraInicio(),
                    e.getDuracaoMinutos());
            excecoes.findByEventoId(e.getId()).forEach(ExcecaoDeEvento::esquecerTitulo);
        }
    }
}
