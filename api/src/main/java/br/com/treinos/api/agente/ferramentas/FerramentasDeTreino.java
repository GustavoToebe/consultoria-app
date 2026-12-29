package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.util.List;
import java.util.UUID;

/**
 * Propostas de alteração no rascunho do treino do aluno da conversa: troca, inclui e remove exercício, ajusta séries e o cabeçalho da
 * sessão. Mexe só no que o pedido manda, por uid, numa cópia em memória ({@link PreviaDoPlano}); nada é gravado aqui.
 */
@Component
class FerramentasDeTreino implements GrupoDeFerramentas {

    private static final int MAXIMO_DE_SERIES_NOVAS = 10;
    // mesmas faixas do decodificador da importação assistida: o esquema do modelo é só sugestão, o servidor confere
    private static final int REPS_MINIMAS = 1;
    private static final int REPS_MAXIMAS = 500;
    private static final int DESCANSO_MAXIMO_SEGUNDOS = 3600;
    private static final int NOME_DA_SESSAO_MAXIMO = 60;
    private static final int OBSERVACAO_DA_SESSAO_MAXIMA = 300;

    private final PreviaDoPlano previas;
    private final ExercicioRepository exercicios;

    FerramentasDeTreino(PreviaDoPlano previas, ExercicioRepository exercicios) {
        this.previas = previas;
        this.exercicios = exercicios;
    }

    private static boolean pode() {
        return AcessoAtual.pode("TREINO_LER") && AcessoAtual.pode("TREINO_ALTERAR") && AcessoAtual.pode("ALUNO_LER");
    }

    private static boolean podeComBiblioteca() {
        return pode() && AcessoAtual.pode("BIBLIOTECA_LER");
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        String base = "\"planoId\":{\"type\":\"string\"}";
        return List.of(
                new FerramentaDoAgente("substituir_exercicio_treino",
                        "Propõe trocar um exercício do rascunho do treino por outro da biblioteca, mantendo as séries e a posição. Cardio só troca por cardio.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"exercicioUid\":{\"type\":\"string\"},"
                                + "\"novoExercicioId\":{\"type\":\"string\",\"description\":\"id da biblioteca\"}},"
                                + "\"required\":[\"planoId\",\"exercicioUid\",\"novoExercicioId\"]}",
                        FerramentasDeTreino::podeComBiblioteca, this::substituir),
                new FerramentaDoAgente("adicionar_exercicio_treino",
                        "Propõe incluir um exercício de força da biblioteca no fim de uma sessão do rascunho, com séries e repetições. "
                                + "Não inclui cardio.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"sessaoUid\":{\"type\":\"string\"},"
                                + "\"exercicioId\":{\"type\":\"string\"},\"series\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},"
                                + "\"repsMin\":{\"type\":\"integer\"},\"repsMax\":{\"type\":\"integer\"}},"
                                + "\"required\":[\"planoId\",\"sessaoUid\",\"exercicioId\",\"series\",\"repsMin\",\"repsMax\"]}",
                        FerramentasDeTreino::podeComBiblioteca, this::adicionar),
                new FerramentaDoAgente("remover_exercicio_treino",
                        "Propõe remover um exercício do rascunho do treino.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"exercicioUid\":{\"type\":\"string\"}},"
                                + "\"required\":[\"planoId\",\"exercicioUid\"]}",
                        FerramentasDeTreino::pode, this::remover),
                new FerramentaDoAgente("ajustar_series_exercicio",
                        "Propõe ajustar as séries de um exercício do rascunho: repetições e descanso de séries existentes (por serieUid), "
                                + "acrescenta séries (copiam a última) ou remove séries. Não mexe em carga nem técnica.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"exercicioUid\":{\"type\":\"string\"},"
                                + "\"ajustes\":{\"type\":\"array\",\"items\":{\"type\":\"object\",\"properties\":{\"serieUid\":{\"type\":\"string\"},"
                                + "\"repsMin\":{\"type\":\"integer\"},\"repsMax\":{\"type\":\"integer\"},\"descansoSegundos\":{\"type\":\"integer\"}},"
                                + "\"required\":[\"serieUid\"]}},\"acrescentarSeries\":{\"type\":\"integer\",\"minimum\":1,\"maximum\":10},"
                                + "\"removerSerieUids\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}},"
                                + "\"required\":[\"planoId\",\"exercicioUid\"]}",
                        FerramentasDeTreino::pode, this::ajustarSeries),
                new FerramentaDoAgente("alterar_cabecalho_sessao",
                        "Propõe mudar o nome ou a observação de uma sessão (dia de treino) do rascunho.",
                        "{\"type\":\"object\",\"properties\":{" + base + ",\"sessaoUid\":{\"type\":\"string\"},"
                                + "\"nome\":{\"type\":\"string\",\"maxLength\":60},\"observacao\":{\"type\":\"string\",\"maxLength\":300}},"
                                + "\"required\":[\"planoId\",\"sessaoUid\"]}",
                        FerramentasDeTreino::pode, this::cabecalho));
    }

