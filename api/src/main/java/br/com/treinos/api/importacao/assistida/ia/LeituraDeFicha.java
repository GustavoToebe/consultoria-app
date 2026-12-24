package br.com.treinos.api.importacao.assistida.ia;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Avaliação física e anamnese escritas num documento, lidas sem IA. Só o que tem rótulo exato entra: nada é calculado,
 * completado nem datado por aproximação.
 */
final class LeituraDeFicha {

    private static final int MAXIMO_DE_RESPOSTAS = 60;
    /** Linha maior que isto não é campo de ficha, e as expressões daqui não a percorrem. */
    private static final int LINHA_MAXIMA = 4300;

    /** Rótulo sem acento (como no documento) para a chave da medida. */
    private static final Map<String, String> ROTULOS = new LinkedHashMap<>();

    static {
        ROTULOS.put("braco direito", "bracoDireito");
        ROTULOS.put("braco esquerdo", "bracoEsquerdo");
        ROTULOS.put("peitoral", "peitoral");
        ROTULOS.put("cintura", "cintura");
        ROTULOS.put("abdomen", "abdomen");
        ROTULOS.put("quadril", "quadril");
        ROTULOS.put("coxa direita", "coxaDireita");
        ROTULOS.put("coxa esquerda", "coxaEsquerda");
        ROTULOS.put("panturrilha direita", "panturrilhaDireita");
        ROTULOS.put("panturrilha esquerda", "panturrilhaEsquerda");
    }

    private static final Pattern MEDIDA = Pattern.compile(
            "^(" + String.join("|", ROTULOS.keySet()) + ")\\s*+[:=-]?+\\s*+(\\d{1,3}+(?:[.,]\\d)?+)\\s*+(?:cm)?+$");

    private static final Pattern CABECALHO_DATADO = Pattern.compile(
            "(?:avaliacao|medidas|circunferencia|^data\\b).*?\\b(\\d{1,2}+)/(\\d{1,2}+)/(\\d{4})\\b");

    private static final Pattern PERGUNTA = Pattern.compile("^([^?]{3,300}+\\?)\\s*+:?+\\s*+(\\S.{0,3999}+)$");

    private LeituraDeFicha() {
    }

    static List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes(String texto) {
        Map<LocalDate, Map<String, BigDecimal>> porData = new LinkedHashMap<>();
        LocalDate data = null;
        for (String linha : texto.split("\\R")) {
            if (linha.length() > LINHA_MAXIMA) {
                continue;
            }
            for (String parte : linha.split("[;|]")) {
                String limpa = Normalizer.normalize(parte, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                        .toLowerCase(Locale.ROOT).strip();
                Matcher cabecalho = CABECALHO_DATADO.matcher(limpa);
                if (cabecalho.find()) {
                    data = data(cabecalho);
                    continue;
                }
                Matcher medida = MEDIDA.matcher(limpa);
                if (medida.matches()) {
                    porData.computeIfAbsent(data, d -> new LinkedHashMap<>())
                            .putIfAbsent(ROTULOS.get(medida.group(1)), new BigDecimal(medida.group(2).replace(',', '.')));
                }
            }
        }
        List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes = new ArrayList<>();
        porData.forEach((d, medidas) -> avaliacoes.add(new ResultadoInterpretacao.PropostaAvaliacao(d, medidas, null)));
        return avaliacoes;
    }

    static List<ResultadoInterpretacao.PropostaResposta> anamnese(String texto) {
        return texto.lines().filter(linha -> linha.length() <= LINHA_MAXIMA).map(String::strip).map(PERGUNTA::matcher).filter(Matcher::matches)
                .limit(MAXIMO_DE_RESPOSTAS)
                .map(m -> new ResultadoInterpretacao.PropostaResposta(m.group(1).strip(), m.group(2).strip()))
                .toList();
    }

    private static LocalDate data(Matcher m) {
        try {
            return LocalDate.of(Integer.parseInt(m.group(3)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1)));
        } catch (DateTimeException e) {
            return null;
        }
    }
}
