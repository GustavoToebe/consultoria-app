package br.com.treinos.api.inscricoes;

import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.pagamentos.InscricaoDoPagamento;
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

    PagamentoOnlineDaInscricao(InscricaoRepository inscricoes, HistoricoDaInscricao historico) {
        this.inscricoes = inscricoes;
        this.historico = historico;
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
    }
}
