package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.AgenteDtos.Candidato;
import br.com.treinos.api.agente.AgenteDtos.NaoEncontrado;
import br.com.treinos.api.agente.fontes.LimpezaDaFonte;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.treino.ConteudoTreino;
import jakarta.validation.Validator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Plano de treino ou de dieta NOVO, só como prévia em memória: o modelo escreve nomes, o servidor casa com a biblioteca da
 * consultoria (o que não casar fica para a pessoa escolher) e calcula kcal e macros. O esquema não tem campo de carga. Chamada sem
 * o plano devolve a lista de nomes da biblioteca. Nada daqui vai ao banco; o rascunho só nasce quando a pessoa aplica.
 */
@Component
class FerramentasDeMontagem implements GrupoDeFerramentas {

    // shortcut: biblioteca maior que isto vai cortada (o que faltar ainda casa pelo nome); paginar se alguma consultoria passar.
    private static final int LISTA_DE_NOMES_MAXIMA = 30_000;
    private static final int SERIES_MAXIMAS = 10;
    private static final int REPS_MAXIMAS = 500;
    private static final int DESCANSO_MAXIMO_SEGUNDOS = 3600;
    private static final int MOTIVOS_MAXIMOS = 8;
    private static final Pattern HORARIO = Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");
    private static final Set<String> UNIDADES = Set.of("g", "ml", "un");

    private final ExercicioRepository exercicios;
    private final AlimentoRepository alimentos;
    private final ReceitaService receitas;
    private final Validator validador;
    private final JsonMapper json;

    FerramentasDeMontagem(ExercicioRepository exercicios, AlimentoRepository alimentos, ReceitaService receitas, Validator validador,
                          JsonMapper json) {
        this.exercicios = exercicios;
        this.alimentos = alimentos;
        this.receitas = receitas;
        this.validador = validador;
        this.json = json;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        String comum = "\"titulo\":{\"type\":\"string\",\"maxLength\":80},\"objetivo\":{\"type\":\"string\",\"maxLength\":200},"
                + "\"porQue\":{\"type\":\"array\",\"description\":\"Por que o plano é assim, uma frase curta por item.\","
                + "\"items\":{\"type\":\"string\",\"maxLength\":300}},";
        String uso = " Chame primeiro sem parâmetros para receber os nomes da biblioteca; depois uma vez com o plano inteiro. ";
        return List.of(new FerramentaDoAgente("montar_plano_treino",
                        "Propõe um plano de treino NOVO para o aluno da conversa, sem mexer no atual." + uso + "Antes, saiba o objetivo e "
                                + "quantos dias por semana (uma sessão por dia de treino); sem isso, pergunte. Não há carga. Repetições "
                                + "e descanso só os que a pessoa pediu ou o método dela traz; sem isso, deixe de fora.",
                        "{\"type\":\"object\",\"properties\":{" + comum
                                + "\"sessoes\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{"
                                + "\"nome\":{\"type\":\"string\",\"maxLength\":60},\"diaSemana\":{\"type\":\"integer\",\"minimum\":1,"
                                + "\"maximum\":7,\"description\":\"1 = segunda\"},\"exercicios\":{\"type\":\"array\",\"items\":{"
                                + "\"type\":\"object\",\"properties\":{\"nome\":{\"type\":\"string\",\"maxLength\":120},"
                                + "\"series\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},\"repsMin\":{\"type\":\"integer\"},"
                                + "\"repsMax\":{\"type\":\"integer\"},\"descansoSegundos\":{\"type\":\"integer\"}},"
                                + "\"required\":[\"nome\",\"series\"]}}},\"required\":[\"nome\",\"exercicios\"]}}}}",
                        () -> true, this::treino),
                new FerramentaDoAgente("montar_plano_dieta",
                        "Propõe um plano de dieta NOVO para o aluno da conversa, sem mexer no atual." + uso + "Antes, saiba o objetivo; "
                                + "sem isso, pergunte. Kcal e macros são calculados pelo sistema.",
                        "{\"type\":\"object\",\"properties\":{" + comum
                                + "\"refeicoes\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{"
                                + "\"nome\":{\"type\":\"string\",\"maxLength\":80},\"horario\":{\"type\":\"string\",\"description\":\"HH:mm\"},"
                                + "\"itens\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{"
                                + "\"nome\":{\"type\":\"string\",\"maxLength\":160},\"quantidade\":{\"type\":\"number\"},"
                                + "\"unidade\":{\"type\":\"string\",\"enum\":[\"g\",\"ml\",\"un\"]}},"
                                + "\"required\":[\"nome\",\"quantidade\",\"unidade\"]}}},\"required\":[\"nome\",\"itens\"]}}}}",
                        () -> true, this::dieta));
    }

