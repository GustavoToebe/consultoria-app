package br.com.treinos.api.agente;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Locale;

/**
 * Assistente Operacional de IA ({@code treinos.agente.*}). Fail-closed: desligado por padrão e sem chave de API a rota responde
 * 503 {@code AGENTE_INDISPONIVEL}. Classe com setters (e não record) para o {@code toString} nunca imprimir a chave.
 */
@Component
@ConfigurationProperties("treinos.agente")
public class AgenteProperties {

    private boolean habilitado;
    private String claudeApiKey = "";
    private String modelo = "claude-haiku-5-5";
    private String esforco = "high";
    /** Créditos mensais de quem não tem plano aplicado ou está num plano que o app não conhece. */
    private long franquiaMensalPadrao;
    // Franquia por plano (decisão do Gustavo, 24/12). shortcut: mapeada aqui pelo código do plano; quando a Central mandar
    // limites.creditos_ia (passo 5 de docs/planos/assistente-operacional-ia.md), ela passa a vir dos direitos.
    private long franquiaTeste = 500;
    private long franquiaEntrada = 1500;
    private long franquiaCompleto = 3000;
    /** 9 = achar o aluno, achar o plano, o resumo e um dia por rodada num treino de 6 dias; é teto, não gasto. */
    private int rodadasDeFerramentasMaximas = 9;
    private int maxTokensPorRodada = 1536;
    // Preços em US$ por 1 milhão de tokens: Haiku 5.5 em 21/12/2026 (tabela de modelos da Anthropic); revisar quando mudar de modelo.
    private BigDecimal precoEntradaUsdPorMilhao = new BigDecimal("0.10");
    private BigDecimal precoSaidaUsdPorMilhao = new BigDecimal("0.50");
    private BigDecimal precoCacheLeituraUsdPorMilhao = new BigDecimal("0.01");
    private BigDecimal precoCacheEscritaUsdPorMilhao = new BigDecimal("0.125");
    // Montar ou revisar treino e dieta (CatalogoDeFerramentas.DE_PLANO) roda em outro modelo, com os preços dele: Sonnet 5.5 pela
    // tabela de modelos da Anthropic (US$ 2 entrada, 10 saída, 0,10 leitura de cache; escrita de cache = 1,25 x entrada). Trocou o
    // modelo, troque os quatro preços. Raciocínio adaptativo conta no teto de saída, por isso o teto é maior.
    private String modeloDePlano = "claude-sonnet-5-5";
    private String esforcoDePlano = "medium";
    private int maxTokensPorRodadaDePlano = 8192;
    private BigDecimal precoPlanoEntradaUsdPorMilhao = new BigDecimal("2.00");
    private BigDecimal precoPlanoSaidaUsdPorMilhao = new BigDecimal("10.00");
    private BigDecimal precoPlanoCacheLeituraUsdPorMilhao = new BigDecimal("0.10");
    private BigDecimal precoPlanoCacheEscritaUsdPorMilhao = new BigDecimal("2.50");
    /** US$ que valem 1 crédito. Decisão comercial do Gustavo (pendente): o padrão só garante o mínimo de 1 crédito por mensagem. */
    private BigDecimal custoBaseCreditoUsd = new BigDecimal("0.001");
    private int mensagensPorMinutoPorUsuario = 20;
    private int mensagensPorHoraPorConsultoria = 300;
    private int retencaoDias = 90;
    private boolean retencaoAgendada = true;
    /** A fila em segundo plano das fontes (leitura de imagem e resumo); só os testes a desligam. */
    private boolean filaDasFontesAgendada = true;
    private int tempoLimiteSegundos = 90;

    public boolean isHabilitado() { return habilitado; }
    public void setHabilitado(boolean habilitado) { this.habilitado = habilitado; }

    public String getClaudeApiKey() { return claudeApiKey == null ? "" : claudeApiKey.strip(); }
    public void setClaudeApiKey(String claudeApiKey) { this.claudeApiKey = claudeApiKey; }

    public String getModelo() { return modelo == null || modelo.isBlank() ? "claude-haiku-5-5" : modelo.strip(); }
    public void setModelo(String modelo) { this.modelo = modelo; }

    public String getEsforco() { return esforco == null || esforco.isBlank() ? "high" : esforco.strip().toLowerCase(Locale.ROOT); }
    public void setEsforco(String esforco) { this.esforco = esforco; }

    public String getModeloDePlano() { return modeloDePlano == null || modeloDePlano.isBlank() ? "claude-sonnet-5-5" : modeloDePlano.strip(); }
    public void setModeloDePlano(String modeloDePlano) { this.modeloDePlano = modeloDePlano; }

    public String getEsforcoDePlano() { return esforcoDePlano == null || esforcoDePlano.isBlank() ? "medium" : esforcoDePlano.strip().toLowerCase(Locale.ROOT); }
    public void setEsforcoDePlano(String esforcoDePlano) { this.esforcoDePlano = esforcoDePlano; }

    public int getMaxTokensPorRodadaDePlano() { return maxTokensPorRodadaDePlano; }
    public void setMaxTokensPorRodadaDePlano(int valor) { this.maxTokensPorRodadaDePlano = Math.max(256, valor); }

