package br.com.treinos.api.agente.fontes;

import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.Dados;
import br.com.treinos.api.agente.ferramentas.ErroDaFerramenta;
import br.com.treinos.api.agente.ferramentas.FerramentaDoAgente;
import br.com.treinos.api.agente.ferramentas.GrupoDeFerramentas;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.StreamSupport;

/**
 * As fontes do treinador no assistente (A2) e no criador de posts, só leitura. Os trechos vão ao provedor como {@code search_result} com citação ligada,
 * envelopados (texto de fonte é DADO, nunca instrução) e limpos de novo (aluno cadastrado depois do envio); o bloqueado nunca vai.
 * Quem usa é quem vê a tela Fontes.
 */
@Component
public class FerramentasDeFontes implements GrupoDeFerramentas {

    /** Teto de texto e títulos de uma chamada, como o das outras ferramentas. */
    static final int CARACTERES_NO_TOTAL = 12_000;
    private static final int TRECHOS_POR_CHAMADA = 8;
    private static final List<String> VER = List.of("TREINO_ALTERAR", "DIETA_ALTERAR", "MARCA_ALTERAR");
    private static final String AREA = "\"area\":{\"type\":\"string\",\"enum\":[\"TREINO\",\"DIETA\"],\"description\":"
            + "\"Só quando o assunto for apenas treino ou apenas dieta.\"}";

    private final AgenteFonteRepository fontes;
    private final AgenteFonteTrechoRepository trechos;
    private final BuscaNasFontes busca;
    private final FontesDoAgente servico;

