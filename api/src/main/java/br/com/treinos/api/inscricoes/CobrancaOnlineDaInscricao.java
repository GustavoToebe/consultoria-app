package br.com.treinos.api.inscricoes;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.inscricoes.Crm.TipoEvento;
import br.com.treinos.api.inscricoes.InscricaoDtos.GerarCobrancaOnlineRequest;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import br.com.treinos.api.pagamentos.LinkPreAceiteService;
import br.com.treinos.api.pagamentos.LinkPreAceiteService.Gerado;
import br.com.treinos.api.pagamentos.LinkPreAceiteService.Pedido;
import br.com.treinos.api.pagamentos.LinkPreAceiteService.Preparo;
import br.com.treinos.api.pagamentos.PagamentosDtos;
import br.com.treinos.api.pagamentos.PlanoComercial;
import br.com.treinos.api.pagamentos.PlanoComercialRepository;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.UUID;

/**
 * Link de pagamento antes do aceite: gerar e cancelar. Gerar são três passos, com o HTTP fora de transação; a versão da inscrição
 * é conferida nos dois lados da chamada (e sobe a cada link), então o clique duplo gera um link só e o segundo é descartado.
 * O valor é o da proposta ou o do plano, nunca o do corpo. Auditoria sem valor, link nem nome.
 */
@Service
public class CobrancaOnlineDaInscricao {

    private final InscricaoRepository inscricoes;
    private final HistoricoDaInscricao historico;
    private final DetalheDaInscricao detalhes;
    private final PlanoComercialRepository planos;
    private final LinkPreAceiteService links;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;

