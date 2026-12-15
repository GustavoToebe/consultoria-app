package br.com.treinos.api.integracao;

import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

/**
 * Alerta de operação: algo que ninguém além de quem opera o sistema consegue resolver (a Central recusou o teste de uma
 * consultoria que já existe aqui). O app não tem outro canal, então o alerta sai por quatro vias: a linha {@code FALHOU} (durável, em
 * {@code central_saida}, gravada por quem chama), o log em nível ERROR com o marcador {@code ALERTA_OPERACAO}, o contador
 * {@code treinos_alerta_operacao_total} (só tipo e código, sem id) e o relatório de erros da Central (aparece na tela "Logs" dela).
 * Só o id da consultoria e um código curto: nunca nome, e-mail, telefone, slug nem texto da Central.
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class AlertaDeOperacao {

    private static final Logger LOG = LoggerFactory.getLogger(AlertaDeOperacao.class);

    private final ObjectProvider<MeterRegistry> medidor;
    private final RelatorioDeErros relatorio;

    public AlertaDeOperacao(ObjectProvider<MeterRegistry> medidor, RelatorioDeErros relatorio) {
        this.medidor = medidor;
        this.relatorio = relatorio;
    }

    public void registrar(String tipo, String codigo, UUID consultoriaId) {
        LOG.error("ALERTA_OPERACAO tipo={} codigo={} consultoria={}", tipo, codigo, consultoriaId);
        MeterRegistry registro = medidor.getIfAvailable();
        if (registro != null) {
            registro.counter("treinos.alerta.operacao", "tipo", tipo, "codigo", codigo).increment();
        }
        relatorio.registrar(new RelatorioDeErros.Erro(UUID.randomUUID(), Instant.now(), consultoriaId, null, "JOB", tipo, 500,
                codigo, null, null));
    }
}
