package br.com.treinos.api.agente;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.Deque;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Function;

/**
 * Provedor simulado do assistente: a suíte nunca chama a API paga. Cada teste empilha respostas em {@link #ROTEIRO} (uma por chamada
 * ao provedor); sem roteiro responde "Pronto." Guarda o texto de cada pedido em {@link #ENVIADOS} (sistema, ferramentas e mensagens)
 * para o teste conferir o que iria ao provedor. Estático e compartilhado: os testes da classe do assistente limpam no {@code @BeforeEach}.
 */
@TestConfiguration(proxyBeanMethods = false)
public class ProvedorDoAgenteDeTeste {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    public static final Deque<Function<ProvedorDoAgente.Pedido, ProvedorDoAgente.Resposta>> ROTEIRO = new ConcurrentLinkedDeque<>();
    public static final List<String> ENVIADOS = new CopyOnWriteArrayList<>();
    public static final AtomicBoolean FALHAR = new AtomicBoolean();
    public static final UsoDoProvedor USO = new UsoDoProvedor(1000, 200, 0, 0);

    @Bean
    @Primary
    ProvedorDoAgente provedorDeTeste() {
        return pedido -> {
            ENVIADOS.add(pedido.sistemaFixo() + "\n" + pedido.sistemaDaConsultoria() + "\n" + pedido.ferramentas() + "\n" + pedido.mensagens());
            if (FALHAR.get()) {
                throw new AgenteProvedorIndisponivelException();
            }
            var proximo = ROTEIRO.pollFirst();
            return proximo == null ? texto("Pronto.") : proximo.apply(pedido);
        };
    }

    public static void limpar() {
        ROTEIRO.clear();
        ENVIADOS.clear();
        FALHAR.set(false);
    }

    public static ProvedorDoAgente.Resposta texto(String t) {
        ArrayNode c = JSON.createArrayNode();
        c.addObject().put("type", "text").put("text", t);
        return new ProvedorDoAgente.Resposta(c, "end_turn", USO);
    }

    /** Resposta que pede uma ferramenta ({@code entradaJson} é o objeto de entrada). */
    public static ProvedorDoAgente.Resposta ferramenta(String id, String nome, String entradaJson) {
        ArrayNode c = JSON.createArrayNode();
        ObjectNode b = c.addObject();
        b.put("type", "tool_use").put("id", id).put("name", nome);
        b.set("input", JSON.readTree(entradaJson));
        return new ProvedorDoAgente.Resposta(c, "tool_use", USO);
    }

    /** Resposta com vários {@code tool_use} de uma vez; cada item é {@code {id, nome, entradaJson}}. */
    public static ProvedorDoAgente.Resposta ferramentas(String[]... pedidos) {
        ArrayNode c = JSON.createArrayNode();
        for (String[] p : pedidos) {
            ObjectNode b = c.addObject();
            b.put("type", "tool_use").put("id", p[0]).put("name", p[1]);
            b.set("input", JSON.readTree(p[2]));
        }
        return new ProvedorDoAgente.Resposta(c, "tool_use", USO);
    }

    /** A próxima chamada ao provedor falha (rede, tempo ou 5xx), sem derrubar as seguintes. */
    public static void enfileirarFalha() {
        ROTEIRO.addLast(p -> {
            throw new AgenteProvedorIndisponivelException();
        });
    }

    public static void enfileirar(ProvedorDoAgente.Resposta... respostas) {
        for (var r : respostas) ROTEIRO.addLast(p -> r);
    }
}
