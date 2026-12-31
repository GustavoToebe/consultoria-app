package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.pagamentos.InscricaoDoPagamento;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * O que a baixa do link pré-aceite muda na inscrição (o único lugar que grava {@code PAGO_ONLINE}). Não cria aluno nem mexe na
 * etapa: aceitar continua sendo um clique da equipe.
 */
@Component
class PagamentoOnlineDaInscricao implements InscricaoDoPagamento {

    private final InscricaoRepository inscricoes;
    private final HistoricoDaInscricao historico;

    private final ApplicationEventPublisher eventos;

    PagamentoOnlineDaInscricao(InscricaoRepository inscricoes, HistoricoDaInscricao historico, ApplicationEventPublisher eventos) {
        this.inscricoes = inscricoes;
        this.historico = historico;
        this.eventos = eventos;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean travar(UUID inscricaoId) {
        return inscricoes.buscarParaAlterar(inscricaoId).isPresent();
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void pagaOnline(UUID inscricaoId, long valorCentavos) {
        Inscricao i = inscricoes.buscarParaAlterar(inscricaoId).orElseThrow();
        String de = i.getPagamento().name();
        i.alterarPagamento(PagamentoInscricao.PAGO_ONLINE, null);
        historico.registrar(i, TipoEvento.PAGAMENTO_ONLINE_CONFIRMADO, de, PagamentoInscricao.PAGO_ONLINE.name(),
                Crm.reais(valorCentavos), null);
        inscricoes.saveAndFlush(i);
        if (i.getSituacao().aberta()) {
            eventos.publishEvent(new AvisosDeInscricao.Aviso(TenantContext.get(), inscricaoId, TipoDePush.INSCRICAO_PAGA,
                    i.getResponsavelId(), false));
        }
    }
}
