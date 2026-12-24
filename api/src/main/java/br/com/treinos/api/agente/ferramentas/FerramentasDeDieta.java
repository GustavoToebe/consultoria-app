package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.RascunhosDoAgente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Equivalente;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Macro;
import br.com.treinos.api.agente.ferramentas.EquivalenciaNutricional.Valores;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.biblioteca.Alimento;
import br.com.treinos.api.biblioteca.AlimentoRepository;
import br.com.treinos.api.dieta.ConteudoDieta.Suplemento;
import br.com.treinos.api.dieta.PlanoDietaService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.planos.dto.PlanoDtos.PlanoResumo;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.UUID;

/**
 * Equivalência entre alimentos, leitura da suplementação cadastrada e propostas de alteração no rascunho da dieta do aluno da
 * conversa (numa cópia em memória, {@link PreviaDoPlano}); nada grava. A conta é do servidor
 * ({@link EquivalenciaNutricional}); o modelo só escolhe os alimentos, da biblioteca da consultoria. A suplementação é o que o
 * treinador escreveu na seção Suplementação da dieta do aluno em foco: sem a lista de medicação e ergogênicos e sem opinião. O
 * texto é livre, então o que o treinador escreveu ali sai como está.
 */
@Component
class FerramentasDeDieta implements GrupoDeFerramentas {

    /** A lista para antes do teto de uma ferramenta e continua em outra chamada. */
    private static final int CARACTERES_DOS_SUPLEMENTOS = 9_000;

    private final AlimentoRepository alimentos;
    private final AlunosDoEscopo escopo;
    private final PlanoDietaService dietas;
    private final RascunhosDoAgente rascunhos;
    private final AlunoRepository cadastro;
    private final PreviaDoPlano previas;

