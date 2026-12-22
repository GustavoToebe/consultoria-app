package br.com.treinos.api.integracao;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Taxas e prazos do Asaas lidos da Central (contrato 6.9, {@code GET /integracao/v1/produtos/{produto}/taxas-asaas}). A
 * Central é a fonte única: o app não grava taxa nem prazo, só guarda a última resposta em memória por poucos minutos para não
 * chamá-la a cada abertura da folha. Falha (integração desligada, rede, 401/403/5xx, corpo fora do contrato) vira
 * {@link Optional#empty()}: nunca lança, nunca devolve valor velho depois do prazo e nunca inventa valor.
 */
@Service
public class TaxasAsaasService {

    private static final Logger LOG = LoggerFactory.getLogger(TaxasAsaasService.class);
    private static final Duration VALIDADE = Duration.ofMinutes(5);
    /** Falha também fica guardada, por pouco: a Central fora do ar não leva uma chamada de 10 s a cada abertura da folha. */
    private static final Duration VALIDADE_DA_FALHA = Duration.ofSeconds(30);
    private static final int MAXIMO_LINHAS = 30;
    private static final long MAXIMO_VALOR_FIXO_CENTAVOS = 10_000_000L;
    private static final int MAXIMO_PERCENTUAL_MILESIMOS = 100_000;
    private static final int MAXIMO_PRAZO_DIAS = 365;

    /**
     * Uma taxa da Central em unidades inteiras: {@code valorFixoCentavos} em centavos e {@code percentualMilesimos} em milésimos
     * de ponto percentual (2,99% = 2990), arredondados uma vez aqui; {@code prazoDias} nulo = o operador ainda não informou.
     */
    public record Taxa(String codigo, String descricao, long valorFixoCentavos, int percentualMilesimos, String unidade,
                       Integer franquiaMensal, Integer prazoDias) { }

    public record Tabela(String aviso, String atualizadoEm, List<Taxa> taxas) { }

    private record Guardada(Instant valeAte, Optional<Tabela> tabela) { }

    private final ObjectProvider<CentralClient> centralProvider;
    private final IntegracaoProperties propriedades;
    private final JsonMapper json;
    private final Clock relogio;
    private volatile Guardada guardada;

    @Autowired
    public TaxasAsaasService(ObjectProvider<CentralClient> centralProvider, IntegracaoProperties propriedades, JsonMapper json) {
        this(centralProvider, propriedades, json, Clock.systemUTC());
    }

    TaxasAsaasService(ObjectProvider<CentralClient> centralProvider, IntegracaoProperties propriedades, JsonMapper json,
                      Clock relogio) {
        this.centralProvider = centralProvider;
        this.propriedades = propriedades;
        this.json = json;
        this.relogio = relogio;
    }

    /** A tabela da Central, ou vazio quando não foi possível lê-la. */
    public Optional<Tabela> tabela() {
        if (!propriedades.ativa()) {
            return Optional.empty();
        }
        Guardada atual = guardada;
        if (atual != null && relogio.instant().isBefore(atual.valeAte())) {
            return atual.tabela();
        }
        synchronized (this) {
            atual = guardada;
            if (atual != null && relogio.instant().isBefore(atual.valeAte())) {
                return atual.tabela();
            }
            // shortcut: uma instância só guarda o cache (a API roda em uma); com mais de uma, cada uma chama a Central por conta.
            Optional<Tabela> lida = buscar();
            guardada = new Guardada(relogio.instant().plus(lida.isPresent() ? VALIDADE : VALIDADE_DA_FALHA), lida);
            return lida;
        }
    }

    private Optional<Tabela> buscar() {
        CentralClient central = centralProvider.getIfAvailable();
        if (central == null) {
            return Optional.empty();
        }
        try {
            CentralClient.Resposta resposta = central.get("/integracao/v1/produtos/" + propriedades.produto() + "/taxas-asaas");
            if (!resposta.sucesso()) {
                LOG.warn("Taxas do Asaas: a central respondeu {}.", resposta.status());
                return Optional.empty();
            }
            Optional<Tabela> tabela = interpretar(json.readTree(resposta.corpo()));
            if (tabela.isEmpty()) {
                LOG.warn("Taxas do Asaas: resposta da central fora do contrato.");
            }
            return tabela;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (IOException | RuntimeException e) {
            LOG.warn("Taxas do Asaas: a central não respondeu ({}).", e.getClass().getSimpleName());
            return Optional.empty();
        }
    }

    /**
     * Lê o corpo campo a campo (campo novo da Central passa batido). Linha sem valor fixo e percentual válidos é descartada:
     * some da folha em vez de aparecer como taxa zero. Sem nenhuma linha válida, a resposta inteira conta como falha.
     */
    static Optional<Tabela> interpretar(JsonNode corpo) {
        JsonNode linhas = corpo.path("taxas");
        if (!linhas.isArray()) {
            return Optional.empty();
        }
        List<Taxa> taxas = new ArrayList<>();
        for (JsonNode linha : linhas) {
            if (taxas.size() >= MAXIMO_LINHAS) {
                break;
            }
            linha(linha).ifPresent(taxas::add);
        }
        if (taxas.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new Tabela(texto(corpo.path("aviso"), 300), texto(corpo.path("atualizadoEm"), 40), List.copyOf(taxas)));
    }

    private static Optional<Taxa> linha(JsonNode n) {
        String codigo = texto(n.path("codigo"), 40);
        Long fixo = escalar(n.path("valorFixo"), 2, MAXIMO_VALOR_FIXO_CENTAVOS);
        Long percentual = escalar(n.path("percentual"), 3, MAXIMO_PERCENTUAL_MILESIMOS);
        if (codigo == null || fixo == null || percentual == null) {
            return Optional.empty();
        }
        return Optional.of(new Taxa(codigo, texto(n.path("descricao"), 120), fixo, percentual.intValue(), texto(n.path("unidade"), 60),
                inteiro(n.path("franquiaMensal"), Integer.MAX_VALUE), inteiro(n.path("prazoDias"), MAXIMO_PRAZO_DIAS)));
    }

    /** Número da Central em reais ou pontos → inteiro na escala pedida, com arredondamento único e sem ponto flutuante. */
    private static Long escalar(JsonNode n, int casas, long maximo) {
        if (!n.isNumber()) {
            return null;
        }
        BigDecimal valor = n.decimalValue().movePointRight(casas).setScale(0, RoundingMode.HALF_UP);
        return valor.signum() < 0 || valor.compareTo(BigDecimal.valueOf(maximo)) > 0 ? null : valor.longValueExact();
    }

    private static Integer inteiro(JsonNode n, int maximo) {
        return n.isIntegralNumber() && n.canConvertToInt() && n.intValue() >= 0 && n.intValue() <= maximo ? n.intValue() : null;
    }

    private static String texto(JsonNode n, int maximo) {
        if (!n.isString() || n.stringValue().isBlank()) {
            return null;
        }
        String t = n.stringValue().strip();
        return t.length() > maximo ? t.substring(0, maximo) : t;
    }
}
