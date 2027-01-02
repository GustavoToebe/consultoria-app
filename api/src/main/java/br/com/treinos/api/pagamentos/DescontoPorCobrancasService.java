package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.pagamentos.PagamentosDtos.CobrancaVista;
import br.com.treinos.api.pagamentos.PagamentosDtos.ContratacaoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.DescontoPorNRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.DescontoPorNResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.ItemDoDesconto;
import br.com.treinos.api.pagamentos.PagamentosDtos.MantidaSemDesconto;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

/**
 * Desconto nas próximas N mensalidades (item 24 parte 3): entra nas abertas que não venceram e o que sobrar fica pendente na
 * contratação para as que ainda vão nascer ({@link GeradorDeCobrancas}). Nunca toca paga nem vencida, e nada é cobrado nem enviado.
 */
@Service
public class DescontoPorCobrancasService {

    private final Travas travas;
    private final ContratacaoAlunoRepository contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final PlanoComercialRepository planos;
    private final GeradorDeCobrancas gerador;
    private final CobrancaAutomatica automatica;
    private final FilaDeCancelamentoAsaas fila;
    private final ContaLocalRepositorio contaLocal;
    private final Auditoria auditoria;

    DescontoPorCobrancasService(Travas travas, ContratacaoAlunoRepository contratacoes, CobrancaAlunoRepository cobrancas,
                                PlanoComercialRepository planos, GeradorDeCobrancas gerador, CobrancaAutomatica automatica,
                                FilaDeCancelamentoAsaas fila, ContaLocalRepositorio contaLocal, Auditoria auditoria) {
        this.travas = travas;
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.planos = planos;
        this.gerador = gerador;
        this.automatica = automatica;
        this.fila = fila;
        this.contaLocal = contaLocal;
        this.auditoria = auditoria;
    }

    @Transactional
    public DescontoPorNResponse dar(UUID id, DescontoPorNRequest r) {
        if (r.pedidoId() == null || r.vistas() == null) {
            throw new ConflictException("Veja a prévia antes de confirmar.", "DESCONTO_MUDOU");
        }
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        // Antes da versão: o segundo toque chega com a versão velha.
        if (r.pedidoId().equals(c.getDescontoPedidoId())) {
            if (!mesmoPedido(c, r)) {
                throw new ConflictException("Este pedido já foi usado ou o desconto foi cancelado.", "PEDIDO_JA_USADO");
            }
            return new DescontoPorNResponse(resposta(c), List.of(), c.getDescontoRestantes(), 0, 0, true);
        }
        List<ItemDoDesconto> itens = aplicar(c, r, r.pedidoId());
        var aplicadas = itens.stream().filter(i -> i.mantida() == null)
                .map(i -> new CobrancaVista(i.cobrancaId(), i.versao())).toList();
        if (!new HashSet<>(aplicadas).equals(new HashSet<>(r.vistas()))) {
            throw new ConflictException("As cobranças mudaram depois da prévia: veja de novo.", "DESCONTO_MUDOU");
        }
        contratacoes.flush();
        cobrancas.flush();
        auditoria.registrarEvento("DESCONTO_POR_COBRANCAS_DADO", "CONTRATACAO", id,
                "Deu desconto nas próximas mensalidades de um aluno.");
        return montar(resposta(c), itens, c.getDescontoRestantes());
    }