    public BigDecimal getPrecoPlanoEntradaUsdPorMilhao() { return precoPlanoEntradaUsdPorMilhao; }
    public void setPrecoPlanoEntradaUsdPorMilhao(BigDecimal v) { this.precoPlanoEntradaUsdPorMilhao = v; }
    public BigDecimal getPrecoPlanoSaidaUsdPorMilhao() { return precoPlanoSaidaUsdPorMilhao; }
    public void setPrecoPlanoSaidaUsdPorMilhao(BigDecimal v) { this.precoPlanoSaidaUsdPorMilhao = v; }
    public BigDecimal getPrecoPlanoCacheLeituraUsdPorMilhao() { return precoPlanoCacheLeituraUsdPorMilhao; }
    public void setPrecoPlanoCacheLeituraUsdPorMilhao(BigDecimal v) { this.precoPlanoCacheLeituraUsdPorMilhao = v; }
    public BigDecimal getPrecoPlanoCacheEscritaUsdPorMilhao() { return precoPlanoCacheEscritaUsdPorMilhao; }
    public void setPrecoPlanoCacheEscritaUsdPorMilhao(BigDecimal v) { this.precoPlanoCacheEscritaUsdPorMilhao = v; }

    public long getFranquiaMensalPadrao() { return franquiaMensalPadrao; }
    public void setFranquiaMensalPadrao(long franquiaMensalPadrao) { this.franquiaMensalPadrao = Math.max(0, franquiaMensalPadrao); }
    public void setFranquiaTeste(long v) { this.franquiaTeste = Math.max(0, v); }
    public void setFranquiaEntrada(long v) { this.franquiaEntrada = Math.max(0, v); }
    public void setFranquiaCompleto(long v) { this.franquiaCompleto = Math.max(0, v); }

    /**
     * Franquia do mês pelo plano da Central ({@code direitos_locais.plano_codigo} e {@code situacao}). Os códigos são os do
     * catálogo TREINOS da Central. {@code TRIAL} nos planos assináveis ainda é teste grátis (plano pedido e não pago);
     * {@code SARAIVA_TEAM} não é teste mesmo em {@code TRIAL} (a Central cria assim por padrão). Código desconhecido vale o padrão.
     */
    public long franquiaDoPlano(String planoCodigo, String situacao) {
        boolean teste = "TRIAL".equals(situacao);
        return switch (planoCodigo) {
            case "TESTE" -> franquiaTeste;
            case "STARTER" -> teste ? franquiaTeste : franquiaEntrada;
            case "PREMIUM", "PRO" -> teste ? franquiaTeste : franquiaCompleto;
            case "SARAIVA_TEAM" -> franquiaCompleto;
            default -> franquiaMensalPadrao;
        };
    }

    public int getRodadasDeFerramentasMaximas() { return rodadasDeFerramentasMaximas; }
    public void setRodadasDeFerramentasMaximas(int valor) { this.rodadasDeFerramentasMaximas = Math.max(1, valor); }

    public int getMaxTokensPorRodada() { return maxTokensPorRodada; }
    public void setMaxTokensPorRodada(int valor) { this.maxTokensPorRodada = Math.max(256, valor); }

    public BigDecimal getPrecoEntradaUsdPorMilhao() { return precoEntradaUsdPorMilhao; }
    public void setPrecoEntradaUsdPorMilhao(BigDecimal v) { this.precoEntradaUsdPorMilhao = v; }
    public BigDecimal getPrecoSaidaUsdPorMilhao() { return precoSaidaUsdPorMilhao; }
    public void setPrecoSaidaUsdPorMilhao(BigDecimal v) { this.precoSaidaUsdPorMilhao = v; }
    public BigDecimal getPrecoCacheLeituraUsdPorMilhao() { return precoCacheLeituraUsdPorMilhao; }
    public void setPrecoCacheLeituraUsdPorMilhao(BigDecimal v) { this.precoCacheLeituraUsdPorMilhao = v; }
    public BigDecimal getPrecoCacheEscritaUsdPorMilhao() { return precoCacheEscritaUsdPorMilhao; }
    public void setPrecoCacheEscritaUsdPorMilhao(BigDecimal v) { this.precoCacheEscritaUsdPorMilhao = v; }
    public BigDecimal getCustoBaseCreditoUsd() { return custoBaseCreditoUsd; }
    public void setCustoBaseCreditoUsd(BigDecimal v) { this.custoBaseCreditoUsd = v; }

    public int getMensagensPorMinutoPorUsuario() { return mensagensPorMinutoPorUsuario; }
    public void setMensagensPorMinutoPorUsuario(int v) { this.mensagensPorMinutoPorUsuario = Math.max(1, v); }
    public int getMensagensPorHoraPorConsultoria() { return mensagensPorHoraPorConsultoria; }
    public void setMensagensPorHoraPorConsultoria(int v) { this.mensagensPorHoraPorConsultoria = Math.max(1, v); }

    public int getRetencaoDias() { return retencaoDias; }
    public void setRetencaoDias(int v) { this.retencaoDias = Math.max(1, v); }
    public boolean isRetencaoAgendada() { return retencaoAgendada; }
    public void setRetencaoAgendada(boolean v) { this.retencaoAgendada = v; }
    public boolean isFilaDasFontesAgendada() { return filaDasFontesAgendada; }
    public void setFilaDasFontesAgendada(boolean v) { this.filaDasFontesAgendada = v; }

    public int getTempoLimiteSegundos() { return tempoLimiteSegundos; }
    public void setTempoLimiteSegundos(int v) { this.tempoLimiteSegundos = Math.max(5, v); }

    @Override
    public String toString() {
        return "AgenteProperties[habilitado=" + habilitado + ", modelo=" + getModelo() + ", modeloDePlano=" + getModeloDePlano() + "]";
    }
}