    private JsonNode treino(JsonNode in, ContextoDoAgente ctx) {
        List<Exercicio> biblioteca = exercicios.buscarAtivos("%").stream().filter(ItemDaBiblioteca::serve).toList();
        if (!in.has("sessoes")) {
            return lista(ctx, biblioteca, Exercicio::getGrupoMuscular, Exercicio::getNome);
        }
        exigirUmPlano(ctx);
        String objetivo = obrigatorio(ctx, in, "objetivo", 200);
        var metodologia = receitas.metodologiaPadrao();
        ConfiguracaoConsultoria config = metodologia.map(ConteudoTreino.Metodologia::configuracao)
                .orElseGet(ConfiguracaoConsultoria::padrao);
        String tipo = config.codigoTrabalho();
        var definicao = config.tipoPorCodigo(tipo);
        // como no editor, a série de trabalho nasce como "carga do dia"; é o modo, não um peso
        ConteudoTreino.Carga carga = definicao != null && definicao.cargaPadrao() != null
                && ConteudoTreino.CARGA_TRABALHO.equals(definicao.cargaPadrao().modo())
                ? ConteudoTreino.Carga.de(ConteudoTreino.CARGA_TRABALHO) : null;

        var casamento = new CasamentoDeNomes<>(biblioteca, Exercicio::getNome);
        List<NaoEncontrado> faltam = new ArrayList<>();
        List<ConteudoTreino.Sessao> sessoes = new ArrayList<>();
        for (JsonNode s : itens(in, "sessoes")) {
            String nomeDaSessao = obrigatorio(ctx, s, "nome", 60);
            List<ConteudoTreino.ExercicioPlano> doDia = new ArrayList<>();
            for (JsonNode e : itens(s, "exercicios")) {
                Integer n = Dados.inteiroNaFaixa(e, "series", 1, SERIES_MAXIMAS);
                if (n == null) throw new ErroDaFerramenta("Informe o número de séries de cada exercício.");
                Integer min = Dados.inteiroNaFaixa(e, "repsMin", 1, REPS_MAXIMAS);
                Integer max = Dados.inteiroNaFaixa(e, "repsMax", 1, REPS_MAXIMAS);
                if ((min == null) != (max == null) || (min != null && min > max)) {
                    throw new ErroDaFerramenta("Informe as duas repetições (mínima até máxima) ou nenhuma.");
                }
                Integer descanso = Dados.inteiroNaFaixa(e, "descansoSegundos", 0, DESCANSO_MAXIMO_SEGUNDOS);
                List<ConteudoTreino.Serie> series = new ArrayList<>();
                for (int i = 0; i < n; i++) {
                    series.add(ConteudoTreino.Serie.de(UUID.randomUUID(), tipo, min, max, carga).comDescanso(descanso));
                }
                String pedido = Dados.textoObrigatorio(e, "nome");
                Exercicio achado = casamento.igual(pedido);
                UUID uid = UUID.randomUUID();
                if (achado != null) {
                    doDia.add(ItemDaBiblioteca.exercicio(uid, achado, series));
                    continue;
                }
                String nome = obrigatorio(ctx, e, "nome", 120);
                doDia.add(new ConteudoTreino.ExercicioPlano(uid, null, nome, null, null, null, null, null, series));
                faltam.add(new NaoEncontrado(uid, nomeDaSessao, nome, casamento.parecidos(nome).stream()
                        .map(x -> new Candidato(x.getId(), x.getNome())).toList()));
            }
            sessoes.add(new ConteudoTreino.Sessao(UUID.randomUUID(), nomeDaSessao, Dados.inteiroNaFaixa(s, "diaSemana", 1, 7),
                    ConteudoTreino.TREINO, null, null, null, doDia));
        }
        var conteudo = new ConteudoTreino(objetivo, null, sessoes, metodologia.orElse(null));
        return preparar(ctx, in, "TREINO", "Treino novo", conteudo, faltam);
    }

