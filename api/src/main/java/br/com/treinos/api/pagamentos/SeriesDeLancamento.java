package br.com.treinos.api.pagamentos;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Só a próxima ocorrência existe adiante: a seguinte nasce quando a última criada está paga ou ficou para trás (antes de
 * hoje). A mesma regra ao criar, ao pagar e na rotina diária, sempre com a série travada: repetir não duplica.
 */
@Component
class SeriesDeLancamento {

    private final LancamentoFinanceiroRepository lancamentos;

    SeriesDeLancamento(LancamentoFinanceiroRepository lancamentos) {
        this.lancamentos = lancamentos;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    int garantirProxima(SerieDeLancamento serie, LocalDate hoje) {
        int criadas = 0;
        while (serie.continua() && (serie.data(serie.getUltimoNumero()).isBefore(hoje)
                || lancamentos.existsBySerieIdAndSerieNumeroAndSituacao(serie.getId(), serie.getUltimoNumero(),
                SituacaoDeLancamento.PAGO))) {
            int numero = serie.avancar();
            LancamentoFinanceiro proxima = new LancamentoFinanceiro(serie.getCriadoPor());
            proxima.preencher(serie.conteudo());
            proxima.aPagar(serie.data(numero));
            proxima.naSerie(serie.getId(), numero);
            lancamentos.save(proxima);
            criadas++;
        }
        return criadas;
    }
}
