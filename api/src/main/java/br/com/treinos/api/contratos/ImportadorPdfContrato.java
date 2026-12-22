package br.com.treinos.api.contratos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.comunicacao.tags.ImportadorDocx;
import br.com.treinos.api.comunicacao.tags.SanitizadorHtmlRico;
import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.web.ValidacaoException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.io.MemoryUsageSetting;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDFontDescriptor;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;

import java.io.IOException;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

/**
 * Lê o texto de um PDF de contrato (PDFBox) e devolve o mesmo formato do Word: HTML rico passado pelo
 * {@link SanitizadorHtmlRico}. Página a página: tira número de página e cabeçalho/rodapé repetido em todas as páginas,
 * junta as linhas em parágrafos, marca título (fonte maior ou linha toda em negrito) como {@code h2} e o negrito do meio
 * da linha como {@code strong}. Nada é gravado e o conteúdo nunca vai a log nem à mensagem de erro.
 */
final class ImportadorPdfContrato {

    /** O mesmo teto do Word (o corpo da requisição, de 1 MB, corta antes). */
    static final int MAX_BYTES = ImportadorDocxContrato.MAX_COMPRIMIDO_BYTES;
    /** Contrato real tem de 2 a 15 páginas; 30 dá folga e limita o trabalho por arquivo. */
    static final int PAGINAS_MAXIMAS = 30;
    static final long TEMPO_MAXIMO_MS = 10_000;
    /** Acima disso o modelo não salvaria ({@link ContratoModeloService#TEXTO_MAXIMO}). */
    static final int CARACTERES_MAXIMOS = ContratoModeloService.TEXTO_MAXIMO;
    /**
     * Glifos processados por arquivo: o PDFBox guarda cada glifo da página antes de escrever o texto, então um form XObject
     * desenhado milhares de vezes ou um {@code Tj} gigante encheria a heap; o corte vem antes (2× o teto de caracteres).
     */
    static final int GLIFOS_MAXIMOS = 2 * CARACTERES_MAXIMOS;
    /** Leituras ao mesmo tempo na API toda (o pior caso de memória é vagas × o teto por arquivo). */
    static final int VAGAS = 2;
    static final Semaphore LENDO = new Semaphore(VAGAS);
    // shortcut: o pior caso real é VAGAS × (MEMORIA_MAXIMA + GLIFOS_MAXIMOS glifos); bomba de Flate num content stream não está provada contra este teto e fica para uma frente própria (vale também para o ler-dieta, para o ler-texto da importação assistida, com VAGAS próprias, e para o RenderizadorPdfContrato)
    private static final long MEMORIA_MAXIMA = 64L * 1024 * 1024;

    static final String SEM_TEXTO = "PDF_SEM_TEXTO";
    static final String PROTEGIDO = "PDF_PROTEGIDO";
    static final String PAGINAS_DEMAIS = "PDF_PAGINAS_DEMAIS";
    static final String INVALIDO = "PDF_INVALIDO";

    private static final int LINHAS_DA_BORDA = 2;
    private static final int TITULO_MAXIMO = 120;
    private static final float FONTE_DE_TITULO = 1.15f;
    private static final float LINHA_CHEIA = 0.85f;
    private static final Pattern NUMERO_DE_PAGINA = Pattern.compile(
            "(?iu)(p[áa]g(ina)?\\.?\\s*)?\\d{1,4}(\\s*(de|/)\\s*\\d{1,4})?|[-–—]\\s*\\d{1,4}\\s*[-–—]");
    private static final Pattern MARCADOR_DE_LISTA = Pattern.compile("^([-•·*▪–]\\s|\\d{1,3}[.)]\\s)");

    private ImportadorPdfContrato() { }

    record Trecho(String texto, boolean negrito) { }

    /** {@code fim}: onde a linha termina na horizontal (linha quebrada chega perto da margem; linha de campo é curta). */
    record Linha(List<Trecho> trechos, float fonte, float y, float fim, boolean inicioDePagina) {
        String texto() {
            StringBuilder s = new StringBuilder();
            trechos.forEach(t -> s.append(t.texto()));
            return s.toString().strip();
        }

        boolean todaNegrito() {
            return trechos.stream().allMatch(t -> t.negrito() || t.texto().isBlank());
        }

        Linha naPagina(boolean inicio) {
            return new Linha(trechos, fonte, y, fim, inicio);
        }
    }

