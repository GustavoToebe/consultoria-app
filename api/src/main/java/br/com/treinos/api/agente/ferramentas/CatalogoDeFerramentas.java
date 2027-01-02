package br.com.treinos.api.agente.ferramentas;

import br.com.plataforma.comum.web.ApiException;
import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Reúne as ferramentas e as executa com as travas: só as permitidas a quem está logado vão ao modelo, e a execução confere a
 * permissão de novo (o modelo pode inventar o nome de uma ferramenta que não recebeu). Cada ferramenta precisa de uma linha em
 * {@link OperacaoDoAgente}, que dá a permissão exigida: sem a linha, a API não sobe.
 */
@Component
public class CatalogoDeFerramentas {

    private static final Logger LOG = LoggerFactory.getLogger(CatalogoDeFerramentas.class);
    /** Teto de qualquer lista na entrada de uma ferramenta (a ferramenta pode exigir menos). */
    static final int LISTA_MAXIMA = 20;
    /** Teto do resultado de UMA ferramenta (o resultado volta ao provedor a cada rodada e custa crédito e tempo). */
    public static final int RESULTADO_MAXIMO_CARACTERES = 12_000;

    /**
     * Pedir uma destas é montar ou revisar treino ou dieta: a mensagem passa ao modelo de plano da força
     * ({@code MotoresDoOver}). São as leituras do plano e tudo o que prepara prévia.
     */
    public static final Set<String> DE_PLANO = Stream.concat(Stream.of("ler_plano_treino", "ler_plano_dieta"),
                    Arrays.stream(OperacaoDoAgente.values()).filter(o -> o.tipo() == OperacaoDoAgente.Tipo.PROPOSTA)
                            .map(OperacaoDoAgente::nome))
            .collect(Collectors.toUnmodifiableSet());

    /** {@code conteudo}: texto do resultado, já no envelope de dado do sistema; {@code anexos}: blocos de imagem, documento ou texto. */
    public record Resultado(String conteudo, boolean erro, List<ObjectNode> anexos) {
    }

    private final Map<String, FerramentaDoAgente> porNome = new LinkedHashMap<>();
    private final JsonMapper json;

    public CatalogoDeFerramentas(List<GrupoDeFerramentas> grupos, JsonMapper json) {
        this.json = json;
        for (GrupoDeFerramentas g : grupos) {
            for (FerramentaDoAgente f : g.ferramentas()) {
                if (porNome.put(f.nome(), sobAPolitica(f)) != null) throw new IllegalStateException("Ferramenta repetida: " + f.nome());
            }
        }
    }

    /** A permissão é a da política; a da própria ferramenta só restringe mais (chave desligada, perfil Administrador). */
    private static FerramentaDoAgente sobAPolitica(FerramentaDoAgente f) {
        OperacaoDoAgente operacao = OperacaoDoAgente.de(f.nome()).orElseThrow(
                () -> new IllegalStateException("Ferramenta sem linha na política do assistente: " + f.nome()));
        return new FerramentaDoAgente(f.nome(), f.descricao(), f.esquema(),
                () -> operacao.permitida() && f.permitida().getAsBoolean(), f.executor());
    }

    public int total() {
        return porNome.size();
    }

    /** Definições (formato do Claude) só das ferramentas que o usuário logado pode usar. */
    public ArrayNode definicoesPermitidas() {
        return definicoesPermitidas(o -> true);
    }

    /** Das permitidas, só as úteis a esta mensagem ({@link OperacaoDoAgente#serveA}). */
    public ArrayNode definicoesPermitidas(Predicate<OperacaoDoAgente> util) {
        ArrayNode lista = json.createArrayNode();
        for (FerramentaDoAgente f : porNome.values()) {
            if (!f.permitida().getAsBoolean() || !util.test(OperacaoDoAgente.de(f.nome()).orElseThrow())) continue;
            ObjectNode def = lista.addObject();
            def.put("name", f.nome());
            def.put("description", f.descricao());
            def.set("input_schema", json.readTree(f.esquema()));
        }
        return lista;
    }