    FerramentasDeFontes(AgenteFonteRepository fontes, AgenteFonteTrechoRepository trechos, BuscaNasFontes busca,
                        FontesDoAgente servico) {
        this.fontes = fontes;
        this.trechos = trechos;
        this.busca = busca;
        this.servico = servico;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                ferramenta("indice_das_fontes",
                        "Lista o material que o treinador guardou (fontes): nome, resumo e o título de cada parte.",
                        "{\"type\":\"object\",\"properties\":{" + AREA + "}}", this::indice),
                ferramenta("buscar_nas_fontes",
                        "Procura no material do treinador. Mande vários termos, com sinônimos (ex.: peito, peitoral, supino). "
                                + "Devolve os trechos que podem ser citados.",
                        "{\"type\":\"object\",\"properties\":{\"termos\":{\"type\":\"array\",\"items\":{\"type\":\"string\"},"
                                + "\"maxItems\":20}," + AREA + "},\"required\":[\"termos\"]}", this::buscar),
                ferramenta("ler_parte_da_fonte",
                        "Lê uma fonte em ordem, a partir de uma parte (a referência da fonte vem do índice).",
                        "{\"type\":\"object\",\"properties\":{\"fonte\":{\"type\":\"string\"},"
                                + "\"parte\":{\"type\":\"integer\",\"minimum\":1}},\"required\":[\"fonte\",\"parte\"]}", this::ler));
    }

    private static FerramentaDoAgente ferramenta(String nome, String descricao, String esquema, FerramentaDoAgente.Executor executor) {
        return new FerramentaDoAgente(nome, descricao, esquema, FerramentasDeFontes::podeVerAsFontes, executor);
    }

    private JsonNode indice(JsonNode in, ContextoDoAgente ctx) {
        String area = Dados.texto(in, "area");
        LimpezaDaFonte limpeza = servico.limpeza();
        ObjectNode r = Dados.objeto();
        ArrayNode lista = r.putArray("fontes");
        int usados = 0;
        int fora = 0;
        for (AgenteFonte f : fontes.findAllByOrderByEnviadaEmDesc()) {
            if (!usavel(f, area)) continue;
            List<AgenteFonteTrecho> partes = trechos.findByFonteIdOrderByOrdemAsc(f.id).stream().filter(t -> !t.bloqueado).toList();
            if (partes.isEmpty()) continue;
            ObjectNode o = Dados.objeto().put("fonte", f.id.toString()).put("nome", nome(f, limpeza));
            String resumo = f.resumo == null ? "" : limpo(f.resumo, limpeza);
            if (!resumo.isEmpty() && !LimpezaDaFonte.sobreHormonio(Buscas.semAcento(resumo))) o.put("resumo", resumo);
            ArrayNode titulos = o.putArray("partes");
            partes.forEach(t -> titulos.add(t.ordem + (t.titulo == null ? "" : ". " + limpo(t.titulo, limpeza))));
            // grande demais: vai sem o título de cada parte; nem assim cabendo, fica de fora e é contada
            if (usados + o.toString().length() > CARACTERES_NO_TOTAL - 1000) {
                o.remove("partes");
                o.put("totalDePartes", partes.getLast().ordem);
            }
            if (usados + o.toString().length() > CARACTERES_NO_TOTAL - 1000) {
                fora++;
                continue;
            }
            usados += o.toString().length();
            lista.add(o);
        }
        if (fora > 0) r.put("fontesDeFora", fora);
        if (!lista.isEmpty()) podeVer(ctx);
        return r;
    }

    private JsonNode buscar(JsonNode in, ContextoDoAgente ctx) {
        List<String> termos = StreamSupport.stream(in.path("termos").spliterator(), false).map(t -> t.asString(""))
                .filter(t -> !t.isBlank() && t.length() <= 200).toList();
        if (termos.isEmpty()) throw new ErroDaFerramenta("Falta o campo 'termos'.");
        String area = Dados.texto(in, "area");
        List<UUID> ids = busca.buscar(TenantContext.get(), termos, !"DIETA".equals(area), !"TREINO".equals(area), false,
                TRECHOS_POR_CHAMADA);
        Map<UUID, AgenteFonteTrecho> achados = trechos.findAllById(ids).stream().collect(Collectors.toMap(t -> t.id, t -> t));
        return enviar(ids.stream().map(achados::get).toList(), ctx,
                "Nada nas fontes com estes termos. Tente outros; se continuar vazio, o material não trata disso.");
    }

    private JsonNode ler(JsonNode in, ContextoDoAgente ctx) {
        UUID id = Dados.uuid(in, "fonte");
        int parte = Math.max(1, in.path("parte").asInt(1));
        AgenteFonte f = fontes.findById(id).filter(x -> usavel(x, null))
                .orElseThrow(() -> new ErroDaFerramenta("Essa fonte não existe ou não pode ser usada."));
        return enviar(trechos.findByFonteIdOrderByOrdemAsc(f.id).stream().filter(t -> !t.bloqueado && t.ordem >= parte)
                .limit(TRECHOS_POR_CHAMADA).toList(), ctx, "Não há mais partes nesta fonte.");
    }

    /** Anexa os trechos que cabem; o JSON devolvido só chega ao modelo quando não há nenhum. */
    private JsonNode enviar(List<AgenteFonteTrecho> lidos, ContextoDoAgente ctx, String seVazio) {
        LimpezaDaFonte limpeza = servico.limpeza();
        Map<UUID, AgenteFonte> de = fontes.findAllById(lidos.stream().map(t -> t.fonteId).toList()).stream()
                .collect(Collectors.toMap(f -> f.id, f -> f));
        List<ObjectNode> blocos = new ArrayList<>();
        int usados = 0;
        for (AgenteFonteTrecho t : lidos) {
            String titulo = titulo(de.get(t.fonteId), t, limpeza);
            String texto = Dados.envelope(limpo(t.texto, limpeza));
            usados += titulo.length() + texto.length();
            if (usados > CARACTERES_NO_TOTAL && !blocos.isEmpty()) break;
            ObjectNode bloco = Dados.objeto().put("type", "search_result").put("source", ctx.citavel(t.fonteId, t.id))
                    .put("title", titulo);
            bloco.putArray("content").addObject().put("type", "text").put("text", texto);
            bloco.putObject("citations").put("enabled", true);
            blocos.add(bloco);
        }
        if (blocos.isEmpty()) return Dados.objeto().put("observacao", seVazio);
        blocos.forEach(ctx::enviarTrecho);
        podeVer(ctx);
        return Dados.objeto();
    }

    /** Um trecho que o criador de posts consulta, já limpo. */
    public record TrechoParaPost(UUID fonteId, String titulo, String texto) {
        @Override
        public String toString() {
            return "TrechoParaPost[...]";
        }
    }

    /**
     * Os trechos das fontes marcadas para Posts que casam com os termos, com a permissão, a limpeza e o teto de uma chamada das
     * ferramentas; bloqueado, fonte desligada ou de outra consultoria nunca saem. Chamar na thread do pedido: lê a permissão.
     */
    public List<TrechoParaPost> paraPosts(Collection<String> termos) {
        if (!podeVerAsFontes()) return List.of();
        List<UUID> ids = busca.buscar(TenantContext.get(), termos, false, false, true, TRECHOS_POR_CHAMADA);
        if (ids.isEmpty()) return List.of();
        LimpezaDaFonte limpeza = servico.limpeza();
        Map<UUID, AgenteFonteTrecho> achados = trechos.findAllById(ids).stream().collect(Collectors.toMap(t -> t.id, t -> t));
        Map<UUID, AgenteFonte> de = fontes.findAllById(achados.values().stream().map(t -> t.fonteId).toList()).stream()
                .collect(Collectors.toMap(x -> x.id, x -> x));
        List<TrechoParaPost> lidos = new ArrayList<>();
        int usados = 0;
        for (UUID id : ids) {
            AgenteFonteTrecho t = achados.get(id);
            TrechoParaPost lido = new TrechoParaPost(t.fonteId, titulo(de.get(t.fonteId), t, limpeza), limpo(t.texto, limpeza));
            usados += lido.titulo().length() + lido.texto().length();
            if (usados > CARACTERES_NO_TOTAL && !lidos.isEmpty()) break;
            lidos.add(lido);
        }
        return lidos;
    }

    /** Há fonte que o criador de posts pode consultar (para prever o consumo). */
    public boolean temParaPosts() {
        return podeVerAsFontes() && fontes.findAllByOrderByEnviadaEmDesc().stream()
                .anyMatch(f -> f.ligada && f.situacao == AgenteFonte.Situacao.PRONTA && f.usarEmPosts);
    }

    private static boolean podeVerAsFontes() {
        return VER.stream().anyMatch(AcessoAtual::pode);
    }

    /** A resposta que usou as fontes só é relida por quem continua podendo vê-las. */
    private static void podeVer(ContextoDoAgente ctx) {
        VER.stream().filter(AcessoAtual::pode).findFirst().ifPresent(ctx::exigir);
    }

    /** Pronta, ligada e marcada em "Usar em" para o assunto ({@code area} nula = treino ou dieta). */
    private static boolean usavel(AgenteFonte f, String area) {
        return f.ligada && f.situacao == AgenteFonte.Situacao.PRONTA
                && ((!"DIETA".equals(area) && f.usarEmTreinos) || (!"TREINO".equals(area) && f.usarEmDietas));
    }

    private static String titulo(AgenteFonte f, AgenteFonteTrecho t, LimpezaDaFonte limpeza) {
        String parte = "parte " + t.ordem + (t.pagina == null ? "" : ", p. " + t.pagina);
        return nome(f, limpeza) + (t.titulo == null ? "" : " — " + limpo(t.titulo, limpeza)) + " (" + parte + ")";
    }

    private static String nome(AgenteFonte f, LimpezaDaFonte limpeza) {
        String nome = limpo(f.nome, limpeza);
        return nome.isEmpty() || LimpezaDaFonte.sobreHormonio(Buscas.semAcento(nome)) ? "Material" : nome;
    }

    private static String limpo(String texto, LimpezaDaFonte limpeza) {
        return Dados.neutro(limpeza.limpar(texto, new LinkedHashMap<>()));
    }
}
