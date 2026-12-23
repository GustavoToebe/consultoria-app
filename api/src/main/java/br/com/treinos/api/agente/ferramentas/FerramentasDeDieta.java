package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Equivalente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Macro;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Valores;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.web.Buscas;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

/**
 * Edição cirúrgica do RASCUNHO da dieta e a conta de equivalência. A conta é do servidor ({@link EquivalenciaNutricional}); o
 * modelo só escolhe os alimentos. Só alimentos da biblioteca da consultoria (item do catálogo TACO ou manual: ajuste no editor).
 */
@Component
class FerramentasDeDieta implements GrupoDeFerramentas {

    private final RascunhosDoAgente rascunhos;
    private final AlimentoRepository alimentos;

    FerramentasDeDieta(RascunhosDoAgente rascunhos, AlimentoRepository alimentos) {
        this.rascunhos = rascunhos;
        this.alimentos = alimentos;
    }

    private static boolean pode() {
        return AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("DIETA_ALTERAR") && AcessoAtual.pode("ALUNO_LER")
                && AcessoAtual.pode("BIBLIOTECA_LER");
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        String base = "\"alunoId\":{\"type\":\"string\"},\"planoId\":{\"type\":\"string\"}";
        String nutriente = "\"nutriente\":{\"type\":\"string\",\"enum\":[\"kcal\",\"proteina\",\"carboidrato\",\"gordura\"]}";
        return List.of(
                new FerramentaDoAgente("calcular_equivalencia_alimento",
                        "Calcula quanto de um alimento de destino entrega o mesmo nutriente que uma quantidade de um alimento de origem "
                                + "(regra de três feita pelo servidor). Não altera nada.",
                        "{\"type\":\"object\",\"properties\":{\"origemAlimentoId\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},"
                                + "\"unidade\":{\"type\":\"string\"},\"destinoAlimentoId\":{\"type\":\"string\"}," + nutriente + "},"
                                + "\"required\":[\"origemAlimentoId\",\"quantidade\",\"unidade\",\"destinoAlimentoId\",\"nutriente\"]}",
                        () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("BIBLIOTECA_LER"), this::calcular),
                new FerramentaDoAgente("substituir_item_refeicao",
                        "Troca um item do rascunho da dieta por outro alimento da biblioteca, com a quantidade que iguala o nutriente "
                                + "escolhido (o servidor calcula). Mantém a posição do item.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"},\"novoAlimentoId\":{\"type\":\"string\"},"
                                + nutriente + "},\"required\":[\"alunoId\",\"planoId\",\"itemUid\",\"novoAlimentoId\",\"nutriente\"]}",
                        FerramentasDeDieta::pode, this::substituir),
                new FerramentaDoAgente("ajustar_quantidade_item_dieta",
                        "Muda a quantidade de um item do rascunho da dieta; macros e kcal são recalculados pelo servidor.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},"
                                + "\"unidade\":{\"type\":\"string\"}},\"required\":[\"alunoId\",\"planoId\",\"itemUid\",\"quantidade\"]}",
                        FerramentasDeDieta::pode, this::ajustarQuantidade),
                new FerramentaDoAgente("adicionar_item_refeicao",
                        "Inclui um alimento da biblioteca numa refeição do rascunho da dieta (na opção indicada ou na primeira).",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"refeicaoUid\":{\"type\":\"string\"},\"opcaoUid\":{\"type\":\"string\"},"
                                + "\"alimentoId\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},\"unidade\":{\"type\":\"string\"}},"
                                + "\"required\":[\"alunoId\",\"planoId\",\"refeicaoUid\",\"alimentoId\",\"quantidade\"]}",
                        FerramentasDeDieta::pode, this::adicionar),
                new FerramentaDoAgente("remover_item_refeicao",
                        "Remove um item do rascunho da dieta.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"}},"
                                + "\"required\":[\"alunoId\",\"planoId\",\"itemUid\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::remover),
                new FerramentaDoAgente("definir_agua_dieta",
                        "Grava no rascunho da dieta a água por dia (em litros) que o treinador pediu. Não sugira nem calcule o valor.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"litros\":{\"type\":\"number\"}},"
                                + "\"required\":[\"alunoId\",\"planoId\",\"litros\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::agua),
                new FerramentaDoAgente("definir_orientacao_dieta",
                        "Grava no rascunho da dieta um bloco de orientação (título e texto ditados pelo treinador). Título que já existe "
                                + "tem o texto trocado; título novo vira um bloco novo. Não escreva opinião nem conselho seu.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"titulo\":{\"type\":\"string\",\"maxLength\":80},"
                                + "\"texto\":{\"type\":\"string\",\"maxLength\":2000}},"
                                + "\"required\":[\"alunoId\",\"planoId\",\"titulo\",\"texto\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::orientacao));
    }

    private static boolean podeSemBiblioteca() {
        return AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("DIETA_ALTERAR") && AcessoAtual.pode("ALUNO_LER");
    }

    private JsonNode agua(JsonNode in, ContextoDoAgente ctx) {
        BigDecimal litros = Dados.decimal(in, "litros");
        // o mesmo teto do conteúdo da dieta (@DecimalMax): aqui o corpo não passa pela validação do controller
        if (litros.signum() <= 0 || litros.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new ErroDaFerramenta("Informe a água por dia em litros.");
        }
        var r = rascunhos.alterarDieta(ctx, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), "Definiu a água por dia", List.of("agua"),
                raiz -> raiz.put("aguaLitros", litros));
        ctx.etapas().add("Definiu a água por dia: " + litros.stripTrailingZeros().toPlainString() + " L");
        return resposta(r, null);
    }