    /** O próprio desconto e as gerações futuras, desfeitos no fim (como a prévia do adiantamento). */
    @Transactional
    public DescontoPorNResponse previa(UUID id, DescontoPorNRequest r) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        List<ItemDoDesconto> itens = aplicar(c, r, UUID.randomUUID());
        int pendentes = c.getDescontoRestantes();
        LocalDate retomadaEm = contaLocal.cobrancasRetomadasEm(c.getConsultoriaId());
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (int n = 0; n < pendentes; ) {
            var nova = gerador.adiantar(c, retomadaEm).orElse(null);
            if (nova == null) {
                break;
            }
            // A que nasce já vencida (rotina atrasada) não leva o desconto e fica fora da prévia.
            if (nova.getVencimento().isBefore(hoje)) {
                continue;
            }
            n++;
            long antes = nova.getValorOriginalCentavos() == null ? nova.getValorCentavos() : nova.getValorOriginalCentavos();
            itens.add(new ItemDoDesconto(null, null, nova.getCompetencia(), nova.getVencimento(), antes, nova.getValorCentavos(),
                    null, false));
        }
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        return montar(null, itens, pendentes);
    }

    /** Tira só o que ainda não foi aplicado; repetir não muda nada. */
    @Transactional
    public ContratacaoResponse cancelar(UUID id, UUID pedidoId) {
        ContratacaoAluno c = travas.daContratacao(id).contratacao();
        if (!pedidoId.equals(c.getDescontoPedidoId())) {
            throw new ConflictException("O desconto desta contratação mudou: recarregue.", "DESCONTO_MUDOU");
        }
        if (c.temDescontoPendente()) {
            c.cancelarDesconto();
            contratacoes.flush();
            auditoria.registrarEvento("DESCONTO_POR_COBRANCAS_CANCELADO", "CONTRATACAO", id,
                    "Cancelou o desconto pendente das próximas mensalidades.");
        }
        return resposta(c);
    }

    /** Confere, aplica nas abertas a vencer e deixa o resto pendente. As entradas mantidas não contam entre as N. */
    private List<ItemDoDesconto> aplicar(ContratacaoAluno c, DescontoPorNRequest r, UUID pedidoId) {
        exigirQueAceita(c, r.versao());
        // Confere "um dos dois" e a faixa contra o valor do plano contratado (422 AJUSTE_INVALIDO).
        AjusteDeCobrancaService.conta(c.getValorCentavos(), r.valorCentavos(), r.percentual());
        String motivo = Buscas.opcional(r.motivo());
        List<ItemDoDesconto> itens = new ArrayList<>();
        int aplicadas = 0;
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        for (CobrancaAluno m : cobrancas.aVencerTravadas(c.getId(), CobrancaAluno.Tipo.MENSALIDADE,
                CobrancaAluno.Situacao.ABERTA, hoje)) {
            if (aplicadas == r.quantidade()) {
                break;
            }
            // Dívida já vencida com a data empurrada: como ao alterar e trocar o plano, não é "próxima".
            if (m.vencimentoDaDivida().isBefore(hoje)) {
                continue;
            }
            MantidaSemDesconto mantida = mantida(m);
            long antes = m.getValorCentavos();
            Long versao = m.getVersao();
            boolean link = false;
            if (mantida == null) {
                link = m.getLinkUrl() != null;
                m.darDesconto(AjusteDeCobrancaService.conta(antes, r.valorCentavos(), r.percentual()).valorFinalCentavos(),
                        motivo);
                aplicadas++;
            }
            itens.add(new ItemDoDesconto(m.getId(), versao, m.getCompetencia(), m.getVencimento(), antes, m.getValorCentavos(),
                    mantida, link));
        }
        c.definirDesconto(r.valorCentavos(), r.percentual(), r.quantidade(), r.quantidade() - aplicadas, motivo, pedidoId);
        return itens;
    }

    private MantidaSemDesconto mantida(CobrancaAluno m) {
        if (m.getValorOriginalCentavos() != null) {
            return MantidaSemDesconto.COM_DESCONTO;
        }
        if (m.getRecebidoEmParteCentavos() != null) {
            return MantidaSemDesconto.PAGA_EM_PARTE;
        }
        return m.getAsaasCobrancaId() != null || fila.temDaCobranca(m.getConsultoriaId(), m.getId())
                ? MantidaSemDesconto.PAGAMENTO_EM_ANDAMENTO : null;
    }

    private void exigirQueAceita(ContratacaoAluno c, Long versao) {
        ContratacaoService.exigirNaoEncerrada(c);
        if (c.fechado()) {
            throw new ConflictException("Contrato fechado não aceita desconto: o total combinado mudaria.",
                    "CONTRATO_FECHADO_NAO_ALTERA");
        }
        if (c.getSituacao() != ContratacaoAluno.Situacao.ATIVA) {
            throw new ConflictException("Retome a contratação antes de dar o desconto.", "CONTRATACAO_NAO_ATIVA");
        }
        if (!c.recorrente()) {
            throw new ConflictException("Só a contratação recorrente tem próximas mensalidades.", "CONTRATACAO_NAO_RECORRENTE");
        }
        PlanoComercial plano = planos.findById(c.getPlanoComercialId())
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        if (plano.isKiwifyAssinatura() && automatica.ativa()) {
            throw new ConflictException("A Kiwify cobra esta mensalidade sozinha.", "COBRANCA_AUTOMATICA");
        }
        ContratacaoService.conferirVersao(c, versao);
        if (c.temDescontoPendente()) {
            throw new ConflictException("Já há um desconto nas próximas mensalidades: cancele o pendente antes.",
                    "DESCONTO_JA_EM_ANDAMENTO");
        }
    }

    private static boolean mesmoPedido(ContratacaoAluno c, DescontoPorNRequest r) {
        return c.getDescontoQuantidade() != null && c.getDescontoQuantidade().intValue() == r.quantidade()
                && Objects.equals(c.getDescontoValorCentavos(), r.valorCentavos())
                && mesmo(c.getDescontoPercentual(), r.percentual());
    }

    private static boolean mesmo(BigDecimal a, BigDecimal b) {
        return a == null ? b == null : b != null && a.compareTo(b) == 0;
    }

    /** Recorrente não tem o bloco {@code contrato}. */
    private ContratacaoResponse resposta(ContratacaoAluno c) {
        String nome = planos.findById(c.getPlanoComercialId()).map(PlanoComercial::getNome).orElse(null);
        return Respostas.contratacao(c, nome, null);
    }

    private static DescontoPorNResponse montar(ContratacaoResponse contratacao, List<ItemDoDesconto> itens, int pendentes) {
        return new DescontoPorNResponse(contratacao, itens, pendentes,
                itens.stream().mapToLong(ItemDoDesconto::valorAntesCentavos).sum(),
                itens.stream().mapToLong(ItemDoDesconto::valorDepoisCentavos).sum(), false);
    }
}