    private JsonNode substituir(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("BIBLIOTECA_LER");
        Exercicio novo = daBiblioteca(Dados.uuid(in, "novoExercicioId"));
        String uid = Dados.textoObrigatorio(in, "exercicioUid");
        return previas.treino(ctx, in, raiz -> {
            ObjectNode ex = ArvoreDoPlano.exercicio(raiz, uid).no();
            boolean eraCardio = "CARDIO".equals(ex.path("modalidade").asText(""));
            if (eraCardio != (novo.getModalidade() == Exercicio.Modalidade.CARDIO)) {
                throw new ErroDaFerramenta("Cardio só troca por cardio, e exercício de força por exercício de força.");
            }
            ex.put("exercicioId", novo.getId().toString());
            ex.put("nome", novo.getNome());
            ex.put("modalidade", novo.getModalidade().name());
            ex.put("videoUrl", novo.getVideoUrl());
            ex.putNull("equipamento");
            ex.putArray("alternativas");
            // O perfil de resistência foi escrito para o aparelho do exercício que saiu.
            ex.remove("perfilDeResistencia");
            for (JsonNode s : ex.path("series")) {
                if (s instanceof ObjectNode serie) serie.remove("perfilDeResistencia");
            }
        });
    }

    private JsonNode adicionar(JsonNode in, ContextoDoAgente ctx) {
        AcessoAtual.exigir("BIBLIOTECA_LER");
        Exercicio novo = daBiblioteca(Dados.uuid(in, "exercicioId"));
        if (novo.getModalidade() == Exercicio.Modalidade.CARDIO) {
            throw new ErroDaFerramenta("Exercício de cardio se inclui pelo editor, com o bloco de cardio dele.");
        }
        String sessaoUid = Dados.textoObrigatorio(in, "sessaoUid");
        Integer n = Dados.inteiroNaFaixa(in, "series", 1, MAXIMO_DE_SERIES_NOVAS);
        Integer min = Dados.inteiroNaFaixa(in, "repsMin", REPS_MINIMAS, REPS_MAXIMAS);
        Integer max = Dados.inteiroNaFaixa(in, "repsMax", REPS_MINIMAS, REPS_MAXIMAS);
        if (n == null || min == null || max == null) {
            throw new ErroDaFerramenta("Informe de 1 a " + MAXIMO_DE_SERIES_NOVAS + " séries e as repetições mínima e máxima.");
        }
        if (min > max) throw new ErroDaFerramenta("A repetição mínima não pode ser maior que a máxima.");
        return previas.treino(ctx, in, raiz -> {
                    ObjectNode sessao = ArvoreDoPlano.sessao(raiz, sessaoUid).no();
                    ArrayNode exs = sessao.get("exercicios") instanceof ArrayNode a ? a : sessao.putArray("exercicios");
                    // o tipo da série (da metodologia da consultoria), o descanso e a unidade vêm de um exercício de força que já existe: o
                    // modelo não os inventa. Carga, esforço, técnica e texto são daquele exercício e não são copiados.
                    ObjectNode modelo = exercicioDeReferencia(exs, raiz);
                    JsonNode serieModelo = modelo.path("series").get(modelo.path("series").size() - 1); // a última: depois do aquecimento
                    ObjectNode ex = exs.addObject();
                    ex.put("uid", UUID.randomUUID().toString());
                    ex.put("exercicioId", novo.getId().toString());
                    ex.put("nome", novo.getNome());
                    ex.put("modalidade", novo.getModalidade().name());
                    ex.put("videoUrl", novo.getVideoUrl());
                    if (modelo.hasNonNull("unidade")) ex.set("unidade", modelo.get("unidade"));
                    ArrayNode series = ex.putArray("series");
                    for (int i = 0; i < n; i++) {
                        ObjectNode s = series.addObject().put("uid", UUID.randomUUID().toString());
                        s.set("tipo", serieModelo.get("tipo"));
                        if (serieModelo.hasNonNull("descansoSegundos") && !deAquecimento(raiz, serieModelo)) s.set("descansoSegundos", serieModelo.get("descansoSegundos"));
                        s.put("repsMin", min);
                        s.put("repsMax", max);
                    }
                });
    }