    FerramentasDeDieta(AlimentoRepository alimentos, AlunosDoEscopo escopo, PlanoDietaService dietas, RascunhosDoAgente rascunhos,
                       AlunoRepository cadastro, PreviaDoPlano previas) {
        this.previas = previas;
        this.cadastro = cadastro;
        this.alimentos = alimentos;
        this.escopo = escopo;
        this.dietas = dietas;
        this.rascunhos = rascunhos;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        String base = "\"planoId\":{\"type\":\"string\"}";
        String nutriente = "\"nutriente\":{\"type\":\"string\",\"enum\":[\"kcal\",\"proteina\",\"carboidrato\",\"gordura\"]}";
        return List.of(new FerramentaDoAgente("calcular_equivalencia_alimento",
                "Calcula quanto de um alimento de destino entrega o mesmo nutriente que uma quantidade de um alimento de origem "
                        + "(regra de três feita pelo servidor). Não altera nada.",
                "{\"type\":\"object\",\"properties\":{\"origemAlimentoId\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},"
                        + "\"unidade\":{\"type\":\"string\"},\"destinoAlimentoId\":{\"type\":\"string\"},"
                        + "\"nutriente\":{\"type\":\"string\",\"enum\":[\"kcal\",\"proteina\",\"carboidrato\",\"gordura\"]}},"
                        + "\"required\":[\"origemAlimentoId\",\"quantidade\",\"unidade\",\"destinoAlimentoId\",\"nutriente\"]}",
                () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("BIBLIOTECA_LER"), this::calcular),
                new FerramentaDoAgente("ler_suplementacao",
                        "Suplementação cadastrada na dieta do aluno em foco, como o treinador escreveu (nome, dose, horário, observação "
                                + "e cupom). Só relate o que está escrito, sem opinar. Não altera nada.",
                        "{\"type\":\"object\",\"properties\":{\"aPartirDe\":{\"type\":\"integer\","
                                + "\"description\":\"Continuação: o proximoItem da resposta anterior.\"}}}",
                        () -> AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("ALUNO_LER"), this::lerSuplementacao),
                new FerramentaDoAgente("substituir_item_refeicao",
                        "Propõe trocar um item do rascunho da dieta por outro alimento da biblioteca, com a quantidade que iguala o nutriente "
                                + "escolhido (o servidor calcula). Mantém a posição do item.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"},\"novoAlimentoId\":{\"type\":\"string\"},"
                                + nutriente + "},\"required\":[\"planoId\",\"itemUid\",\"novoAlimentoId\",\"nutriente\"]}",
                        FerramentasDeDieta::pode, this::substituir),
                new FerramentaDoAgente("ajustar_quantidade_item_dieta",
                        "Propõe mudar a quantidade de um item do rascunho da dieta; macros e kcal são recalculados pelo servidor.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},"
                                + "\"unidade\":{\"type\":\"string\"}},\"required\":[\"planoId\",\"itemUid\",\"quantidade\"]}",
                        FerramentasDeDieta::pode, this::ajustarQuantidade),
                new FerramentaDoAgente("adicionar_item_refeicao",
                        "Propõe incluir um alimento da biblioteca numa refeição do rascunho da dieta (na opção indicada ou na primeira).",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"refeicaoUid\":{\"type\":\"string\"},\"opcaoUid\":{\"type\":\"string\"},"
                                + "\"alimentoId\":{\"type\":\"string\"},\"quantidade\":{\"type\":\"number\"},\"unidade\":{\"type\":\"string\"}},"
                                + "\"required\":[\"planoId\",\"refeicaoUid\",\"alimentoId\",\"quantidade\"]}",
                        FerramentasDeDieta::pode, this::adicionar),
                new FerramentaDoAgente("remover_item_refeicao",
                        "Propõe remover um item do rascunho da dieta.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"itemUid\":{\"type\":\"string\"}},"
                                + "\"required\":[\"planoId\",\"itemUid\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::remover),
                new FerramentaDoAgente("definir_agua_dieta",
                        "Propõe no rascunho da dieta a água por dia (em litros) que o treinador pediu. Não sugira nem calcule o valor.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"litros\":{\"type\":\"number\"}},"
                                + "\"required\":[\"planoId\",\"litros\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::agua),
                new FerramentaDoAgente("definir_orientacao_dieta",
                        "Propõe no rascunho da dieta um bloco de orientação (título e texto ditados pelo treinador). Título que já existe "
                                + "tem o texto trocado; título novo vira um bloco novo. Não escreva opinião nem conselho seu.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"titulo\":{\"type\":\"string\",\"maxLength\":80},"
                                + "\"texto\":{\"type\":\"string\",\"maxLength\":2000}},"
                                + "\"required\":[\"planoId\",\"titulo\",\"texto\"]}",
                        FerramentasDeDieta::podeSemBiblioteca, this::orientacao));
    }

    private static boolean pode() {
        return podeSemBiblioteca() && AcessoAtual.pode("BIBLIOTECA_LER");
    }

    private static boolean podeSemBiblioteca() {
        return AcessoAtual.pode("DIETA_LER") && AcessoAtual.pode("DIETA_ALTERAR") && AcessoAtual.pode("ALUNO_LER");
    }

    /** Sem alunoId na entrada: é o aluno da conversa, não o que o modelo escolher. Do plano ativo ou, sem ele, do mais recente. */
    private JsonNode lerSuplementacao(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("DIETA_LER");
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = ctx.alunoContextoId();
        if (alunoId == null) throw new ErroDaFerramenta("Escolha o aluno na conversa para ver a suplementação dele.");
        escopo.exigir(alunoId);
        FerramentasDeConsulta.exigirLiberado(cadastro, alunoId);
        ctx.citar(alunoId);
        List<PlanoResumo> planos = dietas.listar(alunoId);
        ObjectNode r = Dados.objeto();
        if (planos.isEmpty()) return r.put("suplementacao", "o aluno não tem plano de dieta");
        PlanoResumo plano = planos.stream().filter(PlanoResumo::ativo).findFirst().orElse(planos.getFirst());
        List<Suplemento> todos = rascunhos.lerDieta(alunoId, plano.id()).rascunho().suplementacaoOuVazio();
        r.put("plano", Dados.neutro(plano.titulo())).put("ativo", plano.ativo())
                .put("aPublicar", plano.versaoPublicada() == 0 || plano.rascunhoAlteradoDepoisDePublicar()).put("total", todos.size());
        ArrayNode lista = r.putArray("suplementos");
        Integer inicio = Dados.inteiroNaFaixa(in, "aPartirDe", 0, 1_000);
        int caracteres = 0;
        for (int i = inicio == null ? 0 : inicio; i < todos.size(); i++) {
            ObjectNode o = suplemento(todos.get(i));
            caracteres += o.toString().length();
            if (caracteres > CARACTERES_DOS_SUPLEMENTOS) {
                r.put("proximoItem", i);
                break;
            }
            lista.add(o);
        }
        return r;
    }

    /** Cadastro literal; o link fica na tela. */
    private static ObjectNode suplemento(Suplemento s) {
        ObjectNode o = Dados.objeto();
        String[][] campos = {{"nome", s.nome()}, {"dose", s.dose()}, {"horario", s.horario()}, {"observacao", s.observacao()},
                {"cupom", s.cupom()}};
        for (String[] c : campos) {
            if (c[1] != null && !c[1].isBlank()) o.put(c[0], Dados.neutro(c[1]));
        }
        return o;
    }

    private JsonNode agua(JsonNode in, ContextoDoAgente ctx) {
        BigDecimal litros = Dados.decimal(in, "litros");
        // o mesmo teto do conteúdo da dieta (@DecimalMax): aqui o corpo não passa pela validação do controller
        if (litros.signum() <= 0 || litros.compareTo(BigDecimal.valueOf(100)) > 0) {
            throw new ErroDaFerramenta("Informe a água por dia em litros.");
        }
        return previas.dieta(ctx, in, raiz -> raiz.put("aguaLitros", litros));
    }

    private JsonNode orientacao(JsonNode in, ContextoDoAgente ctx) {
        String titulo = Dados.textoAte(in, "titulo", 80);
        String texto = Dados.textoLongoAte(in, "texto", 2000);
        if (titulo == null || texto == null) throw new ErroDaFerramenta("Informe o título e o texto da orientação.");
        Dados.conferirTextoDoModelo(ctx, titulo, texto);
        String chave = Buscas.semAcento(titulo);
        return previas.dieta(ctx, in, raiz -> {
                    ArrayNode lista = raiz.get("orientacoes") instanceof ArrayNode a ? a : raiz.putArray("orientacoes");
                    for (JsonNode o : lista) {
                        if (o instanceof ObjectNode bloco && Buscas.semAcento(bloco.path("titulo").asText("")).equals(chave)) {
                            bloco.put("texto", texto);
                            return;
                        }
                    }
                    if (lista.size() >= 30) throw new ErroDaFerramenta("A dieta já tem o máximo de orientações.");
                    lista.addObject().put("titulo", titulo).put("texto", texto);
        });
    }

    private JsonNode substituir(JsonNode in, ContextoDoAgente ctx) {
        Alimento novo = alimento(Dados.uuid(in, "novoAlimentoId"));
        Macro m = EquivalenciaNutricional.macro(Dados.texto(in, "nutriente"));
        String uid = Dados.textoObrigatorio(in, "itemUid");
        return previas.dieta(ctx, in, raiz -> {
            ObjectNode item = ArvoreDoPlano.item(raiz, uid).no();
            BigDecimal alvo = item.hasNonNull(m.name().toLowerCase(java.util.Locale.ROOT))
                    ? item.get(m.name().toLowerCase(java.util.Locale.ROOT)).decimalValue() : null;
            Equivalente feito = EquivalenciaNutricional.equivalente(alvo, m, novo);
            preencher(item, novo, feito.quantidade(), feito.unidade(), feito.valores());
        });
    }

    private JsonNode ajustarQuantidade(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "itemUid");
        BigDecimal qtd = Dados.decimal(in, "quantidade");
        String unidade = Dados.texto(in, "unidade");
        return previas.dieta(ctx, in, raiz -> {
                    ObjectNode item = ArvoreDoPlano.item(raiz, uid).no();
                    if (item.path("manual").asBoolean(false) || !item.hasNonNull("alimentoId")) {
                        throw new ErroDaFerramenta("Este item é manual ou não é da biblioteca; ajuste a quantidade no editor.");
                    }
                    Alimento a = alimento(Dados.uuid(item, "alimentoId"));
                    String un = unidade != null ? unidade : item.path("unidade").asText(a.getBaseUnidade());
                    Valores v = EquivalenciaNutricional.valores(a, qtd, un);
                    // outra unidade não é proporção: os substitutos ficam (como no editor, escalarNaEdicao)
                    if (un.equals(item.path("unidade").asText(""))) escalarSubstitutos(item, qtd);
                    preencher(item, null, qtd, un, v);
                });
    }

