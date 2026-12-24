package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * O contato de quem reservou um horário, no CRM de interessados. O e-mail já foi confirmado pelo código, e é por ele (dentro
 * da consultoria) que não se duplica: a inscrição mais nova dele que não esteja recusada nem desistente recebe a nota; sem
 * ela, a inscrição em atendimento com o mesmo WhatsApp (quem pediu "Quero conversar" não informou e-mail); sem nenhuma,
 * nasce uma nova. Sempre na transação (e no tenant) de quem chama, com a consultoria travada.
 */
@Component
public class ContatoDaReserva {

    private final ContatoDaReservaRepository contatos;
    private final InscricaoRepository inscricoes;
    private final InscricaoNotaRepository notas;
    private final HistoricoDaInscricao historico;

    ContatoDaReserva(ContatoDaReservaRepository contatos, InscricaoRepository inscricoes, InscricaoNotaRepository notas,
                     HistoricoDaInscricao historico) {
        this.contatos = contatos;
        this.inscricoes = inscricoes;
        this.notas = notas;
        this.historico = historico;
    }

    /** Devolve a inscrição do contato, já com a nota. */
    @Transactional(propagation = Propagation.MANDATORY)
    public UUID registrar(String nome, String whatsapp, String email, UUID responsavel, String nota) {
        Inscricao inscricao = contatos.doEmail(email).stream()
                .filter(i -> !SituacaoInscricao.ENCERRADAS_SEM_ALUNO.contains(i.getSituacao())).findFirst()
                .or(() -> inscricoes.findFirstByWhatsappAndSituacaoInOrderByCriadaEmDesc(whatsapp,
                        List.of(SituacaoInscricao.NOVA, SituacaoInscricao.EM_CONTATO, SituacaoInscricao.EM_NEGOCIACAO)))
                .orElse(null);
        if (inscricao == null) {
            Inscricao nova = new Inscricao(nome, whatsapp, email, null, null, null, responsavel, null);
            nova.qualificar(null, null, null, null, "reserva-online");
            inscricao = inscricoes.saveAndFlush(nova);
            historico.registrar(inscricao, TipoEvento.CRIADA, null, null, "Reserva pela agenda online", null);
        }
        anotar(inscricao.getId(), nota);
        return inscricao.getId();
    }

    /** Uma linha nas notas; a inscrição que já saiu (retenção) é ignorada. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void anotar(UUID inscricaoId, String nota) {
        if (inscricaoId == null || inscricoes.findById(inscricaoId).isEmpty()) {
            return;
        }
        historico.atividade(inscricaoId);
        notas.save(new InscricaoNota(inscricaoId, null, nota));
    }
}
