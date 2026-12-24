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
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Confere no servidor o texto que o modelo escreveu, antes de gravar e entregar: identificador, endereço, contato, documento, nome
 * interno ou afirmação de que gravou. Contato ou endereço que a própria pessoa escreveu, que está na Ajuda do produto ou que é do
 * domínio do Overtraining pode ser repetido. Não confere se o que foi dito está certo: texto livre ainda pode conter erro.
 */
public final class ValidadorDaResposta {

    enum Motivo { IDENTIFICADOR, ENDERECO, CONTATO, DOCUMENTO, INTERNO, FALSA_GRAVACAO, ESTIMATIVA_DO_CORPO }

    // o assistente não estima gordura nem medida do corpo: confere por frase e só com contexto de foto ou de estimativa, para dado
    // escrito na avaliação ou na dieta passar
    private static final Pattern FRASE = Pattern.compile("(?<=[.!?])\\s+(?=\\p{Lu})|\\n+");
    private static final Pattern PERCENTUAL = Pattern.compile("\\d\\s*%");
    private static final Pattern CENTIMETRO = Pattern.compile("(?iU)\\d\\s*(?:cm|cent[ií]metros?)\\b");
    private static final Pattern GORDURA = Pattern.compile("(?iU)\\b(?:gordura|bf)\\b");
    private static final Pattern FOTO = Pattern.compile("(?iU)\\b(?:fotos?|imagem|imagens|visualmente)\\b");
    private static final Pattern ESTIMATIVA = Pattern.compile("(?iU)\\b(?:estim|aparent)\\p{L}*");
    private static final Pattern PARECE = Pattern.compile("(?iU)\\bparec\\p{L}*");
    // o percentual é da comida só quando ela "tem", "fica com" ou vem "com" ele, sem a pessoa no meio
    private static final Pattern DA_COMIDA = Pattern.compile("(?iU)\\b(?:dieta|refei\\p{L}*|aliment\\p{L}*|calori\\p{L}*|kcal|macro\\p{L}*|prato)\\b"
            + "(?:(?!\\b(?:ele|ela|alun\\p{L}*)\\b)[^.,;:\\n]){0,40}?\\b(?:tem|t[eê]m|fica com|com)\\s+(?:(?:cerca de|aproximadamente|uns|umas|entre)\\s+)?"
            + "\\d+(?:[.,]\\d+)?\\s*%");
    private static final Pattern REGISTRADO = Pattern.compile("(?iU)\\b(?:avalia[çc]\\p{L}*|ficha|regist\\p{L}*)\\b");
    private static final Pattern PELAS_FOTOS = Pattern.compile("(?iU)^\\W*pelas?\\s+fotos?\\b");
    private static final Pattern PARTE_DO_CORPO = Pattern.compile("(?iU)\\b(?:cintura|quadril|abd[oôó]m\\p{L}*|bra[çc]os?|antebra[çc]os?"
            + "|coxas?|panturrilhas?|peitoral|t[óo]rax|ombros?|pesco[çc]o|gl[úu]teos?|medidas?|circunfer\\p{L}*|per[íi]metro)\\b");