    private JsonNode adicionar(JsonNode in, ContextoDoAgente ctx) {
        Alimento a = alimento(Dados.uuid(in, "alimentoId"));
        BigDecimal qtd = Dados.decimal(in, "quantidade");
        String un = Dados.texto(in, "unidade") != null ? Dados.texto(in, "unidade") : a.getBaseUnidade();
        Valores v = EquivalenciaNutricional.valores(a, qtd, un);
        String refeicaoUid = Dados.textoObrigatorio(in, "refeicaoUid");
        String opcaoUid = Dados.texto(in, "opcaoUid");
        return previas.dieta(ctx, in, raiz -> {
            ObjectNode refeicao = ArvoreDoPlano.refeicao(raiz, refeicaoUid).no();
            ObjectNode item = ArvoreDoPlano.itensDaOpcao(refeicao, opcaoUid).addObject();
            item.put("uid", UUID.randomUUID().toString());
            preencher(item, a, qtd, un, v);
        });
    }

    private JsonNode remover(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "itemUid");
        return previas.dieta(ctx, in, raiz -> {
            var achado = ArvoreDoPlano.item(raiz, uid);
            achado.lista().remove(achado.posicao());
        });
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
        Valores v = e.valores();
        r.putObject("valores").put("kcal", v.kcal()).put("proteina", v.proteina()).put("carboidrato", v.carboidrato())
                .put("gordura", v.gordura());
        return r;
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

    /** Só alimento da biblioteca da consultoria (o {@code @TenantId} esconde o das outras); o do catálogo TACO não está aqui. */
    private Alimento alimento(UUID id) {
        return alimentos.findById(id).filter(a -> a.isAtivo() && a.getTipo() == Alimento.Tipo.ALIMENTO)
                .orElseThrow(() -> new ErroDaFerramenta("Alimento não encontrado na biblioteca da consultoria."));
    }
}