    private JsonNode dieta(JsonNode in, ContextoDoAgente ctx) {
        List<Alimento> biblioteca = alimentos.buscarAtivos("%").stream().filter(ItemDaBiblioteca::serve).toList();
        if (!in.has("refeicoes")) {
            return lista(ctx, biblioteca, Alimento::getGrupo, a -> a.getNome() + " (" + a.getBaseUnidade() + ")");
        }
        exigirUmPlano(ctx);
        String objetivo = obrigatorio(ctx, in, "objetivo", 200);
        var casamento = new CasamentoDeNomes<>(biblioteca, Alimento::getNome);
        List<NaoEncontrado> faltam = new ArrayList<>();
        List<ConteudoDieta.Refeicao> refeicoes = new ArrayList<>();
        for (JsonNode r : itens(in, "refeicoes")) {
            String nomeDaRefeicao = obrigatorio(ctx, r, "nome", 80);
            String horario = Dados.texto(r, "horario");
            if (horario != null && !HORARIO.matcher(horario).matches()) throw new ErroDaFerramenta("O horário é no formato HH:mm.");
            List<ConteudoDieta.Item> itens = new ArrayList<>();
            for (JsonNode i : itens(r, "itens")) {
                BigDecimal quantidade = Dados.decimal(i, "quantidade");
                String unidade = Dados.textoObrigatorio(i, "unidade");
                if (quantidade.signum() <= 0 || quantidade.compareTo(BigDecimal.valueOf(10_000)) > 0 || !UNIDADES.contains(unidade)) {
                    throw new ErroDaFerramenta("Quantidade de 0 a 10000, em g, ml ou un.");
                }
                String pedido = Dados.textoObrigatorio(i, "nome");
                // a lista mostra a unidade entre parênteses: o modelo pode devolvê-la junto
                String semUnidade = pedido.replaceAll("\\s*\\((g|ml|un)\\)$", "");
                Alimento achado = casamento.igual(pedido);
                if (achado == null) achado = casamento.igual(semUnidade);
                UUID uid = UUID.randomUUID();
                if (achado != null) {
                    try {
                        itens.add(ItemDaBiblioteca.alimento(uid, achado, quantidade, unidade));
                    } catch (ErroDaFerramenta semConversao) {
                        throw new ErroDaFerramenta("Use a unidade do cadastro (" + achado.getBaseUnidade() + ") para "
                                + Dados.neutro(achado.getNome()) + ".");
                    }
                    continue;
                }
                String nome = obrigatorio(ctx, i, "nome", ConteudoDieta.NOME_DO_ITEM_MAXIMO);
                itens.add(new ConteudoDieta.Item(uid, null, nome, quantidade, unidade, null, null, null, null, false));
                faltam.add(new NaoEncontrado(uid, nomeDaRefeicao, nome, casamento.parecidos(semUnidade).stream()
                        .map(x -> new Candidato(x.getId(), x.getNome())).toList()));
            }
            refeicoes.add(new ConteudoDieta.Refeicao(UUID.randomUUID(), nomeDaRefeicao, horario, null,
                    List.of(new ConteudoDieta.Opcao(UUID.randomUUID(), "A", itens))));
        }
        var conteudo = new ConteudoDieta(objetivo, null, null, refeicoes, List.of(), null, List.of());
        return preparar(ctx, in, "DIETA", "Dieta nova", conteudo, faltam);
    }