    private static final Pattern IDENTIFICADOR = Pattern.compile("[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}");
    // com esquema ou www; sem eles, domínio de terminação da lista, com ou sem caminho ("Sup.reto/inclinado" não é endereço).
    // "Com" e "Me" com maiúscula e sem caminho são começo de frase sem o espaço ("treino.Me diga").
    // shortcut: terminação fora da lista passa sem esquema nem www; acrescentar aqui quando aparecer uma.
    private static final Pattern ENDERECO = Pattern.compile("(?i:\\bhttps?://|(?<!@)\\bwww\\.)[^\\s)\\]>\"']+"
            + "|(?<![@\\p{L}\\p{N}_-])(?<![\\p{L}\\p{N}_-]\\.)(?:[\\p{L}\\p{N}_-]+\\.)+"
            + "(?!(?:Com|Me)(?![\\p{L}\\p{N}/-]))(?i:com|net|org|br|me|ly|io|app|co|link|info|xyz|online|site|store|shop|top|click|gg|tv|ai|dev|gl|gle|ee|page)"
            + "(?![\\p{L}\\p{N}-])(?![\\p{L}\\p{N}_.+-]*@[\\p{L}\\p{N}_-]+\\.)"
            // o que ainda vem depois de um ponto faz parte do endereço ("overtraining.app.golpe.zip"); frase nova não
            + "(?:\\.(?!\\p{Lu}\\p{Ll})[\\p{L}\\p{N}_-]+)*(?:/[^\\s)\\]>\"']*)?");
    private static final Pattern EMAIL = Pattern.compile("[\\p{L}\\p{N}_.+-]+@[\\p{L}\\p{N}_-]+(?:\\.[\\p{L}\\p{N}_-]+)+");
    private static final Pattern TELEFONE = Pattern.compile(
            "(?<!\\d)(?:\\+55[\\s.-]?)?\\(\\d{2}\\)[\\s.-]?\\d{4,5}[\\s.-]?\\d{4}(?!\\d)"
                    + "|(?<!\\d)(?:\\+?55[\\s.-]?)?\\d{2}[\\s.-]?9[\\s.-]?\\d{4}[\\s.-]?\\d{4}(?!\\d)"
                    + "|(?<![\\d-])9\\d{4}-\\d{4}(?![\\d-])");
    private static final Pattern DOCUMENTO = Pattern.compile("(?<!\\d)\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}(?!\\d)|(?<![\\d.,])\\d{11}(?![\\d.,]?\\d)");
    // o assistente não grava: estas, na primeira pessoa e sem negação, são sempre falsas
    private static final Pattern FALSA_GRAVACAO = Pattern.compile("(?iU)(?<!\\b(?:não|nada|nunca|nem) )\\b(?:apliquei|salvei|publiquei|gravei)\\b");
    // sem prévia no turno também não mudou nada; "foi atualizado em 10/12" é leitura do que já estava no sistema
    private static final Pattern FALSA_MUDANCA = Pattern.compile(
            "(?iU)(?<!\\b(?:não|nada|nunca|nem) )\\b(?:troquei|alterei|removi|adicionei|ajustei|atualizei|mudei)\\b"
                    + "|(?<!\\b(?:não|nada|nunca|nem|nenhum|nenhuma)\\b[^.!?,;:\\n]{0,40})\\b(?:foi|foram) (?:atualizad|alterad)[oa]s?\\b"
                    + "(?! (?:pela última vez )?em \\d)");
    // o achado inteiro tem de ser do produto: citar o domínio no caminho, na consulta ou antes do "@" de outro não vale
    private static final Pattern ENDERECO_DO_PRODUTO = Pattern.compile("^(?:https?://)?(?:[\\w-]+\\.)*overtraining\\.app(?:[/?#].*)?$");
    private static final Pattern EMAIL_DO_PRODUTO = Pattern.compile("^[\\w.+-]+@(?:[\\w-]+\\.)*overtraining\\.app$");

    private static final List<String> NOMES_INTERNOS = Arrays.stream(OperacaoDoAgente.values()).map(OperacaoDoAgente::nome).toList();
    private static final String AJUDA = ajuda();

    private ValidadorDaResposta() {
    }

    /** Nulo = pode entregar. {@code temPrevia}: há proposta nesta mensagem. */
    static Motivo motivoDoBloqueio(String resposta, String textoDaPessoa, boolean temPrevia) {
        String minusculas = resposta.toLowerCase(Locale.ROOT);
        if (minusculas.contains("dados_do_sistema") || NOMES_INTERNOS.stream().anyMatch(minusculas::contains)) return Motivo.INTERNO;
        if (IDENTIFICADOR.matcher(resposta).find()) return Motivo.IDENTIFICADOR;
        if (FALSA_GRAVACAO.matcher(resposta).find() || (!temPrevia && FALSA_MUDANCA.matcher(resposta).find())) return Motivo.FALSA_GRAVACAO;
        if (estimaOCorpo(resposta, "")) return Motivo.ESTIMATIVA_DO_CORPO;
        return dadoEstranho(resposta, textoDaPessoa);
    }

