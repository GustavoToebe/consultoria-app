package br.com.treinos.api.notificacoes;

import br.com.treinos.api.integracao.CentralClient;
import br.com.treinos.api.integracao.IntegracaoProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Busca periódica dos comunicados da Central (contrato v1, seção 6.10): a API chama {@code GET /integracao/v1/produtos/{produto}/comunicados}
 * (HMAC do {@link CentralClient}; o aparelho nunca fala com a Central e este app não tem rota de entrada) a cada
 * {@code treinos.comunicados.intervalo-ms} (padrão 10 min) e guarda o retrato, com upsert pelo {@code id} da Central. O que sumiu do
 * retrato foi arquivado ou expirou lá: fica encerrado aqui. Só existe com a integração ligada ({@code treinos.integracao.ativa}, que exige
 * as chaves): sem ela não há Central e o sino fica só com os avisos do sistema. Falha de rede, 4xx/5xx ou resposta fora do contrato mantém o
 * que já está guardado e tenta no próximo ciclo; item que foge do contrato (HTML, link fora de https, destino inválido) é descartado inteiro.
 * O texto nunca vai a log.
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class ComunicadosDaCentral {

    private static final Logger LOG = LoggerFactory.getLogger(ComunicadosDaCentral.class);

    /** A Central devolve no máximo 50; acima disto a resposta está fora do contrato. */
    static final int MAXIMO_DE_ITENS = 50;

    private final CentralClient central;
    private final IntegracaoProperties propriedades;
    private final ComunicadoRepositorio repositorio;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final ReentrantLock rodando = new ReentrantLock();

    ComunicadosDaCentral(CentralClient central, IntegracaoProperties propriedades, ComunicadoRepositorio repositorio, JsonMapper json,
                         PlatformTransactionManager transacoes) {
        this.central = central;
        this.propriedades = propriedades;
        this.repositorio = repositorio;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(fixedDelayString = "${treinos.comunicados.intervalo-ms:600000}", initialDelayString = "${treinos.comunicados.atraso-inicial-ms:30000}")
    public void periodica() {
        buscar();
    }

    /** Uma rodada. Nunca lança. Devolve quantos comunicados ficaram vivos, ou -1 se a busca falhou (nada mudou). */
    public int buscar() {
        if (!rodando.tryLock()) {
            return -1;
        }
        try {
            CentralClient.Resposta resposta = central.get("/integracao/v1/produtos/" + propriedades.produto() + "/comunicados");
            if (!resposta.sucesso()) {
                LOG.warn("Busca de comunicados: a Central respondeu {}; mantém o que está guardado.", resposta.status());
                return -1;
            }
            List<ComunicadoDaCentral> vivos = lerRetrato(resposta.corpo());
            if (vivos == null) {
                LOG.warn("Busca de comunicados: resposta fora do contrato; mantém o que está guardado.");
                return -1;
            }
            aplicar(vivos);
            return vivos.size();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        } catch (IOException | RuntimeException e) {
            LOG.warn("Busca de comunicados falhou ({}); mantém o que está guardado.", e.getClass().getSimpleName());
            return -1;
        } finally {
            rodando.unlock();
        }
    }

    /** Nulo = a resposta não tem a lista {@code comunicados} (não confundir com lista vazia, que encerra tudo). */
    List<ComunicadoDaCentral> lerRetrato(byte[] corpo) {
        JsonNode lista = json.readTree(corpo).path("comunicados");
        if (!lista.isArray() || lista.size() > MAXIMO_DE_ITENS) {
            return null;
        }
        List<ComunicadoDaCentral> vivos = new ArrayList<>();
        int descartados = 0;
        for (JsonNode item : lista) {
            var c = ComunicadoDaCentral.de(item);
            if (c.isPresent()) {
                vivos.add(c.get());
            } else {
                descartados++;
            }
        }
        if (descartados > 0) {
            LOG.warn("Busca de comunicados: {} item(ns) fora do contrato descartado(s).", descartados);
        }
        return vivos;
    }

    /** Atômico: o retrato inteiro entra ou nada muda. O que estava vivo e não veio é encerrado. */
    void aplicar(List<ComunicadoDaCentral> vivos) {
        transacao.executeWithoutResult(s -> gravarRetrato(vivos));
    }

    private void gravarRetrato(List<ComunicadoDaCentral> vivos) {
        Set<UUID> vindos = new HashSet<>();
        for (ComunicadoDaCentral c : vivos) {
            repositorio.gravar(c);
            vindos.add(c.id());
        }
        List<UUID> sumidos = new ArrayList<>(repositorio.idsVivos());
        sumidos.removeAll(vindos);
        repositorio.encerrar(sumidos);
    }
}
