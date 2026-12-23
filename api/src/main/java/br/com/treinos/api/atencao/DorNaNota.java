package br.com.treinos.api.atencao;

import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * A nota menciona dor ou lesão (selo "Dor" e "Precisa de atenção" do Início do treinador; Gustavo, 21/12). Lê o texto <b>inteiro</b>, no
 * servidor: a lista de avisos só leva um trecho (D7), e a palavra pode estar depois dele. {@link #PALAVRAS} é o único lugar para
 * ajustar a lista: sem acento e em minúsculas, cada uma vale como palavra inteira ("melhor" não casa "dor"). Sem IA.
 */
public final class DorNaNota {

    static final String[] PALAVRAS = {"dor", "dores", "doi", "doem", "doendo", "doeu", "lesao", "lesoes", "machuquei", "incomodo", "incomodando",
            "formigamento", "travou", "estalo", "estalou"};

    private static final Pattern ACENTOS = Pattern.compile("\\p{M}");
    private static final Pattern DOR = Pattern.compile("(?<![a-z])(?:" + String.join("|", PALAVRAS) + ")(?![a-z])");

    private DorNaNota() {
    }

    // shortcut: não entende negação ("sem dor" também marca), troque por revisão do treinador se incomodar.
    public static boolean menciona(String texto) {
        return texto != null && DOR.matcher(
                ACENTOS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT)).find();
    }
}