    static ImportarDocxResponse importar(String nomeArquivoOriginal, byte[] bytes) {
        if (bytes == null || bytes.length < 5 || bytes.length > MAX_BYTES
                || !new String(bytes, 0, 5, StandardCharsets.ISO_8859_1).equals("%PDF-")) {
            throw invalido("Não foi possível ler este PDF. Verifique se é um arquivo PDF válido.");
        }
        if (!LENDO.tryAcquire()) {
            throw new PdfOcupadoException("Outro arquivo está sendo lido agora. Tente de novo em instantes.", "PDF_IMPORTACAO_OCUPADA");
        }
        try {
            return ler(nomeArquivoOriginal, bytes);
        } finally {
            LENDO.release();
        }
    }

    private static ImportarDocxResponse ler(String nomeArquivoOriginal, byte[] bytes) {
        List<List<Linha>> paginas;
        try (PDDocument doc = Loader.loadPDF(bytes, "", null, null, MemoryUsageSetting.setupMainMemoryOnly(MEMORIA_MAXIMA).streamCache)) {
            // Qualquer PDF criptografado, inclusive só com senha de dono (o RenderizadorPdfContrato também recusa).
            if (doc.isEncrypted()) {
                throw protegido();
            }
            int total = doc.getNumberOfPages();
            if (total <= 0) {
                throw invalido("Não foi possível ler este PDF. Verifique se é um arquivo PDF válido.");
            }
            if (total > PAGINAS_MAXIMAS) {
                throw new ValidacaoException("Este PDF tem mais de " + PAGINAS_MAXIMAS + " páginas. Envie um contrato de até "
                        + PAGINAS_MAXIMAS + " páginas.", PAGINAS_DEMAIS, List.of());
            }
            Leitor leitor = new Leitor(System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(TEMPO_MAXIMO_MS));
            leitor.writeText(doc, Writer.nullWriter());
            paginas = leitor.paginas;
        } catch (ValidacaoException e) {
            throw e;
        } catch (InvalidPasswordException e) {
            throw protegido();
        } catch (IOException | RuntimeException e) {
            throw invalido("Não foi possível ler este PDF. Verifique se é um arquivo PDF válido.");
        }

        String html = SanitizadorHtmlRico.sanitizar(montarHtml(tirarBordas(paginas)), false);
        if (html.replaceAll("<[^>]*>", "").isBlank()) {
            throw new ValidacaoException("Este PDF é uma imagem (foi digitalizado ou escaneado) e não tem texto para trazer. "
                    + "Use o arquivo Word original ou copie e cole o texto.", SEM_TEXTO, List.of());
        }
        return new ImportarDocxResponse(ImportadorDocx.sugerirNome(nomeArquivoOriginal), html);
    }

    /** Linhas de cada página, com o tamanho da fonte e o negrito de cada palavra. */
    private static final class Leitor extends PDFTextStripper {
        final List<List<Linha>> paginas = new ArrayList<>();
        private final long prazo;
        private List<Linha> pagina = new ArrayList<>();
        private List<Trecho> trechos = new ArrayList<>();
        private float fonte;
        private float y;
        private float fim;
        private boolean ultimoNegrito;
        private int caracteres;
        private int glifos;

        Leitor(long prazo) throws IOException {
            this.prazo = prazo;
            setSortByPosition(true);
        }

        @Override
        protected void processOperator(Operator operador, List<COSBase> operandos) throws IOException {
            if (System.nanoTime() > prazo) {
                throw invalido("Este PDF demorou demais para ser lido. Tente um arquivo menor ou cole o texto.");
            }
            super.processOperator(operador, operandos);
        }

        /** Cada glifo passa por aqui antes de ser guardado: o corte de quantidade e o prazo vêm antes de ocupar a heap. */
        @Override
        protected void processTextPosition(TextPosition texto) {
            if (++glifos > GLIFOS_MAXIMOS) {
                throw invalido("O texto deste PDF passa de 100.000 caracteres, o limite de um modelo de contrato.");
            }
            if (System.nanoTime() > prazo) {
                throw invalido("Este PDF demorou demais para ser lido. Tente um arquivo menor ou cole o texto.");
            }
            super.processTextPosition(texto);
        }

        @Override
        protected void startPage(PDPage page) {
            pagina = new ArrayList<>();
        }

        @Override
        protected void endPage(PDPage page) {
            fecharLinha();
            paginas.add(pagina);
        }