    private JsonNode preparar(ContextoDoAgente ctx, JsonNode in, String tipo, String tituloPadrao, Object conteudo,
                              List<NaoEncontrado> faltam) {
        String titulo = livre(ctx, Dados.textoAte(in, "titulo", 80));
        List<String> porQue = new ArrayList<>();
        for (JsonNode m : in.path("porQue")) {
            String frase = livre(ctx, Dados.textoLongoAte(json.createObjectNode().set("porQue", m), "porQue", 300));
            if (frase != null) porQue.add(frase);
        }
        if (porQue.isEmpty() || porQue.size() > MOTIVOS_MAXIMOS) {
            throw new ErroDaFerramenta("Explique em 'porQue', de 1 a " + MOTIVOS_MAXIMOS + " frases curtas, por que o plano é assim.");
        }
        // o corpo não passa pelo controller: os tetos do conteúdo (@Size) são conferidos aqui
        if (!validador.validate(conteudo).isEmpty()) {
            throw new ErroDaFerramenta("O plano passa dos limites. Nada foi preparado.");
        }
        ctx.montagem(new ContextoDoAgente.Montagem(tipo, ctx.alunoContextoId(), titulo == null ? tituloPadrao : titulo,
                (ObjectNode) json.valueToTree(conteudo), porQue, faltam));
        ObjectNode r = Dados.objeto();
        r.put("preparado", true);
        ArrayNode lista = r.putArray("naoEncontrados");
        faltam.forEach(f -> lista.add(Dados.neutro(f.nome())));
        r.put("observacao", "A prévia do plano inteiro está no cartão. NADA foi gravado: a pessoa confere, escolhe o que não foi "
                + "encontrado e é ela quem aplica, criando um rascunho novo.");
        return r;
    }

    private static void exigirUmPlano(ContextoDoAgente ctx) {
        if (ctx.temPrevia()) throw new ErroDaFerramenta("Preparo um plano por mensagem. Este ficou de fora: peça em outra mensagem.");
    }

    /** Os nomes agrupados, num bloco à parte: a lista inteira não cabe no teto do resultado de uma ferramenta. */
    private <T> JsonNode lista(ContextoDoAgente ctx, List<T> itens, Function<T, String> grupo, Function<T, String> nome) {
        if (itens.isEmpty()) throw new ErroDaFerramenta("A biblioteca não tem itens para montar o plano. Cadastre pela Biblioteca.");
        Map<String, List<String>> porGrupo = new LinkedHashMap<>();
        itens.forEach(i -> {
            String g = grupo.apply(i);
            porGrupo.computeIfAbsent(g == null || g.isBlank() ? "Outros" : g.strip(), k -> new ArrayList<>()).add(nome.apply(i));
        });
        StringBuilder sb = new StringBuilder("Nomes da biblioteca (use exatamente como escritos):\n");
        porGrupo.forEach((g, nomes) -> sb.append(g).append(": ").append(String.join("; ", nomes)).append('\n'));
        String texto = sb.length() <= LISTA_DE_NOMES_MAXIMA ? sb.toString()
                : sb.substring(0, LISTA_DE_NOMES_MAXIMA) + "\n(lista cortada: procure o que faltar pela busca da biblioteca)";
        ctx.enviarTrecho(json.createObjectNode().put("type", "text").put("text", Dados.envelope(texto)));
        return Dados.objeto().put("observacao", "A lista vai a seguir. Monte o plano chamando de novo, uma vez.");
    }

    private static List<JsonNode> itens(JsonNode de, String campo) {
        JsonNode n = de.path(campo);
        if (!n.isArray() || n.isEmpty()) throw new ErroDaFerramenta("Informe a lista '" + campo + "'.");
        return n.valueStream().toList();
    }

    private static String obrigatorio(ContextoDoAgente ctx, JsonNode de, String campo, int maximo) {
        String t = livre(ctx, Dados.textoAte(de, campo, maximo));
        if (t == null) throw new ErroDaFerramenta("Falta o campo '" + campo + "'.");
        return t;
    }

    /** Texto que o modelo escreve no plano: sem contato, documento, endereço, estimativa do corpo nem hormônio. */
    private static String livre(ContextoDoAgente ctx, String t) {
        if (t == null) return null;
        Dados.conferirTextoDoModelo(ctx, t);
        if (LimpezaDaFonte.sobreHormonio(MemoriaDoAgente.normalizar(t))) {
            throw new ErroDaFerramenta("O plano novo não trata de hormônio nem ergogênico. Nada foi preparado.");
        }
        return t;
    }
}
