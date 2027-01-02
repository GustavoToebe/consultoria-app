package br.com.treinos.api.agente;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

/**
 * Assistente Operacional de IA ({@code treinos.agente.*}). Fail-closed: desligado por padrão e sem chave de API a rota responde
 * 503 {@code AGENTE_INDISPONIVEL}. Classe com setters (e não record) para o {@code toString} nunca imprimir a chave.
 */
@Component
@ConfigurationProperties("treinos.agente")
public class AgenteProperties {

    private boolean habilitado;
    private String claudeApiKey = "";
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
    /** US$ que valem 1 crédito. Decisão comercial do Gustavo (pendente): o padrão só garante o mínimo de 1 crédito por mensagem. */
    private BigDecimal custoBaseCreditoUsd = new BigDecimal("0.001");
    private int mensagensPorMinutoPorUsuario = 20;
    private int mensagensPorHoraPorConsultoria = 300;
    private int retencaoDias = 90;
    private boolean retencaoAgendada = true;
    /** A fila em segundo plano das fontes (leitura de imagem e resumo); só os testes a desligam. */
    private boolean filaDasFontesAgendada = true;
    private int tempoLimiteSegundos = 90;
    // Ajustes do item 98, cada um com a sua volta por configuração (docs/planos/over-ajustes-rapidos.md).
    private boolean novaTentativa = true;
    private boolean ferramentasPorConversa = true;
    private boolean cacheDoTextoFixo = true;
    private boolean instrucaoAnterior;
    /** Falhas seguidas do provedor que abrem o disjuntor por um minuto; 0 desliga. */
    private int falhasParaPausar = 5;

    public boolean isHabilitado() { return habilitado; }
    public void setHabilitado(boolean habilitado) { this.habilitado = habilitado; }

    public String getClaudeApiKey() { return claudeApiKey == null ? "" : claudeApiKey.strip(); }
    public void setClaudeApiKey(String claudeApiKey) { this.claudeApiKey = claudeApiKey; }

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

    public boolean isNovaTentativa() { return novaTentativa; }
    public void setNovaTentativa(boolean v) { this.novaTentativa = v; }
    public boolean isFerramentasPorConversa() { return ferramentasPorConversa; }
    public void setFerramentasPorConversa(boolean v) { this.ferramentasPorConversa = v; }
    public boolean isCacheDoTextoFixo() { return cacheDoTextoFixo; }
    public void setCacheDoTextoFixo(boolean v) { this.cacheDoTextoFixo = v; }
    public boolean isInstrucaoAnterior() { return instrucaoAnterior; }
    public void setInstrucaoAnterior(boolean v) { this.instrucaoAnterior = v; }
    public int getFalhasParaPausar() { return falhasParaPausar; }
    public void setFalhasParaPausar(int v) { this.falhasParaPausar = Math.max(0, v); }

    @Override
    public String toString() {
        return "AgenteProperties[habilitado=" + habilitado + "]";
    }
}