    public Resultado executar(String nome, JsonNode entrada, ContextoDoAgente contexto) {
        FerramentaDoAgente f = porNome.get(nome);
        if (f == null || !f.permitida().getAsBoolean()) {
            return erro("Esta ação não está disponível para o seu perfil.", List.of());
        }
        if (temListaGrande(entrada)) {
            return erro("Lista grande demais na entrada (no máximo " + LISTA_MAXIMA + " itens). Peça menos por vez.", List.of());
        }
        OperacaoDoAgente operacao = OperacaoDoAgente.de(nome).orElseThrow();
        if (operacao.tipo() == OperacaoDoAgente.Tipo.PROPOSTA && contexto.somenteConsulta()) {
            return erro("Nesta mensagem só consulto, não preparo alteração. Se a pessoa quiser mudar algo, peça que escreva o que "
                    + "quer alterar.", List.of());
        }
        try {
            entrada = contexto.referencias().resolver(entrada);
        } catch (ErroDaFerramenta e) {
            return erro(e.getMessage(), List.of());
        }
        // o aluno é o da conversa: o id que o modelo escrever só vale se for o dele
        UUID foco = contexto.alunoContextoId();
        String pedido = entrada.path("alunoId").asText("");
        if (!pedido.isEmpty() && (foco == null || !pedido.equalsIgnoreCase(foco.toString()))) {
            return erro("Só consulto o aluno desta conversa. Para ver outro aluno, a pessoa abre uma conversa dele.", List.of());
        }
        if (operacao.escopo() == OperacaoDoAgente.Escopo.ALUNO_DA_CONVERSA) {
            if (foco == null) {
                return erro("Esta conversa é geral. Para ver dados de um aluno, a pessoa abre uma conversa dele.", List.of());
            }
            ObjectNode comAluno = entrada.isObject() ? (ObjectNode) entrada.deepCopy() : json.createObjectNode();
            entrada = comAluno.put("alunoId", foco.toString());
        }
        citarAluno(entrada, contexto);
        contexto.usou(operacao); // mesmo que a ferramenta falhe: na dúvida, a resposta exige mais
        // Toda ferramenta de saúde do aluno passa por aqui; o resumo do aluno omite sozinho só o objetivo e as observações.
        if (operacao.sensibilidade() == OperacaoDoAgente.Sensibilidade.SAUDE && operacao.escopo() == OperacaoDoAgente.Escopo.ALUNO_DA_CONVERSA
                && operacao != OperacaoDoAgente.LER_CONTEXTO_ALUNO) {
            if (contexto.saudeBloqueada() != null) {
                return erro("Não posso consultar os dados de saúde deste aluno. " + contexto.saudeBloqueada()
                        + " Os dados continuam disponíveis nas telas da ficha.", List.of());
            }
            contexto.marcarSaude();
        }
        try {
            JsonNode resultado = f.executor().executar(entrada, contexto);
            String corpo = contexto.referencias().ocultar(json.writeValueAsString(resultado));
            // devolve um erro orientando a pedir menos, nunca um JSON cortado no meio
            if (corpo.length() > RESULTADO_MAXIMO_CARACTERES) {
                return erro("Resultado cortado: grande demais para devolver inteiro. Peça menos itens por vez ou restrinja a busca.", List.of());
            }
            return new Resultado(Dados.envelope(corpo), false, contexto.retirarAnexos());
        } catch (ErroDaFerramenta e) {
            return erro(e.getMessage(), e.detalhes());
        } catch (AccessDeniedException e) {
            return erro("Sem permissão para esta ação.", List.of());
        } catch (ApiException e) {
            // a mensagem do serviço pode repetir dado do pedido ou do aluno: o modelo recebe só um texto fixo
            return erro(e.getStatus().value() == 404 ? "Aluno não encontrado, ou o registro pedido não existe."
                    : "O sistema não permitiu esta consulta.", List.of());
        } catch (RuntimeException e) {
            // só a classe: a mensagem pode trazer dado do aluno
            LOG.warn("Falha inesperada em ferramenta do assistente: {}", e.getClass().getSimpleName());
            return erro("Não consegui executar esta ação agora.", List.of());
        } finally {
            contexto.retirarAnexos(); // ferramenta que falhou depois de anexar não deixa arquivo para a próxima
        }
    }

    private static boolean temListaGrande(JsonNode no) {
        if (no.isArray() && no.size() > LISTA_MAXIMA) return true;
        for (JsonNode filho : no) {
            if (temListaGrande(filho)) return true;
        }
        return false;
    }

    private static void citarAluno(JsonNode entrada, ContextoDoAgente contexto) {
        try {
            contexto.citar(UUID.fromString(entrada.path("alunoId").asText("")));
        } catch (IllegalArgumentException semAluno) {
            // ferramenta sem aluno, ou id inválido (a própria ferramenta recusa)
        }
    }

    /** Resposta de erro para um pedido que o servidor nem tentou executar (ex.: ações demais na mesma rodada). */
    public Resultado recusar(String mensagem) {
        return erro(mensagem, List.of());
    }

    private Resultado erro(String mensagem, List<String> detalhes) {
        ObjectNode o = json.createObjectNode();
        o.put("erro", Dados.neutro(mensagem));
        if (!detalhes.isEmpty()) {
            ArrayNode a = o.putArray("detalhes");
            detalhes.forEach(d -> a.add(Dados.neutro(d)));
        }
        return new Resultado(Dados.envelope(o.toString()), true, List.of());
    }
}
