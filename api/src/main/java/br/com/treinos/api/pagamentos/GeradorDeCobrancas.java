package br.com.treinos.api.pagamentos;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import br.com.treinos.api.web.Fuso;
import java.time.LocalDate;
import java.util.Optional;

/**
 * Cria as cobranças de uma contratação. A primeira nasce ao contratar; as seguintes, todo mês, paga a anterior ou não (D1 do
 * plano financeiro-em-fases): {@link #garantirAteHoje} cria cada competência até a primeira com vencimento a partir de hoje,
 * e quem o chama é a {@link RotinaDeGeracaoDeCobrancas} (diária), contratar e retomar. Pagar, cancelar e pausar não geram nada.
 * Sempre dentro da transação de quem já travou aluno e contratação (ver {@link Travas}); a conta das datas é do
 * {@link CalendarioDeCobranca}, e conferir a competência antes de inserir é o que torna repetir inofensivo (a unicidade do
 * banco é só rede de segurança).
 */
@Component
class GeradorDeCobrancas {

    private final CobrancaAlunoRepository cobrancas;
    private final GeracaoRepositorio geracao;

    private final CobrancaAutomatica automatica;

    GeradorDeCobrancas(CobrancaAlunoRepository cobrancas, GeracaoRepositorio geracao, CobrancaAutomatica automatica) {
        this.automatica = automatica;
        this.cobrancas = cobrancas;
        this.geracao = geracao;
    }

    /**
     * A primeira cobrança, na competência escolhida ao contratar ({@link CalendarioDeCobranca#primeiraCompetencia}, sempre na
     * grade da âncora): vencimento = primeira data a partir dela com o dia combinado.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    CobrancaAluno primeira(ContratacaoAluno contratacao, LocalDate competencia) {
        LocalDate vencimento = CalendarioDeCobranca.vencimento(competencia, contratacao.getDiaVencimento(), null);
        return cobrancas.save(new CobrancaAluno(contratacao, competencia, vencimento));
    }

    /**
     * Garante uma cobrança para cada competência até a primeira com vencimento a partir de {@code hoje}, sem olhar se as
     * anteriores estão pagas, abertas ou canceladas (a competência cancelada continua ocupada). Contratação pausada,
     * encerrada, de parcela única ou de contrato fechado (V098) não gera. Repetir no mesmo dia não faz nada. Devolve quantas criou.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    int garantirAteHoje(ContratacaoAluno contratacao, LocalDate hoje) {
        return garantirAteHoje(contratacao, hoje, null);
    }

    /**
     * Como {@link #garantirAteHoje(ContratacaoAluno, LocalDate)}, sem criar competência anterior à corrente em
     * {@code retomadaEm} (a mesma de contratar sem os meses anteriores, D10): os meses de consultoria parada não são cobrados.
     * Nula = sem parada.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    int garantirAteHoje(ContratacaoAluno contratacao, LocalDate hoje, LocalDate retomadaEm) {
        int criadas = 0;
        LocalDate vencimento = geracao.maiorVencimentoDaMensalidade(contratacao.getId(), CobrancaAluno.Tipo.MENSALIDADE)
                .orElse(null);
        while (vencimento == null || vencimento.isBefore(hoje)) {
            Optional<CobrancaAluno> nova = proxima(contratacao, retomadaEm);
            if (nova.isEmpty()) {
                break;
            }
            vencimento = nova.get().getVencimento();
            criadas++;
        }
        return criadas;
    }

    /** A próxima competência antes da hora (adiantar): a mesma da rotina, sem olhar vencimento. */
    @Transactional(propagation = Propagation.MANDATORY)
    Optional<CobrancaAluno> adiantar(ContratacaoAluno contratacao, LocalDate retomadaEm) {
        return proxima(contratacao, retomadaEm);
    }

    /**
     * A próxima competência depois da maior que existe (e nunca antes do fim do período da última que cobre período);
     * nada para contratação parada, encerrada ou parcela única.
     */
    private Optional<CobrancaAluno> proxima(ContratacaoAluno contratacao, LocalDate retomadaEm) {
        if (contratacao.getSituacao() != ContratacaoAluno.Situacao.ATIVA || !contratacao.recorrente()) {
            return Optional.empty();
        }
        LocalDate maior = cobrancas.maiorCompetencia(contratacao.getId()).orElse(null);
        LocalDate maiorCoberta = cobrancas
                .maiorCompetenciaCoberta(contratacao.getId(), CobrancaAluno.NAO_COBREM_PERIODO).orElse(null);
        LocalDate competencia = CalendarioDeCobranca.proximaCompetencia(contratacao.getAncora(),
                contratacao.getPeriodicidade(), maior, maiorCoberta);
        if (retomadaEm != null) {
            competencia = CalendarioDeCobranca.semOsMesesParados(contratacao.getAncora(), contratacao.getPeriodicidade(),
                    competencia, maiorCoberta, contratacao.getDiaVencimento(), retomadaEm);
        }
        if (cobrancas.existsMensalidade(contratacao.getId(), competencia)) {
            return Optional.empty();
        }
        LocalDate vencimento = CalendarioDeCobranca.vencimento(competencia, contratacao.getDiaVencimento(), null);
        CobrancaAluno nova = new CobrancaAluno(contratacao, competencia, vencimento);
        descontar(contratacao, nova);
        return Optional.of(cobrancas.save(nova));
    }

    /** O desconto pendente (V630) entra na mensalidade ao nascer; a da Kiwify e a que nasce vencida saem cheias e não o consomem. */
    private void descontar(ContratacaoAluno contratacao, CobrancaAluno nova) {
        if (!contratacao.temDescontoPendente() || automatica.eh(nova) || nova.vencida(LocalDate.now(Fuso.BRASILIA))) {
            return;
        }
        Long valor = contratacao.valorComDesconto(nova.getValorCentavos());
        if (valor != null) {
            nova.darDesconto(valor, contratacao.getDescontoMotivo());
            contratacao.consumirDesconto();
        }
    }
}
