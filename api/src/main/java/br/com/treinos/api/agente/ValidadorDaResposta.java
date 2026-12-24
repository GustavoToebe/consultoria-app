package br.com.treinos.api.agente;

import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Confere no servidor o texto que o modelo escreveu, antes de gravar e entregar: identificador, endereço, contato, documento, nome
 * interno ou afirmação de que gravou. Contato ou endereço que a própria pessoa escreveu, que está na Ajuda do produto ou que é do
 * domínio do Overtraining pode ser repetido. Não confere se o que foi dito está certo: texto livre ainda pode conter erro.
 */
final class ValidadorDaResposta {

    enum Motivo { IDENTIFICADOR, ENDERECO, CONTATO, DOCUMENTO, INTERNO, FALSA_GRAVACAO }

    private static final Pattern IDENTIFICADOR = Pattern.compile("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
    // com esquema ou www; sem eles, só domínio com caminho ou de terminação comum em minúsculas ("treino.Me diga" não é endereço)
    private static final Pattern ENDERECO = Pattern.compile("(?i:\\bhttps?://|\\bwww\\.)[^\\s)\\]>\"']+"
            + "|\\b(?:[\\w-]+\\.)+(?:[a-z]{2,}/[^\\s)\\]>\"']*|(?:com|net|org|br)\\b(?:\\.br)?)");
    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+");
    private static final Pattern TELEFONE = Pattern.compile(
            "(?<!\\d)(?:\\+55[\\s.-]?)?\\(\\d{2}\\)[\\s.-]?\\d{4,5}[\\s.-]?\\d{4}(?!\\d)"
                    + "|(?<!\\d)(?:\\+?55[\\s.-]?)?\\d{2}[\\s.-]?9[\\s.-]?\\d{4}[\\s.-]?\\d{4}(?!\\d)"
                    + "|(?<![\\d-])9\\d{4}-\\d{4}(?![\\d-])");
    private static final Pattern DOCUMENTO = Pattern.compile("(?<!\\d)\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}(?!\\d)|(?<![\\d.,])\\d{11}(?![\\d.,]?\\d)");
    // o assistente não grava: estas, na primeira pessoa e sem negação, são sempre falsas
    private static final Pattern FALSA_GRAVACAO = Pattern.compile("(?iU)(?<!\\b(?:não|nada|nunca|nem) )\\b(?:apliquei|salvei|publiquei|gravei)\\b");
    private static final Pattern DOMINIO_DO_PRODUTO = Pattern.compile("(?i)(?:^|[@/.])overtraining\\.app(?:[/?#:]|$)");

    private static final List<String> NOMES_INTERNOS = Arrays.stream(OperacaoDoAgente.values()).map(OperacaoDoAgente::nome).toList();
    private static final String AJUDA = ajuda();

    private ValidadorDaResposta() {
    }

    /** Nulo = pode entregar. */
    static Motivo motivoDoBloqueio(String resposta, String textoDaPessoa) {
        String minusculas = resposta.toLowerCase(Locale.ROOT);
        if (minusculas.contains("dados_do_sistema") || NOMES_INTERNOS.stream().anyMatch(minusculas::contains)) return Motivo.INTERNO;
        if (IDENTIFICADOR.matcher(resposta).find()) return Motivo.IDENTIFICADOR;
        if (FALSA_GRAVACAO.matcher(resposta).find()) return Motivo.FALSA_GRAVACAO;
        String conhecido = (textoDaPessoa + "\n" + AJUDA).toLowerCase(Locale.ROOT);
        if (estranho(EMAIL, resposta, conhecido)) return Motivo.CONTATO;
        if (estranho(ENDERECO, EMAIL.matcher(resposta).replaceAll(" "), conhecido)) return Motivo.ENDERECO;
        if (estranho(DOCUMENTO, resposta, conhecido)) return Motivo.DOCUMENTO;
        if (estranho(TELEFONE, resposta, conhecido)) return Motivo.CONTATO;
        return null;
    }

    private static boolean estranho(Pattern padrao, String resposta, String conhecido) {
        return padrao.matcher(resposta).results().map(r -> r.group().toLowerCase(Locale.ROOT).replaceAll("[.,;:!?]+$", ""))
                .anyMatch(achado -> !conhecido.contains(achado) && !DOMINIO_DO_PRODUTO.matcher(achado).find());
    }

    private static String ajuda() {
        try (InputStream in = new ClassPathResource("ajuda/ajuda-do-assistente.json").getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
