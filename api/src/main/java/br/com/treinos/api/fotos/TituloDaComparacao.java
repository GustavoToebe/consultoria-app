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
 * Título da imagem de divulgação: texto livre, mas sem o nome do aluno, peso nem medida (a imagem sai do app). A regra sem o nome é
 * espelhada em {@code problemaDoTitulo} ({@code app/src/dominio/comparacaoDeFotos.ts}). A mensagem nunca repete o título.
 */
final class TituloDaComparacao {

    static final int MAXIMO = 40;
    static final String LONGO = "Use até 40 caracteres.";
    static final String COM_MEDIDA = "Tire o peso e as medidas: a imagem de divulgação não leva dado do aluno.";
    static final String COM_NOME = "Tire o nome do aluno: a imagem de divulgação não identifica quem está na foto.";
    static final String SEM_LETRA = "Use só letras, números e pontuação: a fonte da imagem não tem emoji nem outros símbolos.";

    private static final Pattern MEDIDA = Pattern.compile("%|(?<![a-z])(kg|kgs|kilos?|quilos?|quilogramas?|gramas?|cm|cms|centimetros?|mm|lbs?|libras?|imc|bf)(?![a-z])");
    /** Sobrenomes que também são palavras de um título comum ("62 dias de evolução"). */
    private static final Set<String> COMUNS = Set.of("dia", "dias", "mes", "meses", "ano", "anos", "semana", "semanas", "das", "dos",
            "antes", "depois", "evolucao", "resultado", "resultados", "treino", "vitoria", "forca", "foco", "luz", "paz");

    private TituloDaComparacao() {
    }

    /** O título limpo, ou {@code null} se vier vazio. */
    static String validar(String titulo, String nomeDoAluno, FonteDaArte fonte) {
        String limpo = titulo == null ? "" : TextoDaArte.limpar(titulo);
        if (limpo.isEmpty()) {
            return null;
        }
        String problema = problema(limpo, nomeDoAluno, fonte);
        if (problema != null) {
            throw new ValidacaoException(problema, "TITULO_INVALIDO", List.of(new ApiError.FieldError("titulo", problema)));
        }
        return limpo;
    }

    static String problema(String limpo, String nomeDoAluno, FonteDaArte fonte) {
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
        List<String> palavras = Arrays.asList(simples.split("[^a-z0-9]+"));
        String[] nome = semAcento(nomeDoAluno).split("[^a-z0-9]+");
        for (int i = 0; i < nome.length; i++) {
            // O primeiro nome sempre conta; o sobrenome, só se não for uma palavra comum de título.
            if (nome[i].length() >= 3 && palavras.contains(nome[i]) && (i == 0 || !COMUNS.contains(nome[i]))) {
                return COM_NOME;
            }
        }
        return null;
    }

    private static String semAcento(String texto) {
        return texto == null ? "" : Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
    }
}