    private JsonNode orientacao(JsonNode in, ContextoDoAgente ctx) {
        String titulo = Dados.textoAte(in, "titulo", 80);
        String texto = Dados.textoAte(in, "texto", 2000);
        if (titulo == null || texto == null) throw new ErroDaFerramenta("Informe o título e o texto da orientação.");
        UUID alunoId = Dados.uuid(in, "alunoId");
        UUID planoId = Dados.uuid(in, "planoId");
        String chave = Buscas.semAcento(titulo);
        var atuais = rascunhos.lerDieta(alunoId, planoId).rascunho().orientacoes();
        boolean troca = atuais != null && atuais.stream()
                .anyMatch(o -> o.titulo() != null && Buscas.semAcento(o.titulo()).equals(chave));
        String descricao = (troca ? "Trocou o texto da orientação " : "Escreveu a orientação ") + titulo;
        var r = rascunhos.alterarDieta(ctx, alunoId, planoId, descricao, List.of("orientacoes"), raiz -> {
                    ArrayNode lista = raiz.get("orientacoes") instanceof ArrayNode a ? a : raiz.putArray("orientacoes");
                    for (JsonNode o : lista) {
                        if (o instanceof ObjectNode bloco && Buscas.semAcento(bloco.path("titulo").asText("")).equals(chave)) {
                            bloco.put("texto", texto);
                            return raiz;
                        }
                    }
                    if (lista.size() >= 30) throw new ErroDaFerramenta("A dieta já tem o máximo de orientações.");
                    lista.addObject().put("titulo", titulo).put("texto", texto);
                    return raiz;
                });
        ctx.etapas().add(descricao);
        return resposta(r, null);
    }

    private JsonNode calcular(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("DIETA_LER");
        AcessoAtual.exigir("BIBLIOTECA_LER");
        Alimento origem = alimento(Dados.uuid(in, "origemAlimentoId"));
        Alimento destino = alimento(Dados.uuid(in, "destinoAlimentoId"));
        Macro m = EquivalenciaNutricional.macro(Dados.texto(in, "nutriente"));
        Valores deOrigem = EquivalenciaNutricional.valores(origem, Dados.decimal(in, "quantidade"), Dados.textoObrigatorio(in, "unidade"));
        Equivalente e = EquivalenciaNutricional.equivalente(deOrigem.de(m), m, destino);
        ObjectNode r = Dados.objeto();
        r.put("alimento", Dados.neutro(destino.getNome())).put("quantidade", e.quantidade()).put("unidade", e.unidade());
        valoresEm(r.putObject("valores"), e.valores());
        return r;
    }

