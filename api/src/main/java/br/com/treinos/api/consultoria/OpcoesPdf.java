package br.com.treinos.api.consultoria;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.web.ValidacaoException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;
import java.util.regex.Pattern;

/**
 * Opções de personalização dos PDFs (V107): só as sobrescritas do modelo escolhido (chave ausente = valor do modelo), em JSON
 * com chaves conhecidas e valores de lista fechada, nunca HTML nem CSS. Chave ou valor desconhecido é recusado com 422 no
 * campo e mensagem fixa, sem repetir o que veio (nem a chave, que pode ser texto livre: o campo aponta a seção).
 * Além do estilo, o rodapé e as seções de cada documento (22/12): ordem e seções escondidas são listas sem repetição do que o
 * documento tem, e o texto livre é dado, com limite e sem caractere que o jsonb não guarda; quem escapa é o gerador do PDF.
 * Opção nova entra só em {@link #ESQUEMA} e no espelho do app ({@code dominio/configuracaoPdf.ts}); os dois são conferidos pelos
 * mesmos casos ({@code paridade-opcoes-pdf/casos.json}).
 */
public final class OpcoesPdf {

    public static final String CODIGO_INVALIDO = "DOCUMENTOS_PDF_INVALIDOS";
    static final String MENSAGEM_VALOR = "Escolha uma das opções da lista.";
    static final String MENSAGEM_CHAVE = "Opção não reconhecida.";
    static final String MENSAGEM_TEXTO = "Use até %d caracteres, só texto.";

    private static final JsonMapper JSON = JsonMapper.builder().build();

    /** Controle (menos quebra de linha e tab) e metade de par substituto: o jsonb recusaria com erro 500. */
    private static final Pattern PROIBIDO_NO_TEXTO = Pattern.compile("[\\p{Cc}&&[^\\n\\r\\t]]|\\p{Cs}");

    /** O que uma opção aceita, a mensagem de quando não aceita e a forma escrita da regra (a do app, conferida no teste de paridade). */
    record Regra(Object forma, String mensagem, Predicate<JsonNode> aceita) {
    }

    private static final Regra BOOLEANO = new Regra("booleano", MENSAGEM_VALOR, JsonNode::isBoolean);

    static final Map<String, Map<String, Regra>> ESQUEMA = esquema();

    private OpcoesPdf() {
    }

    private static Map<String, Map<String, Regra>> esquema() {
        var e = new LinkedHashMap<String, Map<String, Regra>>();
        e.put("cores", Map.of("destaque", lista("MARCA", "GRAFITE", "AZUL", "INDIGO", "VERDE", "TURQUESA", "MAGENTA", "BRONZE")));
        e.put("texto", Map.of("fonte", lista("SEM_SERIFA", "SERIFADA", "CONDENSADA"), "tamanho", lista("P", "M", "G")));
        e.put("cabecalho", Map.of("estilo", lista("FAIXA", "LINHA", "CARTAO"), "logo", lista("ESQUERDA", "CENTRO"),
                "tamanhoLogo", lista("P", "M", "G"), "mostrarNome", BOOLEANO));
        e.put("tabelas", Map.of("estilo", lista("LINHAS", "LISTRADA", "CARTOES"),
                "densidade", lista("COMPACTA", "NORMAL", "ESPACOSA")));
        e.put("rodape", Map.of("texto", texto(300), "emissao", BOOLEANO, "whatsapp", BOOLEANO, "redes", BOOLEANO));
        e.put("treino", secoes(List.of("APRESENTACAO", "SESSOES", "GLOSSARIO", "INSTRUCOES", "TEXTO"),
                List.of("APRESENTACAO", "GLOSSARIO", "INSTRUCOES"), Map.of("tabelaDaSemana", BOOLEANO, "paginaPorSessao", BOOLEANO)));
        e.put("dieta", secoes(List.of("IDENTIFICACAO", "REFEICOES", "ORIENTACOES", "SUPLEMENTOS", "ERGOGENICOS", "PESO", "LISTA", "TEXTO"),
                List.of("IDENTIFICACAO", "ORIENTACOES", "SUPLEMENTOS", "ERGOGENICOS", "PESO"),
                Map.of("formaPadrao", lista("SIMPLES", "DETALHADO"))));
        e.put("mobilidade", secoes(List.of("ORIENTACOES", "SECOES", "TEXTO"), List.of("ORIENTACOES"), Map.of()));
        e.put("listaDeCompras", secoes(List.of("LISTA", "TEXTO"), List.of(), Map.of()));
        e.put("cargas", secoes(List.of("RESUMO", "CARGAS", "TEXTO"), List.of("RESUMO"), Map.of()));
        e.put("avaliacaoFisica", secoes(List.of("MEDIDAS", "PESO", "GRAFICO", "OBSERVACOES", "TEXTO"),
                List.of("PESO", "GRAFICO", "OBSERVACOES"), Map.of()));
        return e;
    }

