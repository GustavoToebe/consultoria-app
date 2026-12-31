package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.MuitasRequisicoesException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * O contato de quem reservou um horário, no CRM de interessados. O e-mail já foi confirmado pelo código, e é por ele (dentro
 * da consultoria) que não se duplica: a inscrição mais nova dele que não esteja recusada nem desistente recebe a nota; sem
 * ela, a inscrição em atendimento SEM e-mail com o mesmo WhatsApp (quem pediu "Quero conversar"), que passa a ter o e-mail
 * confirmado; sem nenhuma, nasce uma nova, até um teto por dia à parte do teto do link de inscrição. Sempre na transação
 * (e no tenant) de quem chama, com a consultoria travada.
 */
@Component
public class ContatoDaReserva {

    private final ContatoDaReservaRepository contatos;
    private final InscricaoRepository inscricoes;
    private final InscricaoNotaRepository notas;
    private final HistoricoDaInscricao historico;
    private final int novasPorDia;
    private final ApplicationEventPublisher eventos;

    ContatoDaReserva(ContatoDaReservaRepository contatos, InscricaoRepository inscricoes, InscricaoNotaRepository notas,
                     HistoricoDaInscricao historico, ApplicationEventPublisher eventos,
                     @Value("${treinos.limites.reserva-inscricao-consultoria-dia:50}") int novasPorDia) {
        this.eventos = eventos;
        this.novasPorDia = novasPorDia;
        this.contatos = contatos;
        this.inscricoes = inscricoes;
        this.notas = notas;
        this.historico = historico;
    }

    /** Devolve a inscrição do contato, já com a nota. */
    @Transactional(propagation = Propagation.MANDATORY)
    public UUID registrar(String nome, String whatsapp, String email, UUID responsavel, String nota, String ciencia) {
        Inscricao inscricao = contatos.doEmail(email).stream()
                .filter(i -> !SituacaoInscricao.ENCERRADAS_SEM_ALUNO.contains(i.getSituacao())).findFirst()
                .or(() -> contatos.semEmail(whatsapp,
                        List.of(SituacaoInscricao.NOVA, SituacaoInscricao.EM_CONTATO, SituacaoInscricao.EM_NEGOCIACAO))
                        .stream().findFirst().map(i -> {
                            i.confirmarEmail(email);
                            return i;
                        }))
                .orElse(null);
        if (inscricao == null) {
            if (contatos.criadasDesde(Crm.ORIGEM_DA_RESERVA, Instant.now().minus(Duration.ofHours(24))) >= novasPorDia) {
                throw new MuitasRequisicoesException(Duration.ofHours(24).toSeconds());
            }
            Inscricao nova = new Inscricao(nome, whatsapp, email, null, null, ciencia, responsavel, null);
            nova.qualificar(null, null, null, null, Crm.ORIGEM_DA_RESERVA);
            inscricao = inscricoes.saveAndFlush(nova);
            historico.registrar(inscricao, TipoEvento.CRIADA, null, null, "Reserva pela agenda online", null);
            // Só o interessado que nasce aqui avisa: quem já está no CRM reservando de novo, não.
            eventos.publishEvent(new AvisosDeInscricao.Aviso(TenantContext.get(), inscricao.getId(), TipoDePush.INSCRICAO_NOVA,
                    inscricao.getResponsavelId(), false));
        }
        inscricao.registrarCiencia(ciencia); // só grava em quem ainda não tem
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
