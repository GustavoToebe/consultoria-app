package br.com.treinos.api.contratos;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Os campos que um modelo de contrato pode usar (lista fechada), na sintaxe oficial {@code #CONTEXTO.CAMPO#} (e reconhecendo os
 * 12 aliases antigos {@code {aluno_nome}}..{@code {data}} para compatibilidade de testes e modelos legados). Regra pura, sem banco:
 * o serviço do modelo recusa qualquer tag fora do catálogo ao salvar e o de preenchimento troca cada campo pelo valor do aluno.
 * Quando o modelo contém HTML, os valores substituídos são escapados para evitar injeção de HTML.
 */
public final class CamposDoContrato {

    private CamposDoContrato() { }

    public enum Campo {
        ALUNO_NOME("#ALUNO.NOME#", "aluno_nome"),
        ALUNO_CPF("#ALUNO.CPF#", "aluno_cpf"),
        ALUNO_ENDERECO("#ALUNO.ENDERECO#", "aluno_endereco"),
        ALUNO_EMAIL("#ALUNO.EMAIL#", null),
        ALUNO_TELEFONE("#ALUNO.TELEFONE#", null),
        RESPONSAVEL_NOME("#RESPONSAVEL.NOME#", "responsavel_nome"),
        RESPONSAVEL_CPF("#RESPONSAVEL.CPF#", "responsavel_cpf"),
        CONSULTORIA("#CONSULTORIA.NOME#", "consultoria"),
        DATA("#DATA.GERACAO#", "data"),
        PLANO("#CONTRATACAO.PLANO#", "plano"),
        MODALIDADE("#CONTRATACAO.MODALIDADE#", null),
        VALOR_TOTAL("#CONTRATACAO.VALOR_TOTAL#", "valor_total"),
        ENTRADA_VALOR("#CONTRATACAO.ENTRADA_VALOR#", null),
        ENTRADA_DATA("#CONTRATACAO.ENTRADA_DATA#", null),
        PARCELAS("#CONTRATACAO.PARCELAS#", "parcelas"),
        PARCELA_VALOR("#CONTRATACAO.PARCELA_VALOR#", null),
        DIA_VENCIMENTO("#CONTRATACAO.DIA_VENCIMENTO#", null),
        VIGENCIA_INICIO("#CONTRATACAO.VIGENCIA_INICIO#", "vigencia_inicio"),
        VIGENCIA_FIM("#CONTRATACAO.VIGENCIA_FIM#", "vigencia_fim");

        private final String codigo;
        private final String aliasAntigo;

        Campo(String codigo, String aliasAntigo) {
            this.codigo = codigo;
            this.aliasAntigo = aliasAntigo;
        }

        public String codigo() {
            return codigo;
        }

        public String aliasAntigo() {
            return aliasAntigo;
        }

        static Optional<Campo> deTag(String tagCompleta) {
            for (Campo c : values()) {
                if (c.codigo.equals(tagCompleta)) {
                    return Optional.of(c);
                }
            }
            return Optional.empty();
        }

        static Optional<Campo> deAlias(String alias) {
            for (Campo c : values()) {
                if (c.aliasAntigo != null && c.aliasAntigo.equals(alias)) {
                    return Optional.of(c);
                }
            }
            return Optional.empty();
        }
    }

    private static final Pattern TOKEN = Pattern.compile("#([A-Z_]+\\.[A-Z_]+)#|\\{([A-Za-z0-9_]+)\\}");

    private static Optional<Campo> resolver(Matcher m) {
        if (m.group(1) != null) {
            return Campo.deTag("#" + m.group(1) + "#");
        }
        return Campo.deAlias(m.group(2));
    }

    /** Os campos conhecidos que o texto usa. */
    public static Set<Campo> usados(String texto) {
        Set<Campo> usados = EnumSet.noneOf(Campo.class);
        Matcher m = TOKEN.matcher(texto);
        while (m.find()) {
            resolver(m).ifPresent(usados::add);
        }
        return usados;
    }

    /** Quantos campos desconhecidos o texto tem (o texto e os nomes nunca vão à mensagem de erro). */
    public static int desconhecidos(String texto) {
        int total = 0;
        Matcher m = TOKEN.matcher(texto);
        while (m.find()) {
            if (resolver(m).isEmpty()) {
                total++;
            }
        }
        return total;
    }