        @Override
        protected void writeString(String texto, List<TextPosition> posicoes) {
            caracteres += texto.length();
            if (caracteres > CARACTERES_MAXIMOS) {
                throw invalido("O texto deste PDF passa de 100.000 caracteres, o limite de um modelo de contrato.");
            }
            for (TextPosition p : posicoes) {
                fonte = Math.max(fonte, p.getFontSizeInPt());
                fim = Math.max(fim, p.getXDirAdj() + p.getWidthDirAdj());
            }
            if (trechos.isEmpty() && !posicoes.isEmpty()) {
                y = posicoes.get(0).getYDirAdj();
            }
            // O espaço desenhado não separa palavras para o PDFBox: a linha pode vir inteira aqui, então o negrito é por letra.
            if (texto.length() != posicoes.size()) {
                long negritos = posicoes.stream().filter(p -> negrito(p.getFont())).count();
                ultimoNegrito = !posicoes.isEmpty() && negritos * 2 > posicoes.size();
                trechos.add(new Trecho(texto, ultimoNegrito));
                return;
            }
            StringBuilder trecho = new StringBuilder();
            for (int i = 0; i < texto.length(); i++) {
                char c = texto.charAt(i);
                boolean forte = Character.isWhitespace(c) ? ultimoNegrito : negrito(posicoes.get(i).getFont());
                if (forte != ultimoNegrito && !trecho.isEmpty()) {
                    trechos.add(new Trecho(trecho.toString(), ultimoNegrito));
                    trecho.setLength(0);
                }
                ultimoNegrito = forte;
                trecho.append(c);
            }
            trechos.add(new Trecho(trecho.toString(), ultimoNegrito));
        }

        @Override
        protected void writeWordSeparator() {
            trechos.add(new Trecho(" ", ultimoNegrito));
        }

        @Override
        protected void writeLineSeparator() {
            fecharLinha();
        }

        private void fecharLinha() {
            Linha linha = new Linha(List.copyOf(trechos), fonte, y, fim, false);
            if (!linha.texto().isEmpty()) {
                pagina.add(linha);
            }
            trechos = new ArrayList<>();
            fonte = 0;
            fim = 0;
        }
    }

    static boolean negrito(PDFont fonte) {
        if (fonte == null) {
            return false;
        }
        // O nome pode vir com o prefixo do subconjunto (ABCDEF+Arial-BoldMT).
        String nome = fonte.getName() == null ? "" : fonte.getName().toLowerCase(Locale.ROOT);
        if (nome.contains("bold") || nome.contains("black") || nome.contains("heavy")) {
            return true;
        }
        PDFontDescriptor d = fonte.getFontDescriptor();
        return d != null && (d.isForceBold() || d.getFontWeight() >= 600);
    }

    /**
     * Tira das 2 primeiras e 2 últimas linhas de cada página o número de página e, com 2 páginas ou mais, a linha que se
     * repete (com os dígitos trocados) em todas as páginas. Devolve as linhas de todas as páginas em sequência.
     */
    static List<Linha> tirarBordas(List<List<Linha>> paginas) {
        Map<String, Integer> repeticoes = new HashMap<>();
        long comTexto = paginas.stream().filter(p -> !p.isEmpty()).count();
        for (List<Linha> p : paginas) {
            Set<String> naPagina = new HashSet<>();
            for (int i = 0; i < p.size(); i++) {
                if (naBorda(i, p.size())) {
                    naPagina.add(chave(p.get(i)));
                }
            }
            naPagina.forEach(k -> repeticoes.merge(k, 1, Integer::sum));
        }
        List<Linha> todas = new ArrayList<>();
        for (List<Linha> p : paginas) {
            boolean primeira = true;
            for (int i = 0; i < p.size(); i++) {
                Linha l = p.get(i);
                if (naBorda(i, p.size()) && (NUMERO_DE_PAGINA.matcher(l.texto()).matches()
                        || (comTexto >= 2 && repeticoes.getOrDefault(chave(l), 0) == comTexto))) {
                    continue;
                }
                todas.add(l.naPagina(primeira));
                primeira = false;
            }
        }
        return todas;
    }

    private static boolean naBorda(int i, int linhas) {
        return i < LINHAS_DA_BORDA || i >= linhas - LINHAS_DA_BORDA;
    }

    private static String chave(Linha l) {
        return l.texto().toLowerCase(Locale.ROOT).replaceAll("\\d+", "#").replaceAll("\\s+", " ");
    }

    /** Junta as linhas em parágrafos e títulos ({@code h2}); o texto sai escapado. */
    static String montarHtml(List<Linha> linhas) {
        if (linhas.isEmpty()) {
            return "";
        }
        float corpo = fonteDoCorpo(linhas);
        float espaco = espacoNormal(linhas);
        float largura = larguraDoTexto(linhas);
        StringBuilder html = new StringBuilder();
        String tag = null;
        Linha anterior = null;
        for (Linha l : linhas) {
            boolean titulo = ehTitulo(l, corpo);
            if (tag != null && junta(anterior, tag, l, titulo, espaco, largura)) {
                html.append(' ').append(conteudo(l, titulo));
            } else {
                if (tag != null) {
                    html.append("</").append(tag).append('>');
                }
                tag = titulo ? "h2" : "p";
                html.append('<').append(tag).append('>').append(conteudo(l, titulo));
            }
            anterior = l;
        }
        return html.append("</").append(tag).append('>').toString();
    }

