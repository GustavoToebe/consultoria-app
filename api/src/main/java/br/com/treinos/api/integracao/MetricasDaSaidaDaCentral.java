package br.com.treinos.api.integracao;

import br.com.plataforma.comum.monitoramento.MetricasDeDominio;
import br.com.plataforma.comum.monitoramento.SaidaPrometheus;
import org.springframework.stereotype.Component;

/**
 * {@code treinos_saida_central_falhas}: pedidos à Central que falharam de vez e seguem sem contratação (alerta
 * {@code TesteGratisNaoRegistrado} no {@code alertas.yml} da Central). Vem do banco, não do contador do {@link AlertaDeOperacao}:
 * o contador não é exportado, zera a cada deploy e não volta a zero quando o operador reenvia.
 */
@Component
public class MetricasDaSaidaDaCentral implements MetricasDeDominio {

    static final String NOME = "treinos_saida_central_falhas";

    private final IntegracaoRepositorio repositorio;

    public MetricasDaSaidaDaCentral(IntegracaoRepositorio repositorio) {
        this.repositorio = repositorio;
    }

    @Override
    public void escrever(SaidaPrometheus saida) {
        saida.tipo(NOME, "gauge").amostra(NOME, repositorio.saidasFalhadasPorResolver());
    }
}