    /** A frase que a própria pessoa escreveu ({@code daPessoa}) pode ser repetida. */
    private static boolean estimaOCorpo(String texto, String daPessoa) {
        String escrito = daPessoa.toLowerCase(Locale.ROOT);
        for (String frase : FRASE.split(texto)) {
            String repetida = frase.strip().replaceAll("[.!?]+$", "").toLowerCase(Locale.ROOT);
            if (!escrito.isEmpty() && escrito.contains(repetida)) continue;
            boolean foto = FOTO.matcher(frase).find();
            boolean estimativa = ESTIMATIVA.matcher(frase).find();
            if (PERCENTUAL.matcher(frase).find() && (GORDURA.matcher(frase).find()
                    ? foto || ((estimativa || PARECE.matcher(frase).find()) && !DA_COMIDA.matcher(frase).find())
                    : foto && estimativa)) return true;
            // a medida que vem da avaliação, da ficha ou de um registro é leitura, mesmo citando as fotos
            if (!(estimativa || foto) || !PARTE_DO_CORPO.matcher(frase).find()) continue;
            for (Matcher cm = CENTIMETRO.matcher(frase); cm.find(); ) {
                if (estimativa || !vemDeRegistro(frase, cm.start())) return true;
            }
        }
        return false;
    }

    /** O registro é a origem do número só se vem antes dele, sem foto no meio, e a frase não começa por "pelas fotos". */
    private static boolean vemDeRegistro(String frase, int numero) {
        Matcher registro = REGISTRADO.matcher(frase).region(0, numero);
        int fim = -1;
        while (registro.find()) fim = registro.end();
        return fim >= 0 && !FOTO.matcher(frase.substring(fim, numero)).find() && !PELAS_FOTOS.matcher(frase).find();
    }

    /**
     * Para o texto que o modelo escreve dentro da prévia: identificador, endereço, contato ou documento que a pessoa não escreveu,
     * ou estimativa de gordura ou de medida.
     */
    public static boolean temDadoEstranho(String texto, String textoDaPessoa) {
        return IDENTIFICADOR.matcher(texto).find() || estimaOCorpo(texto, textoDaPessoa) || dadoEstranho(texto, textoDaPessoa) != null;
    }

    private static Motivo dadoEstranho(String texto, String textoDaPessoa) {
        String conhecido = (textoDaPessoa + "\n" + AJUDA).toLowerCase(Locale.ROOT);
        if (estranho(EMAIL, texto, conhecido, EMAIL_DO_PRODUTO)) return Motivo.CONTATO;
        if (estranho(ENDERECO, texto, conhecido, ENDERECO_DO_PRODUTO)) return Motivo.ENDERECO;
        if (estranho(DOCUMENTO, texto, conhecido, null)) return Motivo.DOCUMENTO;
        if (estranho(TELEFONE, texto, conhecido, null)) return Motivo.CONTATO;
        return null;
    }

    private static boolean estranho(Pattern padrao, String texto, String conhecido, Pattern doProduto) {
        return padrao.matcher(texto).results().map(r -> r.group().toLowerCase(Locale.ROOT).replaceAll("[.,;:!?*`~”’»…]+$", ""))
                .anyMatch(achado -> !citado(conhecido, achado) && (doProduto == null || !doProduto.matcher(achado).matches()));
    }

    /** Com borda dos dois lados: um pedaço de um endereço ou contato conhecido não é conhecido. */
    private static boolean citado(String conhecido, String achado) {
        return Pattern.compile("(?<![\\p{L}\\p{N}_.@+=-])(?<![^/]/)" + Pattern.quote(achado) + "(?![\\p{L}\\p{N}_@-]|\\.[\\p{L}\\p{N}])")
                .matcher(conhecido).find();
    }

    private static String ajuda() {
        try (InputStream in = new ClassPathResource("ajuda/ajuda-do-assistente.json").getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