    CobrancaOnlineDaInscricao(InscricaoRepository inscricoes, HistoricoDaInscricao historico, DetalheDaInscricao detalhes,
                              PlanoComercialRepository planos, LinkPreAceiteService links, Auditoria auditoria,
                              PlatformTransactionManager transacoes) {
        this.inscricoes = inscricoes;
        this.historico = historico;
        this.detalhes = detalhes;
        this.planos = planos;
        this.links = links;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public InscricaoDetalhe gerar(UUID id, GerarCobrancaOnlineRequest r, UUID quem) {
        Preparo preparo = transacao.execute(st -> {
            Inscricao i = cobravel(id, r.versao());
            links.exigirSemLinkAberto(id);
            return links.preparar(pedido(i, r));
        });
        Gerado gerado = links.gerar(preparo);
        try {
            return transacao.execute(st -> gravar(id, r.versao(), preparo, gerado, quem));
        } catch (RuntimeException e) {
            links.descartar(preparo, gerado);
            throw e;
        }
    }

    private InscricaoDetalhe gravar(UUID id, Long versao, Preparo preparo, Gerado gerado, UUID quem) {
        Inscricao i = cobravel(id, versao);
        links.gravar(preparo, gerado, quem);
        String de = i.getPagamento().name();
        i.alterarPagamento(PagamentoInscricao.AGUARDANDO, quem);
        i.tocar();
        historico.registrar(i, TipoEvento.COBRANCA_ONLINE_GERADA, de, PagamentoInscricao.AGUARDANDO.name(),
                Crm.reais(preparo.pedido().valorCentavos()), quem);
        auditoria.registrarEvento("COBRANCA_ONLINE_GERADA", "INSCRICAO", id, "Gerou um link de pagamento para um interessado.");
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    /** Cancelar de novo (ou um link já vencido) não muda nada; pago é 409. O pagamento da inscrição continua como estava. */
    @Transactional
    public InscricaoDetalhe cancelar(UUID id, UUID cobrancaId, UUID quem) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        if (links.cancelar(id, cobrancaId)) cancelado(i, quem);
        return detalhes.detalhe(inscricoes.saveAndFlush(i));
    }

    /** O link aberto deixa de valer quando a inscrição é encerrada, aceita ou paga de outro jeito. Com a inscrição travada. */
    void cancelarAberto(Inscricao i, UUID quem) {
        if (links.cancelarAberto(i.getId())) cancelado(i, quem);
    }

    /** O que o link cobra: plano do Financeiro (ou o escrito à mão) e valor, nulo sem nenhum definido. */
    record Termos(UUID planoId, String planoLivre, Long valorCentavos) {
    }

    /** A proposta vale mais que a escolha da pessoa na página; plano escrito à mão na proposta só cobra com o valor combinado. */
    Termos termos(Inscricao i) {
        UUID planoId = i.getPropostaPlanoId() != null || i.getPropostaPlanoNome() != null ? i.getPropostaPlanoId()
                : i.getPlanoComercialId();
        PlanoComercial plano = planoId == null ? null : planos.findById(planoId).filter(p -> !p.isArquivado()).orElse(null);
        Long valor = i.getPropostaValorCentavos() != null ? i.getPropostaValorCentavos()
                : plano == null ? null : Long.valueOf(plano.getValorCentavos());
        return new Termos(plano == null ? null : plano.getId(), planoId == null ? i.getPropostaPlanoNome() : null, valor);
    }

    /**
     * Mudou o plano ou o valor: o link aberto cobraria o que não vale mais. O próprio link é conferido, porque o preço do plano pode
     * ter mudado no Financeiro depois dele; {@code antes} pega o plano escrito à mão, que o link não guarda. Com a inscrição travada.
     */
    void cancelarSeMudou(Inscricao i, Termos antes, UUID quem) {
        Termos agora = termos(i);
        if (!agora.equals(antes)) cancelarAberto(i, quem);
        else if (links.cancelarAbertoDiferente(i.getId(), agora.planoId(), agora.valorCentavos())) cancelado(i, quem);
    }

    private void cancelado(Inscricao i, UUID quem) {
        i.tocar();
        historico.registrar(i, TipoEvento.COBRANCA_ONLINE_CANCELADA, null, null, null, quem);
        auditoria.registrarEvento("COBRANCA_ONLINE_CANCELADA", "INSCRICAO", i.getId(),
                "Cancelou o link de pagamento de um interessado.");
    }

    /**
     * Trava a inscrição e confere que ela ainda pode ser cobrada, na versão que a pessoa viu. O e-mail de um aluno é recusado já
     * aqui, como no aceite: senão a pessoa pagaria e a inscrição não poderia ser aprovada.
     */
    private Inscricao cobravel(UUID id, Long versao) {
        Inscricao i = inscricoes.buscarParaAlterar(id).orElseThrow(InscricaoService::naoEncontrada);
        InscricaoService.exigirNaoAceita(i);
        InscricaoService.exigirVersao(i, versao);
        if (!i.getSituacao().aberta()) {
            throw new ConflictException("Esta inscrição está encerrada. Para cobrar, reabra o atendimento.", "INSCRICAO_ENCERRADA");
        }
        if (i.getPagamento().confirmado()) {
            throw new ConflictException("O pagamento desta inscrição já foi confirmado.", "PAGAMENTO_JA_CONFIRMADO");
        }
        InscricaoService.exigirEmailSemAluno(inscricoes, detalhes, i.getEmail());
        return i;
    }

    private Pedido pedido(Inscricao i, GerarCobrancaOnlineRequest r) {
        Termos termos = termos(i);
        Long valor = termos.valorCentavos();
        if (valor == null || valor <= 0 || valor > PagamentosDtos.VALOR_MAXIMO) {
            throw new ValidacaoException("Informe na proposta o valor combinado para gerar o link.", "VALOR_NAO_DEFINIDO",
                    List.of(new FieldError("valorCentavos", "Informe o valor combinado na proposta.")));
        }
        return new Pedido(i.getId(), i.getNome(), i.getEmail(), termos.planoId(), valor, r.provedor(),
                r.cpfPagador());
    }
}
