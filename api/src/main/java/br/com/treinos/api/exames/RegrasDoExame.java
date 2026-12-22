package br.com.treinos.api.exames;

import br.com.treinos.api.web.Buscas;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Regras puras do exame de sangue. Nada aqui interpreta valor: só normaliza o nome (para juntar o mesmo marcador entre exames),
 * lê o número quando o laudo traz um número (para o gráfico) e reconhece o tipo do arquivo.
 */
public final class RegrasDoExame {

    /** Marcadores por exame e exames por aluno (teto contra abuso; um laudo comum tem de 5 a 60 linhas). */
    public static final int MARCADORES_POR_EXAME = 80;
    public static final int EXAMES_POR_ALUNO = 200;
    /** Arquivos por exame (laudo em várias fotos). */
    public static final int ARQUIVOS_POR_EXAME = 10;
    /** Cada arquivo do laudo (PDF ou JPEG): 10 MiB, o mesmo teto do multipart do servidor para a rota do arquivo. */
    public static final int ARQUIVO_BYTES_MAXIMO = 10 * 1024 * 1024;
    /**
     * Soma dos arquivos que vão juntos à IA. Em base64 cresce um terço e o pedido fica em memória mais de uma vez: 20 MiB cabem no
     * contêiner de 768 MB e nos 32 MB que o provedor aceita por pedido; os 10 arquivos cheios (100 MiB) não.
     */
    public static final long LEITURA_BYTES_MAXIMO = 20L * 1024 * 1024;

    // "13,5", "13.5", "1.234,5" e "-2": só número. "<0,5", "Reagente" e "1/80" não são números e ficam sem ponto no gráfico.
    private static final Pattern COM_MILHAR = Pattern.compile("-?\\d{1,3}(\\.\\d{3})+,\\d+");
    private static final Pattern SIMPLES = Pattern.compile("-?\\d+([.,]\\d+)?");
    // "4.500" pode ser quatro mil e quinhentos ou quatro vírgula cinco: sem decidir pelo laudo, não vira número.
    private static final Pattern PONTO_AMBIGUO = Pattern.compile("-?\\d+\\.\\d{3}");
    private static final int ESCALA = 4;
    private static final BigDecimal LIMITE = new BigDecimal("9999999999");

    private RegrasDoExame() {
    }

    /** Nome sem acento, em minúsculas e com espaços simples. */
    public static String chaveDoNome(String nome) {
        return Buscas.semAcento(nome == null ? "" : nome.strip()).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").strip();
    }

    /** O número do valor, ou {@code null} se o laudo não traz um número puro. Nunca calcula nem arredonda além de 4 casas. */
    public static BigDecimal numero(String valor) {
        if (valor == null) {
            return null;
        }
        String v = valor.strip();
        String limpo;
        if (COM_MILHAR.matcher(v).matches()) {
            limpo = v.replace(".", "").replace(',', '.');
        } else if (SIMPLES.matcher(v).matches() && !PONTO_AMBIGUO.matcher(v).matches()) {
            limpo = v.replace(',', '.');
        } else {
            return null;
        }
        BigDecimal n = new BigDecimal(limpo);
        // Fora do que a coluna guarda (14 dígitos, 4 casas) o valor segue inteiro no texto e só o gráfico o ignora.
        return n.abs().compareTo(LIMITE) >= 0 ? null : n.setScale(ESCALA, RoundingMode.HALF_UP);
    }

    /** {@code PDF} (assinatura {@code %PDF-}) ou {@code JPEG} (assinatura {@code FF D8 FF}); qualquer outra coisa é {@code null}. */
    public static String tipoDoArquivo(byte[] bytes) {
        if (bytes == null || bytes.length < 5) {
            return null;
        }
        if (bytes[0] == '%' && bytes[1] == 'P' && bytes[2] == 'D' && bytes[3] == 'F' && bytes[4] == '-') {
            return "PDF";
        }
        if ((bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xFF) == 0xD8 && (bytes[2] & 0xFF) == 0xFF) {
            return "JPEG";
        }
        return null;
    }

    public static String extensao(String tipo) {
        return "PDF".equals(tipo) ? "pdf" : "jpg";
    }

    public static String contentType(String tipo) {
        return "PDF".equals(tipo) ? "application/pdf" : "image/jpeg";
    }

    /** Texto aparado; vazio vira {@code null}. */
    public static String texto(String texto) {
        if (texto == null) {
            return null;
        }
        String t = texto.strip();
        return t.isEmpty() ? null : t;
    }
}
