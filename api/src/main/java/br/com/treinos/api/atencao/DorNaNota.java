package br.com.treinos.api.atencao;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * A nota menciona dor ou lesão (selo "Dor" e "Precisa de atenção" do Início do treinador; Gustavo, 21/12 e 23/12). Lê o texto
 * <b>inteiro</b>, no servidor: a lista de avisos só leva um trecho (D7), e a palavra pode estar depois dele. Este é o único lugar da
 * regra: {@link #PALAVRAS} sem acento e em minúsculas, cada uma vale como palavra inteira ("dormi" e "dorsal" não contam), e a
 * negação ("sem dor", "não doeu", "parou de doer") só vale quando está ligada à palavra, na mesma frase. Na dúvida, marca. Sem IA.
 */
public final class DorNaNota {

    private static final Set<String> PALAVRAS = Set.of(("dor dores doi doem doeu doendo doer doia doeram "
            + "dolorido dolorida doloridos doloridas latejando latejar latejou lateja latejante pancada pancadas "
            + "fisgada fisgadas fisgou fisgando pontada pontadas travou travei travada travado travadas travados estalo estalos estalou "
            + "estalando lesao lesoes lesionei lesionou lesionado lesionada machuquei machucou machucado machucada machucando "
            + "torci torceu inchado inchada inchados inchadas inchaco inchou incomodo incomodos incomoda incomodou incomodando incomodar "
            + "formigando formigamento formigou formigar dormencia dormente").split(" "));
    /** O que pode ficar entre a negação e a palavra ("não estou com dor", "não senti nada de dor"). */
    private static final Set<String> LIGACAO = Set.of("senti sentiu sinto sentindo sentir estou to estava tava esta ta tive teve tenho tem houve ficou fiquei com de a o as os mais me nada qualquer".split(" "));
    /** Depois da palavra, desfazem a negação: "não doeu tanto" doeu. */
    private static final Set<String> INTENSIDADE = Set.of("tanto", "tanta", "muito", "muita", "igual", "como");

    /** O que pode vir depois de "parou de" para a dor ter passado. */
    private static final Set<String> CESSAVEIS = Set.of("doer", "incomodar", "latejar", "formigar", "sentir");

    private static final Pattern ACENTOS = Pattern.compile("\\p{M}");
    /** Qualquer pontuação ou quebra de linha separa a negação da palavra. */
    private static final Pattern FRASES = Pattern.compile("[^a-z0-9\\h]+");
    private static final Pattern ESPACOS = Pattern.compile("\\h+");

    private DorNaNota() {
    }

    public static boolean menciona(String texto) {
        if (texto == null) {
            return false;
        }
        String limpo = ACENTOS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT);
        for (String frase : FRASES.split(limpo)) {
            String[] p = ESPACOS.split(frase);
            for (int i = 0; i < p.length; i++) {
                if (PALAVRAS.contains(p[i]) && !negada(p, i)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean negada(String[] p, int i) {
        if (i + 1 < p.length && INTENSIDADE.contains(p[i + 1])) {
            return false;
        }
        int n = i - 1;
        while (n >= 0 && LIGACAO.contains(p[n])) {
            n--;
        }
        if (n < 0) {
            return false;
        }
        return switch (p[n]) {
            case "nao", "nem", "nenhum", "nenhuma" -> true;
            case "sem" -> !negacaoAntes(p, n);
            // Só "parou de doer" e "parou de sentir dor": "parou de treinar de dor" não chega aqui.
            case "parou", "parei", "deixou", "deixei" ->
                    n + 2 <= i && p[n + 1].equals("de") && CESSAVEIS.contains(p[n + 2]) && !negacaoAntes(p, n);
            default -> false;
        };
    }

    /** "não parou de doer", "não fico sem dor": negação dupla é dor. */
    private static boolean negacaoAntes(String[] p, int ate) {
        for (int k = 0; k < ate; k++) {
            if (p[k].equals("nao") || p[k].equals("nunca")) {
                return true;
            }
        }
        return false;
    }
}