    /** As opções de um documento: a ordem de todas as seções, as que se escondem, o texto livre e o que só ele tem. */
    private static Map<String, Regra> secoes(List<String> todas, List<String> escondiveis, Map<String, Regra> proprias) {
        var regras = new LinkedHashMap<>(proprias);
        regras.put("ordem", varias(todas));
        regras.put("ocultas", varias(escondiveis));
        regras.put("textoLivre", texto(1000));
        return regras;
    }

    private static Regra lista(String... valores) {
        List<String> aceitos = List.of(valores);
        return new Regra(aceitos, MENSAGEM_VALOR, v -> v.isString() && aceitos.contains(v.asString()));
    }

    private static Regra varias(List<String> aceitos) {
        return new Regra(Map.of("varias", aceitos), MENSAGEM_VALOR, v -> {
            if (!v.isArray()) {
                return false;
            }
            var vistos = new HashSet<String>();
            for (JsonNode item : v) {
                if (!item.isString() || !aceitos.contains(item.asString()) || !vistos.add(item.asString())) {
                    return false;
                }
            }
            return true;
        });
    }

    private static Regra texto(int maximo) {
        return new Regra(Map.of("texto", maximo), MENSAGEM_TEXTO.formatted(maximo),
                v -> v.isString() && v.asString().length() <= maximo && !PROIBIDO_NO_TEXTO.matcher(v.asString()).find());
    }

    /**
     * Confere o objeto recebido (nulo ou ausente = sem sobrescritas) e devolve o JSON canônico para gravar: só as chaves
     * conhecidas e válidas, sem seção vazia. Qualquer problema vira 422 {@link #CODIGO_INVALIDO} com todos os campos.
     */
    public static String validarParaGravar(JsonNode bruto) {
        var erros = new ArrayList<ApiError.FieldError>();
        ObjectNode limpo = JSON.createObjectNode();
        if (bruto != null && !bruto.isNull() && !bruto.isMissingNode()) {
            if (!bruto.isObject()) {
                erros.add(new ApiError.FieldError("opcoes", MENSAGEM_VALOR));
            } else {
                for (var secao : bruto.properties()) {
                    var campos = ESQUEMA.get(secao.getKey());
                    if (campos == null) {
                        adicionar(erros, "opcoes", MENSAGEM_CHAVE);
                    } else {
                        ObjectNode secaoLimpa = JSON.createObjectNode();
                        conferirSecao("opcoes." + secao.getKey(), secao.getValue(), campos, secaoLimpa, erros);
                        if (!secaoLimpa.isEmpty()) {
                            limpo.set(secao.getKey(), secaoLimpa);
                        }
                    }
                }
            }
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira as opções dos documentos.", CODIGO_INVALIDO, erros);
        }
        return JSON.writeValueAsString(limpo);
    }

    private static void conferirSecao(String caminho, JsonNode secao, Map<String, Regra> campos, ObjectNode saida,
                                      List<ApiError.FieldError> erros) {
        if (!secao.isObject()) {
            adicionar(erros, caminho, MENSAGEM_VALOR);
            return;
        }
        for (var campo : secao.properties()) {
            var regra = campos.get(campo.getKey());
            if (regra == null) {
                adicionar(erros, caminho, MENSAGEM_CHAVE);
            } else if (!regra.aceita().test(campo.getValue())) {
                adicionar(erros, caminho + "." + campo.getKey(), regra.mensagem());
            } else {
                saida.set(campo.getKey(), campo.getValue());
            }
        }
    }

    private static void adicionar(List<ApiError.FieldError> erros, String campo, String mensagem) {
        if (erros.stream().noneMatch(e -> e.field().equals(campo))) {
            erros.add(new ApiError.FieldError(campo, mensagem));
        }
    }

    /**
     * As opções que uma página pública pode levar: só o estilo. O rodapé e o texto livre são da consultoria para os alunos dela, e
     * quem abre um convite ou a inscrição não gera PDF.
     */
    static JsonNode publicas(JsonNode opcoes) {
        ObjectNode estilo = JSON.createObjectNode();
        for (String grupo : List.of("cores", "texto", "cabecalho", "tabelas")) {
            if (opcoes.has(grupo)) {
                estilo.set(grupo, opcoes.get(grupo));
            }
        }
        return estilo;
    }

    /** O JSON gravado como objeto, para a resposta (a coluna é {@code not null} com CHECK de objeto). */
    public static JsonNode ler(String gravado) {
        return JSON.readTree(gravado);
    }
}