    private JsonNode remover(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "exercicioUid");
        return previas.treino(ctx, in, raiz -> {
            var a = ArvoreDoPlano.exercicio(raiz, uid);
            // tirar um membro deixaria o grupo incompleto e o rascunho sem poder publicar
            if (a.no().hasNonNull("grupoUid")) throw new ErroDaFerramenta("Este exercício faz parte de um grupo: ajuste o grupo no editor.");
            a.lista().remove(a.posicao());
        });
    }

    private JsonNode ajustarSeries(JsonNode in, ContextoDoAgente ctx) {
        String uid = Dados.textoObrigatorio(in, "exercicioUid");
        Integer acrescentar = Dados.inteiroNaFaixa(in, "acrescentarSeries", 1, MAXIMO_DE_SERIES_NOVAS);
        JsonNode brutos = in.path("ajustes");
        if (!brutos.isMissingNode() && !brutos.isNull() && !brutos.isArray()) throw new ErroDaFerramenta("O campo 'ajustes' deve ser uma lista.");
        // valida tudo antes de abrir o rascunho: um número fora da faixa recusa o pedido inteiro
        List<Ajuste> ajustes = new java.util.ArrayList<>();
        for (JsonNode aj : brutos) {
            Integer min = Dados.inteiroNaFaixa(aj, "repsMin", REPS_MINIMAS, REPS_MAXIMAS);
            Integer max = Dados.inteiroNaFaixa(aj, "repsMax", REPS_MINIMAS, REPS_MAXIMAS);
            if (min != null && max != null && min > max) throw new ErroDaFerramenta("A repetição mínima não pode ser maior que a máxima.");
            ajustes.add(new Ajuste(Dados.textoObrigatorio(aj, "serieUid"), min, max,
                    Dados.inteiroNaFaixa(aj, "descansoSegundos", 0, DESCANSO_MAXIMO_SEGUNDOS)));
        }
        return previas.treino(ctx, in, raiz -> {
                    ObjectNode ex = ArvoreDoPlano.exercicio(raiz, uid).no();
                    ArrayNode series = ex.get("series") instanceof ArrayNode a ? a : ex.putArray("series");
                    for (Ajuste aj : ajustes) {
                        ObjectNode s = serie(series, aj.serieUid());
                        if (aj.repsMin() != null) s.put("repsMin", aj.repsMin());
                        if (aj.repsMax() != null) s.put("repsMax", aj.repsMax());
                        if (aj.descanso() != null) {
                            if (aj.descanso() > 0 && deAquecimento(raiz, s)) throw new ErroDaFerramenta("Série de aquecimento não leva descanso.");
                            s.put("descansoSegundos", aj.descanso());
                        }
                        // só um dos dois veio: o par resultante também tem de fazer sentido
                        if (s.path("repsMin").isInt() && s.path("repsMax").isInt() && s.path("repsMin").asInt() > s.path("repsMax").asInt()) {
                            throw new ErroDaFerramenta("A repetição mínima não pode ser maior que a máxima.");
                        }
                    }
                    for (JsonNode u : in.path("removerSerieUids")) {
                        serie(series, u.asText(""));
                        for (int i = 0; i < series.size(); i++) {
                            if (u.asText("").equals(series.get(i).path("uid").asText(""))) {
                                series.remove(i);
                                break;
                            }
                        }
                    }
                    if (acrescentar != null) {
                        if (series.size() == 0) throw new ErroDaFerramenta("O exercício não tem série de referência para copiar.");
                        ObjectNode ultima = (ObjectNode) series.get(series.size() - 1);
                        for (int i = 0; i < acrescentar; i++) series.add(serieNova(ultima));
                    }
                });
    }

    /** A série é de aquecimento pela metodologia do próprio plano (sem metodologia, o papel é desconhecido). */
    private static boolean deAquecimento(ObjectNode raiz, JsonNode serie) {
        String tipo = serie.path("tipo").asText("");
        for (JsonNode t : raiz.path("metodologia").path("configuracao").path("tipos")) {
            if (tipo.equals(t.path("codigo").asText(""))) return "AQUECIMENTO".equals(t.path("papel").asText(""));
        }
        return false;
    }

    private record Ajuste(String serieUid, Integer repsMin, Integer repsMax, Integer descanso) {
    }

    private JsonNode cabecalho(JsonNode in, ContextoDoAgente ctx) {
        String sessaoUid = Dados.textoObrigatorio(in, "sessaoUid");
        String nome = Dados.textoAte(in, "nome", NOME_DA_SESSAO_MAXIMO);
        String obs = Dados.textoLongoAte(in, "observacao", OBSERVACAO_DA_SESSAO_MAXIMA);
        if (nome == null && obs == null) throw new ErroDaFerramenta("Informe o nome ou a observação.");
        Dados.conferirTextoDoModelo(ctx, nome, obs);
        return previas.treino(ctx, in, raiz -> {
            ObjectNode s = ArvoreDoPlano.sessao(raiz, sessaoUid).no();
            if (nome != null) s.put("nome", nome);
            if (obs != null) s.put("observacao", obs);
        });
    }

    private Exercicio daBiblioteca(UUID id) {
        return exercicios.findById(id).filter(Exercicio::isAtivo)
                .orElseThrow(() -> new ErroDaFerramenta("Exercício não encontrado na biblioteca."));
    }

    /** O primeiro exercício de força (da sessão; senão do plano) cuja última série tem tipo. */
    private static ObjectNode exercicioDeReferencia(ArrayNode daSessao, ObjectNode raiz) {
        List<JsonNode> candidatos = new java.util.ArrayList<>();
        daSessao.forEach(candidatos::add);
        for (ArrayNode sessoes : ArvoreDoPlano.listasDeSessoes(raiz)) {
            for (JsonNode s : sessoes) s.path("exercicios").forEach(candidatos::add);
        }
        for (JsonNode e : candidatos) {
            JsonNode series = e.path("series");
            if (e instanceof ObjectNode o && !"CARDIO".equals(e.path("modalidade").asText("")) && series.size() > 0
                    && series.get(series.size() - 1).hasNonNull("tipo")) {
                return o;
            }
        }
        throw new ErroDaFerramenta("Não há uma série de referência neste plano; inclua o exercício pelo editor.");
    }

    private static ObjectNode serie(ArrayNode series, String uid) {
        for (JsonNode s : series) if (s instanceof ObjectNode o && uid.equals(o.path("uid").asText(""))) return o;
        throw new ErroDaFerramenta("Série não encontrada neste exercício.");
    }

    /** Cópia da série de referência com uid novo (tipo e demais campos da metodologia ficam; nada é inventado). */
    private static ObjectNode serieNova(ObjectNode modelo) {
        ObjectNode s = modelo.deepCopy();
        s.put("uid", UUID.randomUUID().toString());
        return s;
    }
}
