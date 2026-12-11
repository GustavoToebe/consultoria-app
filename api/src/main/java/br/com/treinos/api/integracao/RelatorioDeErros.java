package br.com.treinos.api.integracao;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

/**
 * Erros de servidor para a tela "Logs" da Central (contrato v1, 6.2): só 5xx, juntados em memória e enviados a cada minuto em
 * lotes de até 100 ({@code POST /integracao/v1/produtos/{produto}/erros}, assinado com a chave de saída). Nunca atrasa a
 * requisição de quem usa o app: registrar só põe na fila, que tem teto ({@value #TETO_DA_FILA}; cheia, o erro novo é descartado).
 * Falha no envio descarta o lote e registra só a classe do erro, sem reenvio nem novo relato (o envio roda fora de requisição
 * HTTP, então não passa pela captura). Só existe com a integração ligada.
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class RelatorioDeErros {

    /** Um erro como a Central o recebe; nada de dado pessoal (usuário só pelo id, rota pelo modelo, sem query). */
    public record Erro(UUID id, Instant ocorridoEm, UUID tenantId, UUID usuarioId, String metodo, String rota, int status,
                       String codigo, String mensagem, String requestId) { }

    static final int TETO_DA_FILA = 1000;
    static final int POR_LOTE = 100;
    /** Lotes por rodada: com a fila cheia, uma rodada esvazia tudo sem prender a thread do agendador por muito tempo. */
    private static final int LOTES_POR_RODADA = TETO_DA_FILA / POR_LOTE;
    private static final Logger LOG = LoggerFactory.getLogger(RelatorioDeErros.class);

    private final BlockingQueue<Erro> fila = new ArrayBlockingQueue<>(TETO_DA_FILA);
    private final CentralClient central;
    private final JsonMapper json;
    private final String caminho;

    public RelatorioDeErros(CentralClient central, JsonMapper json, IntegracaoProperties propriedades) {
        this.central = central;
        this.json = json;
        this.caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/erros";
    }

    /** Só 5xx; não bloqueia (fila cheia descarta). */
    public void registrar(Erro erro) {
        if (erro.status() >= 500) {
            fila.offer(erro);
        }
    }

    @Scheduled(fixedDelay = 60_000L, initialDelay = 60_000L)
    public void enviar() {
        for (int i = 0; i < LOTES_POR_RODADA; i++) {
            List<Erro> lote = new ArrayList<>(POR_LOTE);
            fila.drainTo(lote, POR_LOTE);
            if (lote.isEmpty()) {
                return;
            }
            try {
                var resposta = central.postJson(caminho, json.writeValueAsBytes(Map.of("erros", lote)));
                if (!resposta.sucesso()) {
                    LOG.warn("Relatório de erros recusado pela Central (HTTP {}); {} erro(s) descartado(s).", resposta.status(), lote.size());
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            } catch (Exception e) {
                // Só a classe: a mensagem de rede pode trazer a URL; o lote é descartado (sem loop de reenvio).
                LOG.warn("Relatório de erros não enviado ({}); {} erro(s) descartado(s).", e.getClass().getSimpleName(), lote.size());
            }
        }
    }

    int naFila() {
        return fila.size();
    }
}