    private JsonNode substituir(JsonNode in, ContextoDoAgente ctx) {
        Alimento novo = alimento(Dados.uuid(in, "novoAlimentoId"));
        Macro m = EquivalenciaNutricional.macro(Dados.texto(in, "nutriente"));
        String uid = Dados.textoObrigatorio(in, "itemUid");
        Equivalente[] feito = new Equivalente[1];
        String[] antigo = new String[1];
        var r = rascunhos.alterarDieta(ctx, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), "Trocou um alimento", List.of("item"), raiz -> {
            ObjectNode item = ArvoreDoPlano.item(raiz, uid).no();
            BigDecimal alvo = item.hasNonNull(m.name().toLowerCase(java.util.Locale.ROOT))
                    ? item.get(m.name().toLowerCase(java.util.Locale.ROOT)).decimalValue() : null;
            feito[0] = EquivalenciaNutricional.equivalente(alvo, m, novo);
            antigo[0] = item.path("nome").asText("");
            preencher(item, novo, feito[0].quantidade(), feito[0].unidade(), feito[0].valores());
            return raiz;
        });
        ctx.etapas().add("Trocou " + antigo[0] + " por " + novo.getNome() + " (" + feito[0].quantidade() + " " + feito[0].unidade() + ")");
        return resposta(r, feito[0]);
    }

    private JsonNode ajustarQuantidade(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "itemUid");
        BigDecimal qtd = Dados.decimal(in, "quantidade");
        String unidade = Dados.texto(in, "unidade");
        String[] nome = new String[1];
        var r = rascunhos.alterarDieta(ctx, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), "Ajustou a quantidade de um item",
                List.of("quantidade"), raiz -> {
                    ObjectNode item = ArvoreDoPlano.item(raiz, uid).no();
                    if (item.path("manual").asBoolean(false) || !item.hasNonNull("alimentoId")) {
                        throw new ErroDaFerramenta("Este item é manual ou não é da biblioteca; ajuste a quantidade no editor.");
                    }
                    Alimento a = alimento(Dados.uuid(item, "alimentoId"));
                    String un = unidade != null ? unidade : item.path("unidade").asText(a.getBaseUnidade());
                    nome[0] = item.path("nome").asText("");
                    Valores v = EquivalenciaNutricional.valores(a, qtd, un);
                    // outra unidade não é proporção: os substitutos ficam (como no editor, escalarNaEdicao)
                    if (un.equals(item.path("unidade").asText(""))) escalarSubstitutos(item, qtd);
                    preencher(item, null, qtd, un, v);
                    return raiz;
                });
        ctx.etapas().add("Ajustou a quantidade de " + nome[0]);
        return resposta(r, null);
    }

    private JsonNode adicionar(JsonNode in, ContextoDoAgente ctx) {
        Alimento a = alimento(Dados.uuid(in, "alimentoId"));
        BigDecimal qtd = Dados.decimal(in, "quantidade");
        String un = Dados.texto(in, "unidade") != null ? Dados.texto(in, "unidade") : a.getBaseUnidade();
        Valores v = EquivalenciaNutricional.valores(a, qtd, un);
        String refeicaoUid = Dados.textoObrigatorio(in, "refeicaoUid");
        String opcaoUid = Dados.texto(in, "opcaoUid");
        var r = rascunhos.alterarDieta(ctx, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), "Incluiu " + a.getNome(), List.of("item"), raiz -> {
            ObjectNode refeicao = ArvoreDoPlano.refeicao(raiz, refeicaoUid).no();
            ObjectNode item = ArvoreDoPlano.itensDaOpcao(refeicao, opcaoUid).addObject();
            item.put("uid", UUID.randomUUID().toString());
            preencher(item, a, qtd, un, v);
            return raiz;
        });
        ctx.etapas().add("Incluiu " + a.getNome());
        return resposta(r, null);
    }

    private JsonNode remover(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "itemUid");
        String[] nome = new String[1];
        var r = rascunhos.alterarDieta(ctx, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), "Removeu um item", List.of("item"), raiz -> {
            var achado = ArvoreDoPlano.item(raiz, uid);
            nome[0] = achado.no().path("nome").asText("");
            achado.lista().remove(achado.posicao());
            return raiz;
        });
        ctx.etapas().add("Removeu " + nome[0]);
        return resposta(r, null);
    }

    /** Só alimento da biblioteca da consultoria (o {@code @TenantId} esconde o das outras); o do catálogo TACO não está aqui. */
    private Alimento alimento(UUID id) {
        return alimentos.findById(id).filter(Alimento::isAtivo)
                .orElseThrow(() -> new ErroDaFerramenta("Alimento não encontrado na biblioteca da consultoria (o do catálogo TACO se ajusta no editor)."));
    }

    /**
     * Cada substituto acompanha a quantidade do item na mesma proporção, arredondado ao passo (5 g/ml, meia unidade em "un"), com a
     * kcal e os macros junto. Espelha {@code escalarSubstitutos} e {@code comQuantidadeDoSubstituto} de {@code dominio/substitutos.ts}.
     */
    private static void escalarSubstitutos(ObjectNode item, BigDecimal depois) {
        BigDecimal antes = item.path("quantidade").decimalValue(BigDecimal.ZERO);
        if (antes.signum() <= 0 || depois.signum() <= 0 || antes.compareTo(depois) == 0) return;
        for (JsonNode no : item.path("substitutos")) {
            BigDecimal q = no.path("quantidade").decimalValue(BigDecimal.ZERO);
            if (!(no instanceof ObjectNode s) || q.signum() == 0) continue;
            BigDecimal passo = new BigDecimal("un".equals(s.path("unidade").asText("")) ? "0.5" : "5");
            BigDecimal nova = q.multiply(depois).divide(antes.multiply(passo), 0, RoundingMode.HALF_UP).multiply(passo).max(passo);
            s.put("quantidade", nova);
            if (!s.hasNonNull("kcal")) continue;
            for (String m : List.of("kcal", "proteina", "carboidrato", "gordura")) {
                if (s.hasNonNull(m)) s.put(m, s.get(m).decimalValue().multiply(nova).divide(q, 2, RoundingMode.HALF_UP));
            }
        }
    }

    /** Grava no item o alimento (se vier), a quantidade e os valores recalculados; limpa o que era do alimento antigo. */
    private static void preencher(ObjectNode item, Alimento a, BigDecimal quantidade, String unidade, Valores v) {
        if (a != null) {
            item.put("alimentoId", a.getId().toString());
            item.put("nome", a.getNome());
            item.put("manual", false);
            item.putNull("substitutos");
            item.putNull("nomeBiblioteca");
            item.putNull("fatorCorrecao");
            item.putNull("fatorCoccao");
            item.putNull("grupo");
        }
        item.putNull("medidaCaseira"); // a quantidade em g/ml passa a valer: o número já não é "N medidas"
        item.putNull("medidaCaseiraQtd");
        item.put("quantidade", quantidade);
        item.put("unidade", unidade);
        item.put("kcal", v.kcal());
        item.put("proteina", v.proteina());
        item.put("carboidrato", v.carboidrato());
        item.put("gordura", v.gordura());
        item.put("fibra", v.fibra());
    }

    private static void valoresEm(ObjectNode o, Valores v) {
        o.put("kcal", v.kcal()).put("proteina", v.proteina()).put("carboidrato", v.carboidrato()).put("gordura", v.gordura());
    }

    private static JsonNode resposta(RascunhosDoAgente.Resultado r, Equivalente e) {
        ObjectNode o = Dados.objeto();
        o.put("ok", true).put("observacao", "Alterado só no rascunho; o treinador publica.");
        if (e != null) {
            o.put("quantidade", e.quantidade()).put("unidade", e.unidade());
            valoresEm(o.putObject("valores"), e.valores());
        }
        ArrayNode erros = o.putArray("errosDeValidacao");
        r.erros().forEach(x -> erros.add(Dados.neutro(x)));
        ArrayNode avisos = o.putArray("avisosDeValidacao");
        r.avisos().forEach(x -> avisos.add(Dados.neutro(x)));
        return o;
    }
}
