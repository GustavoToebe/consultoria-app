package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.arte.FonteDaArte;
import br.com.treinos.api.arte.TextoDaArte;
import br.com.treinos.api.web.ValidacaoException;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Título da imagem de divulgação: texto livre, mas sem o nome do aluno, peso, medida nem número que não seja tempo (a imagem sai do app). A regra sem o nome é
 * espelhada em {@code problemaDoTitulo} ({@code app/src/dominio/comparacaoDeFotos.ts}). A mensagem nunca repete o título.
 */
final class TituloDaComparacao {

    static final int MAXIMO = 40;
    static final String LONGO = "Use até 40 caracteres.";
    static final String COM_MEDIDA = "Tire o peso e as medidas: a imagem de divulgação não leva dado do aluno.";
    static final String COM_NOME = "Tire o nome do aluno: a imagem de divulgação não identifica quem está na foto.";
    static final String SEM_LETRA = "Use só letras, números e pontuação: a fonte da imagem não tem emoji nem outros símbolos.";

    static final String COM_NUMERO = "Use número só para o tempo (90 dias, 3 meses) ou o ano (2026): a imagem de divulgação não leva dado do aluno.";

    private static final Pattern MEDIDA = Pattern.compile("%|(?<![a-z])(kgs?|kilos?|quilos?|quilogramas?|mg|grs?|gramas?|cms?|centimetros?"
            + "|mm|milimetros?|metros?|polegadas?|lbs?|libras?|arrobas?|kcals?|cal|calorias?|litros?|imc|bf|por ?cento|percentual|porcentagem)(?![a-z])"
            + "|\\d ?[gml](?![a-z])");
    /** O único número aceito: com a unidade de tempo ("90 dias", "12ª semana", "dia 90") ou como ano (19xx e 20xx). */
    private static final Pattern NUMERO_DE_TEMPO = Pattern.compile("\\d+[ºª]?[ -]?(dias?|semanas?|mes(es)?|anos?)(?![a-z])"
            + "|(?<![a-z])(dia|semana|mes|ano) \\d{1,3}(?!\\d)|(?<!\\d)(19|20)\\d\\d(?!\\d)");
    private static final Pattern NUMERO = Pattern.compile("\\p{N}");
    /** Sobrenomes e apelidos que também são palavras de um título comum ("62 dias de evolução"). */
    private static final Set<String> COMUNS = Set.of("dia", "dias", "mes", "meses", "ano", "anos", "semana", "semanas", "das", "dos",
            "antes", "depois", "evolucao", "resultado", "resultados", "treino", "vitoria", "forca", "foco", "luz", "paz");

    private TituloDaComparacao() {
    }

    /** O título limpo, ou {@code null} se vier vazio. */
    static String validar(String titulo, String nomeDoAluno, String apelido, FonteDaArte fonte) {
        String limpo = titulo == null ? "" : TextoDaArte.limpar(titulo);
        if (limpo.isEmpty()) {
            return null;
        }
        String problema = problema(limpo, nomeDoAluno, apelido, fonte);
        if (problema != null) {
            throw new ValidacaoException(problema, "TITULO_INVALIDO", List.of(new ApiError.FieldError("titulo", problema)));
        }
        return limpo;
    }

    static String problema(String limpo, String nomeDoAluno, String apelido, FonteDaArte fonte) {
        if (limpo.length() > MAXIMO) {
            return LONGO;
        }
        if (!fonte.escreve(limpo)) {
            return SEM_LETRA;
        }
        String simples = semAcento(limpo);
        if (MEDIDA.matcher(simples).find()) {
            return COM_MEDIDA;
        }
        if (NUMERO.matcher(NUMERO_DE_TEMPO.matcher(simples).replaceAll(" ")).find()) {
            return COM_NUMERO;
        }
        List<String> titulo = palavras(simples);
        return identifica(titulo, palavras(semAcento(nomeDoAluno)), true) || identifica(titulo, palavras(semAcento(apelido)), false)
                ? COM_NOME : null;
    }

    /**
     * Alguma palavra do título é o nome, um sobrenome ou os dois colados ("anasilva"). O primeiro nome conta com qualquer tamanho
     * ({@code primeiroSempre}: mesmo sendo palavra comum); letra solta, "da" e sobrenome que é palavra comum só contam colados.
     */
    private static boolean identifica(List<String> titulo, List<String> nome, boolean primeiroSempre) {
        String primeiro = nome.stream().filter(p -> p.length() > 1).findFirst().orElse(null);
        if (primeiro == null) {
            return false;
        }
        boolean primeiroConta = !COMUNS.contains(primeiro) || (primeiroSempre && primeiro.equals(nome.getFirst()));
        List<String> neutras = nome.stream()
                .filter(p -> p.equals(primeiro) ? !primeiroConta : p.length() < 3 || COMUNS.contains(p)).toList();
        return titulo.stream().anyMatch(palavra -> (feitaDe(palavra, nome) && !feitaDe(palavra, neutras))
                || nome.stream().anyMatch(p -> p.length() > 2 && palavra.contains(primeiro + p)));
    }

    /** A palavra é uma ou mais das partes, coladas. */
    private static boolean feitaDe(String palavra, List<String> partes) {
        boolean[] ate = new boolean[palavra.length() + 1];
        ate[0] = true;
        for (int fim = 1; fim <= palavra.length(); fim++) {
            for (String p : partes) {
                int inicio = fim - p.length();
                ate[fim] |= inicio >= 0 && ate[inicio] && palavra.startsWith(p, inicio);
            }
        }
        return ate[palavra.length()];
    }

    private static List<String> palavras(String simples) {
        return Arrays.stream(simples.split("[^a-z]+")).filter(p -> !p.isEmpty()).toList();
    }

    private static String semAcento(String texto) {
        return texto == null ? "" : Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }
}
