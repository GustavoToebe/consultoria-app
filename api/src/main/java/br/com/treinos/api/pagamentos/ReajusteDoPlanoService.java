package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.CobrancaNoReajuste;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ContratacaoNoReajuste;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.DeFora;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ForaDoReajuste;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.MantidaNoReajuste;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteRequest;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.ReajusteResponse;
import br.com.treinos.api.pagamentos.ReajusteERepasseDtos.Visto;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Reajuste em lote (item 24 parte 4): leva o preço atual do plano a quem o contratou pelo preço antigo. O valor é o do plano,
 * nunca do cliente, e por ser absoluto repetir não acumula. Muda a contratação e as mensalidades abertas que não venceram;
 * pagas e vencidas nunca, e nada é cobrado nem enviado.
 */
@Service
public class ReajusteDoPlanoService {

    private final PlanoComercialRepository planos;
    private final ContratacaoAlunoRepository contratacoes;
    private final CobrancaAlunoRepository cobrancas;
    private final AlunoRepository alunos;
    private final CobrancaAutomatica automatica;
    private final FilaDeCancelamentoAsaas fila;
    private final Auditoria auditoria;

    ReajusteDoPlanoService(PlanoComercialRepository planos, ContratacaoAlunoRepository contratacoes,
                           CobrancaAlunoRepository cobrancas, AlunoRepository alunos, CobrancaAutomatica automatica,
                           FilaDeCancelamentoAsaas fila, Auditoria auditoria) {
        this.planos = planos;
        this.contratacoes = contratacoes;
        this.cobrancas = cobrancas;
        this.alunos = alunos;
        this.automatica = automatica;
        this.fila = fila;
        this.auditoria = auditoria;
    }

    @Transactional
    public ReajusteResponse aplicar(UUID planoId, ReajusteRequest r) {
        PlanoComercial plano = reajustavel(planoId);
        if (r.valorCentavos() == null || r.contratacoes() == null || r.cobrancas() == null
                || r.valorCentavos() != plano.getValorCentavos()) {
            throw mudou();
        }
        ReajusteResponse feito = reajustar(plano);
        // Ninguém mais no preço antigo: é o segundo toque (ou não havia o que fazer).
        if (feito.contratacoes().isEmpty()) {
            return new ReajusteResponse(feito.valorNovoCentavos(), List.of(), feito.fora(), feito.jaNoValor(), 0, 0, true);
        }
        var mudaram = feito.contratacoes().stream().map(c -> new Visto(c.contratacaoId(), c.versao())).collect(Collectors.toSet());
        var refeitas = feito.contratacoes().stream().flatMap(c -> c.cobrancas().stream()).filter(m -> m.mantida() == null)
                .map(m -> new Visto(m.cobrancaId(), m.versao())).collect(Collectors.toSet());
        if (!mudaram.equals(new HashSet<>(r.contratacoes())) || !refeitas.equals(new HashSet<>(r.cobrancas()))) {
            throw mudou();
        }
        contratacoes.flush();
        cobrancas.flush();
        auditoria.registrarEvento("PLANO_COMERCIAL_REAJUSTE_APLICADO", "PLANO_COMERCIAL", planoId,
                "Aplicou o valor do plano a quem já o contratou.");
        return feito;
    }

    /** O próprio reajuste, desfeito no fim (como a prévia do desconto): as mesmas recusas e a mesma conta. */
    @Transactional
    public ReajusteResponse previa(UUID planoId) {
        ReajusteResponse feito = reajustar(reajustavel(planoId));
        TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
        return feito;
    }

    private PlanoComercial reajustavel(UUID planoId) {
        PlanoComercial plano = planos.findById(planoId)
                .orElseThrow(() -> new NaoEncontradoException("Plano comercial não encontrado."));
        if (plano.isArquivado()) {
            throw new ConflictException("Desarquive o plano antes de reajustar.", "PLANO_COMERCIAL_ARQUIVADO");
        }
        if (!plano.getPeriodicidade().recorrente()) {
            throw new ConflictException("Só plano recorrente tem próximas mensalidades.", "PLANO_NAO_RECORRENTE");
        }
        if (plano.isKiwifyAssinatura() && automatica.ativa()) {
            throw new ConflictException("A Kiwify cobra este plano sozinha: mude o preço lá.", "COBRANCA_AUTOMATICA");
        }
        return plano;
    }

