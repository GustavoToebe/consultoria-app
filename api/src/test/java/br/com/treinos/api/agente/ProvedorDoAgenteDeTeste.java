package br.com.treinos.api.agente;

import br.com.treinos.api.agente.ferramentas.CatalogoDeFerramentas;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.GrupoDeFerramentas;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.Deque;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.BiFunction;
import java.util.function.Consumer;
import java.util.function.Function;

/**
 * Provedor simulado do assistente: a suíte nunca chama a API paga. Cada teste empilha respostas em {@link #ROTEIRO} (uma por chamada
 * ao provedor); sem roteiro responde "Pronto." Guarda o texto de cada pedido em {@link #ENVIADOS} (sistema, ferramentas e mensagens)
 * para o teste conferir o que iria ao provedor. A classificação do assunto é respondida à parte ({@link #ASSUNTOS}, padrão
 * ALTERACAO, sem uso), para não gastar roteiro. Como o roteiro escreve identificadores e o modelo só conhece referências, o catálogo
 * daqui os troca antes de executar, a não ser com {@link #IDS_CRUS}. A troca para o modelo de plano fica desligada (os roteiros
 * contam uma chamada por resposta), a não ser com {@link #TROCAR_DE_MODELO}. Estático e compartilhado: os testes da classe do assistente limpam no {@code @BeforeEach}.
 */
@TestConfiguration(proxyBeanMethods = false)
public class ProvedorDoAgenteDeTeste {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    public static final Deque<Function<ProvedorDoAgente.Pedido, ProvedorDoAgente.Resposta>> ROTEIRO = new ConcurrentLinkedDeque<>();
    public static final List<String> ENVIADOS = new CopyOnWriteArrayList<>();
    public static final AtomicBoolean FALHAR = new AtomicBoolean();
    public static final UsoDoProvedor USO = new UsoDoProvedor(1000, 200, 0, 0);
    /** Próximas respostas da classificação, na ordem; vazio = ALTERACAO. */
    public static final Deque<String> ASSUNTOS = new ConcurrentLinkedDeque<>();
    /** Roda durante a próxima classificação: o que muda enquanto o provedor responde. */
    public static final AtomicReference<Runnable> AO_CLASSIFICAR = new AtomicReference<>();
    /** O que foi à classificação. */
    public static final List<String> CLASSIFICADOS = new CopyOnWriteArrayList<>();
    /** Os identificadores do roteiro chegam ao catálogo como o modelo os escreveu. */
    public static final AtomicBoolean IDS_CRUS = new AtomicBoolean();

    /** O pedido de treino ou dieta troca de modelo, como em produção. */
    public static final AtomicBoolean TROCAR_DE_MODELO = new AtomicBoolean();

    /** As mensagens de cada chamada ao assistente (a última tem os resultados de ferramenta do turno). */
    public static final List<ArrayNode> MENSAGENS = new CopyOnWriteArrayList<>();
    /** Nomes das ferramentas cuja definição foi ao provedor. */
    public static final Set<String> OFERECIDAS = ConcurrentHashMap.newKeySet();
    /** Só na rodada com o modelo real ({@code ProvasDoOverIntegrationTest}): responde no lugar do roteiro. */
    public static final AtomicReference<ProvedorDoAgente> REAL = new AtomicReference<>();

    /** Respostas em fluxo: o teste escreve os pedaços e pode parar no meio. Vazio = o roteiro, com o texto de uma vez. */
    public static final Deque<BiFunction<ProvedorDoAgente.Pedido, Consumer<String>, ProvedorDoAgente.Resposta>> FLUXOS =
            new ConcurrentLinkedDeque<>();

    @Bean
    @Primary
    ProvedorDoAgente provedorDeTeste() {
        ProvedorDoAgente deUmaVez = roteirizado();
        return new ProvedorDoAgente() {
            @Override
            public Resposta completar(Pedido pedido) {
                return deUmaVez.completar(pedido);
            }

            @Override
            public Resposta completar(Pedido pedido, Consumer<String> aoTexto) {
                var fluxo = FLUXOS.pollFirst();
                if (fluxo == null) {
                    return ProvedorDoAgente.super.completar(pedido, aoTexto);
                }
                ENVIADOS.add(pedido.sistemaFixo() + "\n" + pedido.mensagens());
                return fluxo.apply(pedido, aoTexto);
            }
        };
    }

    private static ProvedorDoAgente roteirizado() {
        return pedido -> {
            if (pedido.sistemaFixo().startsWith(ClassificadorDeAssunto.INSTRUCOES)) {
                CLASSIFICADOS.add(pedido.mensagens().toString());
                ProvedorDoAgente real = REAL.get();
                if (real != null) return real.completar(pedido);
                Runnable durante = AO_CLASSIFICAR.getAndSet(null);
                if (durante != null) durante.run();
                if (FALHAR.get()) {
                    throw new AgenteProvedorIndisponivelException();
                }
                String assunto = ASSUNTOS.pollFirst();
                return new ProvedorDoAgente.Resposta(texto(assunto == null ? "ALTERACAO" : assunto).conteudo(), "end_turn",
                        new UsoDoProvedor(0, 0, 0, 0));
            }
            ENVIADOS.add(pedido.sistemaFixo() + "\n" + pedido.sistemaDaConsultoria() + "\n" + pedido.ferramentas() + "\n" + pedido.mensagens());
            MENSAGENS.add(pedido.mensagens().deepCopy());
            if (pedido.ferramentas() != null) pedido.ferramentas().forEach(f -> OFERECIDAS.add(f.path("name").asString("")));
            ProvedorDoAgente real = REAL.get();
            if (real != null) return real.completar(pedido);
            if (FALHAR.get()) {
                throw new AgenteProvedorIndisponivelException();
            }
            var proximo = ROTEIRO.pollFirst();
            return proximo == null ? texto("Pronto.") : proximo.apply(pedido);
        };
    }

    @Bean
    @Primary
    MotoresDoOver motoresSemTroca() {
        return new MotoresDoOver() {
            @Override
            public Motor motor(ForcaDoOver forca, Uso uso) {
                return super.motor(forca, uso == Uso.PLANO && !TROCAR_DE_MODELO.get() ? Uso.CONVERSA : uso);
            }
        };
    }

    @Bean
    @Primary
    CatalogoDeFerramentas catalogoComReferencias(List<GrupoDeFerramentas> grupos, JsonMapper json) {
        return new CatalogoDeFerramentas(grupos, json) {
            @Override
            public Resultado executar(String nome, JsonNode entrada, ContextoDoAgente ctx) {
                return super.executar(nome, IDS_CRUS.get() ? entrada : json.readTree(ctx.referencias().ocultar(entrada.toString())), ctx);
            }
        };
    }

    public static void limpar() {
        ASSUNTOS.clear();
        CLASSIFICADOS.clear();
        AO_CLASSIFICAR.set(null);
        IDS_CRUS.set(false);
        TROCAR_DE_MODELO.set(false);
        ROTEIRO.clear();
        FLUXOS.clear();
        ENVIADOS.clear();
        MENSAGENS.clear();
        OFERECIDAS.clear();
        REAL.set(null);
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