    private static boolean ehTitulo(Linha l, float corpo) {
        String t = l.texto();
        return t.length() <= TITULO_MAXIMO && !Character.isLowerCase(t.codePointAt(0)) && ",;".indexOf(t.charAt(t.length() - 1)) < 0
                && (l.fonte() >= corpo * FONTE_DE_TITULO || l.todaNegrito());
    }

    /**
     * Linha sem fim de frase seguida de minúscula é o mesmo parágrafo. Seguida de maiúscula, número ou tag, só se a linha
     * anterior quebrou perto da margem (ao menos {@value #LINHA_CHEIA} da largura do texto) e o espaço até a seguinte é o
     * normal (sem linha em branco no meio) ou a seguinte abre a página: assim "Nome: #ALUNO.NOME#" / "CPF: #ALUNO.CPF#" e
     * o bloco de assinatura ficam separados. Título só junta com título (título que quebrou de linha).
     */
    private static boolean junta(Linha anterior, String tag, Linha l, boolean titulo, float espaco, float largura) {
        String a = anterior.texto();
        String t = l.texto();
        if (titulo != "h2".equals(tag) || MARCADOR_DE_LISTA.matcher(t).find() || ".!?;:".indexOf(a.charAt(a.length() - 1)) >= 0) {
            return false;
        }
        if (titulo) {
            return Math.abs(anterior.fonte() - l.fonte()) < 0.5f && !l.inicioDePagina();
        }
        if (Character.isLowerCase(t.codePointAt(0))) {
            return true;
        }
        return anterior.fim() >= largura * LINHA_CHEIA && (l.inicioDePagina()
                || (Math.abs(anterior.fonte() - l.fonte()) < 0.5f && l.y() - anterior.y() <= espaco * 1.3f));
    }

    private static String conteudo(Linha l, boolean titulo) {
        StringBuilder s = new StringBuilder();
        boolean aberto = false;
        for (Trecho t : l.trechos()) {
            boolean forte = !titulo && t.negrito() && !t.texto().isBlank();
            if (forte != aberto && !t.texto().isBlank()) {
                // O espaço entre as palavras fica fora do negrito.
                boolean espacoNoFim = !forte && !s.isEmpty() && s.charAt(s.length() - 1) == ' ';
                if (espacoNoFim) {
                    s.setLength(s.length() - 1);
                }
                s.append(forte ? "<strong>" : espacoNoFim ? "</strong> " : "</strong>");
                aberto = forte;
            }
            s.append(escapar(t.texto()));
        }
        if (aberto) {
            s.append("</strong>");
        }
        return s.toString().strip();
    }

    /** Moda do tamanho de fonte pesada pelo número de caracteres, em meio ponto. */
    private static float fonteDoCorpo(List<Linha> linhas) {
        Map<Float, Integer> peso = new HashMap<>();
        linhas.forEach(l -> peso.merge(Math.round(l.fonte() * 2) / 2f, l.texto().length(), Integer::sum));
        return peso.entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse(12f);
    }

    /** Onde termina uma linha cheia: o percentil 90 do fim das linhas (o máximo seria puxado por uma linha só). */
    private static float larguraDoTexto(List<Linha> linhas) {
        float[] fins = new float[linhas.size()];
        for (int i = 0; i < fins.length; i++) {
            fins[i] = linhas.get(i).fim();
        }
        Arrays.sort(fins);
        return fins[(int) (0.9 * (fins.length - 1))];
    }

    /** Primeiro quartil do espaço vertical entre linhas seguidas da mesma página (o espaço do corpo, sem as linhas em branco). */
    private static float espacoNormal(List<Linha> linhas) {
        List<Float> espacos = new ArrayList<>();
        for (int i = 1; i < linhas.size(); i++) {
            float d = linhas.get(i).y() - linhas.get(i - 1).y();
            if (!linhas.get(i).inicioDePagina() && d > 0) {
                espacos.add(d);
            }
        }
        if (espacos.isEmpty()) {
            return Float.MAX_VALUE;
        }
        espacos.sort(null);
        return espacos.get(espacos.size() / 4);
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static ValidacaoException protegido() {
        return new ValidacaoException("Este PDF está protegido por senha ou contra cópia. Use o arquivo Word original ou "
                + "copie e cole o texto.", PROTEGIDO, List.of());
    }

    static ValidacaoException invalido(String mensagem) {
        return new ValidacaoException(mensagem, INVALIDO,
                List.of(new ApiError.FieldError("arquivo", "Envie um arquivo PDF com texto, de até " + PAGINAS_MAXIMAS + " páginas.")));
    }
}