    /** Teto da lista de tags desconhecidas devolvida (na resposta do modelo e no 422 do gerar). */
    static final int TAGS_DESCONHECIDAS_MAXIMO = 20;

    /**
     * As tags do texto que não são campos da lista, cada uma uma vez e na ordem em que aparecem (até 20). É o que o treinador
     * escreveu no modelo, nunca dado de aluno: vai à resposta do modelo e ao 422 do gerar (decisão do Gustavo, 15/12).
     */
    public static List<String> tagsDesconhecidas(String texto) {
        Set<String> vistas = new LinkedHashSet<>();
        Matcher m = TOKEN.matcher(texto);
        while (m.find() && vistas.size() < TAGS_DESCONHECIDAS_MAXIMO) {
            if (resolver(m).isEmpty()) {
                vistas.add(m.group());
            }
        }
        return List.copyOf(vistas);
    }

    /**
     * Troca cada campo que tem valor; o que não tem, e o que não é campo, fica como está. Texto puro ou HTML é decidido pelo MODELO,
     * antes de trocar as tags (um valor com tag nunca muda o caminho): no HTML o valor é escapado, no texto puro entra literal, como
     * foi digitado (é o que o sha256 cobre).
     */
    public static String preencher(String texto, Map<Campo, String> valores) {
        boolean html = FormatoDoContrato.doModelo(texto) == FormatoDoContrato.HTML;
        Matcher m = TOKEN.matcher(texto);
        StringBuilder saida = new StringBuilder();
        while (m.find()) {
            String valor = resolver(m).map(valores::get).orElse(null);
            if (valor != null && html) {
                valor = SanitizadorHtmlContrato.escaparHtml(valor);
            }
            m.appendReplacement(saida, Matcher.quoteReplacement(valor == null ? m.group() : valor));
        }
        m.appendTail(saida);
        return saida.toString();
    }

    /** Dados fictícios de todos os campos, para a prévia do modelo: nunca dado de pessoa real. */
    static Map<Campo, String> exemplo() {
        Map<Campo, String> v = new EnumMap<>(Campo.class);
        v.put(Campo.ALUNO_NOME, "Maria Aluna de Exemplo");
        v.put(Campo.ALUNO_CPF, "123.456.789-09");
        v.put(Campo.ALUNO_ENDERECO, "Rua Exemplo, 100, Centro, Cidade Exemplo/UF, CEP 00000-000");
        v.put(Campo.ALUNO_EMAIL, "maria.exemplo@overtraining.app");
        v.put(Campo.ALUNO_TELEFONE, "(11) 99999-0000");
        v.put(Campo.RESPONSAVEL_NOME, "João Responsável de Exemplo");
        v.put(Campo.RESPONSAVEL_CPF, "987.654.321-00");
        v.put(Campo.CONSULTORIA, "Consultoria de Exemplo");
        v.put(Campo.DATA, "01/01/2030");
        v.put(Campo.PLANO, "Plano de Exemplo");
        v.put(Campo.MODALIDADE, "Contrato fechado parcelado");
        v.put(Campo.VALOR_TOTAL, "R$ 1.200,00");
        v.put(Campo.ENTRADA_VALOR, "R$ 200,00");
        v.put(Campo.ENTRADA_DATA, "01/01/2030");
        v.put(Campo.PARCELAS, "entrada de R$ 200,00 em 01/01/2030; parcela 1/2 de R$ 500,00 em 01/02/2030; parcela 2/2 de R$ 500,00 em 01/03/2030");
        v.put(Campo.PARCELA_VALOR, "R$ 500,00");
        v.put(Campo.DIA_VENCIMENTO, "10");
        v.put(Campo.VIGENCIA_INICIO, "01/01/2030");
        v.put(Campo.VIGENCIA_FIM, "31/03/2030");
        return v;
    }

    /** Todos os campos oficiais ({@code #CONTEXTO.CAMPO#}), na ordem da lista, para a tela mostrar. */
    public static List<String> codigos() {
        List<String> codigos = new ArrayList<>();
        for (Campo c : Campo.values()) {
            codigos.add(c.codigo());
        }
        return List.copyOf(codigos);
    }
}