    /** Travas na ordem do financeiro, alunos em ordem de id; a elegibilidade é lida depois delas. */
    private ReajusteResponse reajustar(PlanoComercial plano) {
        var candidatas = contratacoes.vigentesDoPlano(plano.getId(), ContratacaoAluno.Situacao.ENCERRADA);
        Map<UUID, Aluno> travados = candidatas.isEmpty() ? Map.of() : alunos.buscarParaAlterarVarios(
                        candidatas.stream().map(ContratacaoAlunoRepository.DoPlano::getAlunoId).toList()).stream()
                .filter(a -> a.isAtivo() && !a.isAnonimizado())
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
        long novo = plano.getValorCentavos();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        List<ContratacaoNoReajuste> mudam = new ArrayList<>();
        List<DeFora> fora = new ArrayList<>();
        int jaNoValor = 0;
        for (var candidata : candidatas) {
            Aluno aluno = travados.get(candidata.getAlunoId());
            if (aluno == null) {
                continue;
            }
            ContratacaoAluno c = contratacoes.buscarParaAlterar(candidata.getId()).orElse(null);
            // Trocou de plano ou encerrou entre a leitura e a trava.
            if (c == null || !c.isVigente() || !c.getPlanoComercialId().equals(plano.getId())) {
                continue;
            }
            if (!c.fechado() && c.getValorCentavos() == novo) {
                jaNoValor++;
                continue;
            }
            ForaDoReajuste motivo = motivoDeFora(c, plano);
            if (motivo != null) {
                fora.add(new DeFora(c.getId(), aluno.getNome(), c.getValorCentavos(), motivo));
                continue;
            }
            long antes = c.getValorCentavos();
            Long versao = c.getVersao();
            List<CobrancaNoReajuste> linhas = new ArrayList<>();
            for (CobrancaAluno m : cobrancas.aVencerTravadas(c.getId(), CobrancaAluno.Tipo.MENSALIDADE,
                    CobrancaAluno.Situacao.ABERTA, hoje)) {
                if (m.vencimentoDaDivida().isBefore(hoje) || m.getValorCentavos() == novo) {
                    continue;
                }
                MantidaNoReajuste mantida = mantida(m, antes);
                long anterior = m.getValorCentavos();
                Long vista = m.getVersao();
                boolean link = false;
                if (mantida == null) {
                    link = m.getLinkUrl() != null;
                    m.reajustarPeloPlano(novo);
                }
                linhas.add(new CobrancaNoReajuste(m.getId(), vista, m.getVencimento(), anterior, m.getValorCentavos(), mantida, link));
            }
            c.reajustar(novo);
            mudam.add(new ContratacaoNoReajuste(c.getId(), versao, aluno.getNome(), antes, novo, List.copyOf(linhas)));
        }
        return new ReajusteResponse(novo, List.copyOf(mudam), List.copyOf(fora), jaNoValor,
                mudam.stream().mapToLong(ContratacaoNoReajuste::valorAntesCentavos).sum(),
                mudam.stream().mapToLong(ContratacaoNoReajuste::valorDepoisCentavos).sum(), false);
    }

    private static ForaDoReajuste motivoDeFora(ContratacaoAluno c, PlanoComercial plano) {
        if (c.fechado()) {
            return ForaDoReajuste.CONTRATO_FECHADO;
        }
        // Plano editado depois da contratação: o preço novo é de outro período (o trimestral cobrado todo mês triplicaria).
        if (c.getPeriodicidade() != plano.getPeriodicidade()) {
            return ForaDoReajuste.PERIODICIDADE_DIFERENTE;
        }
        if (c.getMotivoValor() != null) {
            return ForaDoReajuste.VALOR_COMBINADO;
        }
        if (c.getSituacao() != ContratacaoAluno.Situacao.ATIVA) {
            return ForaDoReajuste.PAUSADA;
        }
        return c.temDescontoPendente() && c.valorComDesconto(plano.getValorCentavos()) == null
                ? ForaDoReajuste.DESCONTO_MAIOR : null;
    }

    private MantidaNoReajuste mantida(CobrancaAluno m, long valorDaContratacao) {
        if (m.getValorOriginalCentavos() != null) {
            return MantidaNoReajuste.COM_DESCONTO;
        }
        if (m.getRecebidoEmParteCentavos() != null) {
            return MantidaNoReajuste.PAGA_EM_PARTE;
        }
        // Outro preço numa aberta (a mantida pela troca de plano) é dela, como no "Alterar".
        if (m.getValorCentavos() != valorDaContratacao) {
            return MantidaNoReajuste.OUTRO_VALOR;
        }
        return m.getAsaasCobrancaId() != null || fila.temDaCobranca(m.getConsultoriaId(), m.getId())
                ? MantidaNoReajuste.PAGAMENTO_EM_ANDAMENTO : null;
    }

    private static ConflictException mudou() {
        return new ConflictException("Algo mudou depois da prévia: veja de novo.", "REAJUSTE_MUDOU");
    }
}
