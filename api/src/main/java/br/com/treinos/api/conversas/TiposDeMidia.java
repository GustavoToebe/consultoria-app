package br.com.treinos.api.conversas;

import br.com.treinos.api.fotos.JpegSemMetadados;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Os tipos e tamanhos da Cloud API da Meta ("Supported media types", conferido em 30/12/2026), a conferência do começo do arquivo
 * e a retirada dos metadados de imagem. shortcut: vídeo, áudio e documento vão como vieram (tirar os metadados deles pede
 * biblioteca); trocar quando houver uma.
 */
final class TiposDeMidia {

    private static final long MB = 1024 * 1024;
    /** A Meta aceita documento de até 100 MB; a API guarda o arquivo inteiro na memória ao conferir, então para antes. */
    static final long LIMITE_DO_DOCUMENTO = 25 * MB;
    static final long LIMITE_DE_RECEBIMENTO = 25 * MB;

    /** {@code limite}: o da Meta para enviar. */
    record Aceito(ConversasDtos.Tipo tipo, long limite, String extensao) {
    }

    private static final Map<String, Aceito> ACEITOS = Map.ofEntries(
            Map.entry("image/jpeg", imagem("jpg")), Map.entry("image/png", imagem("png")),
            Map.entry("video/mp4", video("mp4")), Map.entry("video/3gpp", video("3gp")),
            Map.entry("audio/aac", audio("aac")), Map.entry("audio/amr", audio("amr")), Map.entry("audio/mpeg", audio("mp3")),
            Map.entry("audio/mp4", audio("m4a")), Map.entry("audio/ogg", audio("ogg")),
            Map.entry("application/pdf", documento("pdf")), Map.entry("text/plain", documento("txt")),
            Map.entry("application/msword", documento("doc")), Map.entry("application/vnd.ms-excel", documento("xls")),
            Map.entry("application/vnd.ms-powerpoint", documento("ppt")),
            Map.entry("application/vnd.openxmlformats-officedocument.wordprocessingml.document", documento("docx")),
            Map.entry("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", documento("xlsx")),
            Map.entry("application/vnd.openxmlformats-officedocument.presentationml.presentation", documento("pptx")));

    /** Só chega (figurinha e foto do contato): não se envia por aqui. */
    private static final String WEBP = "image/webp";
    private static final Set<String> BLOCOS_DO_PNG = Set.of("IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT",
            "bKGD", "pHYs");

    private TiposDeMidia() {
    }

    private static Aceito imagem(String extensao) {
        return new Aceito(ConversasDtos.Tipo.IMAGEM, 5 * MB, extensao);
    }

    private static Aceito video(String extensao) {
        return new Aceito(ConversasDtos.Tipo.VIDEO, 16 * MB, extensao);
    }

    private static Aceito audio(String extensao) {
        return new Aceito(ConversasDtos.Tipo.AUDIO, 16 * MB, extensao);
    }

    private static Aceito documento(String extensao) {
        return new Aceito(ConversasDtos.Tipo.DOCUMENTO, LIMITE_DO_DOCUMENTO, extensao);
    }

    /** Sem parâmetros ("audio/ogg; codecs=opus" vira "audio/ogg") e em minúsculas. */
    static String limpo(String mime) {
        int fim = mime.indexOf(';');
        return (fim < 0 ? mime : mime.substring(0, fim)).strip().toLowerCase(Locale.ROOT);
    }

    /** Nulo = não se envia. */
    static Aceito paraEnviar(String mimeLimpo) {
        return ACEITOS.get(mimeLimpo);
    }

    static boolean guardaRecebido(String mimeLimpo) {
        return ACEITOS.containsKey(mimeLimpo) || WEBP.equals(mimeLimpo);
    }

    static String extensao(String mimeLimpo) {
        Aceito a = ACEITOS.get(mimeLimpo);
        return a != null ? a.extensao() : "webp";
    }

    /**
     * O arquivo como vai ser guardado: confere que começa como o tipo diz e tira os metadados da imagem (GPS, data, aparelho).
     *
     * @throws IllegalArgumentException não é do tipo (a mensagem não repete nada do arquivo)
     */
    static byte[] conferir(String mimeLimpo, byte[] b) {
        boolean confere = switch (mimeLimpo) {
            case "image/jpeg" -> comeca(b, 0, 0xFF, 0xD8, 0xFF);
            case "image/png" -> comeca(b, 0, 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A);
            case WEBP -> comeca(b, 0, "RIFF") && comeca(b, 8, "WEBP");
            case "video/mp4", "video/3gpp", "audio/mp4" -> comeca(b, 4, "ftyp");
            case "audio/aac" -> comeca(b, 0, 0xFF, 0xF1) || comeca(b, 0, 0xFF, 0xF9) || comeca(b, 0, "ID3");
            case "audio/mpeg" -> comeca(b, 0, "ID3") || (b.length > 1 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xE0) == 0xE0);
            case "audio/amr" -> comeca(b, 0, "#!AMR");
            case "audio/ogg" -> comeca(b, 0, "OggS");
            case "application/pdf" -> comeca(b, 0, "%PDF");
            case "application/msword", "application/vnd.ms-excel", "application/vnd.ms-powerpoint" -> comeca(b, 0, 0xD0, 0xCF, 0x11, 0xE0);
            case "text/plain" -> b.length > 0 && semByteZero(b);
            default -> ACEITOS.containsKey(mimeLimpo) && comeca(b, 0, 'P', 'K', 3, 4);
        };
        if (!confere) {
            throw new IllegalArgumentException("o arquivo não é do tipo informado");
        }
        return switch (mimeLimpo) {
            case "image/jpeg" -> JpegSemMetadados.limpar(b, 0xFFFF);
            case "image/png" -> pngSemMetadados(b);
            case WEBP -> webpSemMetadados(b);
            default -> b;
        };
    }

    /**
     * O que sai pelo app: o de {@link #conferir} e, no Ogg, só voz em OPUS mono (a Meta recusa o resto, e ele vai como mensagem de
     * voz). O que chega não passa por aqui: o que a própria Meta entregou se guarda como veio.
     */
    static byte[] conferirEnvio(String mimeLimpo, byte[] b) {
        if ("audio/ogg".equals(mimeLimpo) && !oggOpusMono(b)) {
            throw new IllegalArgumentException("o áudio não é OPUS mono");
        }
        return conferir(mimeLimpo, b);
    }

    /** A primeira página traz só o cabeçalho "OpusHead" (RFC 7845), com a quantidade de canais no décimo byte. */
    private static boolean oggOpusMono(byte[] b) {
        if (b.length < 27 || !comeca(b, 0, "OggS")) {
            return false;
        }
        int cabecalho = 27 + (b[26] & 0xFF);
        return comeca(b, cabecalho, "OpusHead") && b.length > cabecalho + 9 && b[cabecalho + 9] == 1;
    }

    private static byte[] pngSemMetadados(byte[] b) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream(b.length);
        saida.write(b, 0, 8);
        int pos = 8;
        while (pos + 12 <= b.length) {
            int tamanho = inteiro(b, pos, false);
            if (tamanho < 0 || tamanho > b.length - pos - 12) {
                break;
            }
            String nome = new String(b, pos + 4, 4, StandardCharsets.US_ASCII);
            if (BLOCOS_DO_PNG.contains(nome)) {
                saida.write(b, pos, tamanho + 12);
            }
            if ("IEND".equals(nome)) {
                return saida.toByteArray();
            }
            pos += tamanho + 12;
        }
        throw new IllegalArgumentException("PNG truncado");
    }

    private static byte[] webpSemMetadados(byte[] b) {
        ByteArrayOutputStream blocos = new ByteArrayOutputStream(b.length);
        int pos = 12;
        while (pos + 8 <= b.length) {
            int tamanho = inteiro(b, pos + 4, true);
            if (tamanho < 0 || tamanho > b.length - pos - 8) {
                throw new IllegalArgumentException("WebP truncado");
            }
            String nome = new String(b, pos, 4, StandardCharsets.US_ASCII);
            int total = Math.min(8 + tamanho + (tamanho & 1), b.length - pos);
            if (!"EXIF".equals(nome) && !"XMP ".equals(nome)) {
                byte[] bloco = Arrays.copyOfRange(b, pos, pos + total);
                if ("VP8X".equals(nome) && bloco.length > 8) {
                    bloco[8] &= ~0x0C; // as marcas de "tem EXIF" e "tem XMP"
                }
                blocos.writeBytes(bloco);
            }
            pos += total;
        }
        ByteArrayOutputStream saida = new ByteArrayOutputStream(blocos.size() + 12);
        saida.writeBytes("RIFF".getBytes(StandardCharsets.US_ASCII));
        int riff = blocos.size() + 4;
        for (int i = 0; i < 32; i += 8) {
            saida.write(riff >>> i);
        }
        saida.writeBytes("WEBP".getBytes(StandardCharsets.US_ASCII));
        saida.writeBytes(blocos.toByteArray());
        return saida.toByteArray();
    }

    private static int inteiro(byte[] b, int pos, boolean menorPrimeiro) {
        int v = 0;
        for (int i = 0; i < 4; i++) {
            v = (v << 8) | (b[pos + (menorPrimeiro ? 3 - i : i)] & 0xFF);
        }
        return v;
    }

    private static boolean semByteZero(byte[] b) {
        for (byte c : b) {
            if (c == 0) {
                return false;
            }
        }
        return true;
    }

    private static boolean comeca(byte[] b, int de, String ascii) {
        byte[] p = ascii.getBytes(StandardCharsets.US_ASCII);
        return b.length >= de + p.length && Arrays.equals(b, de, de + p.length, p, 0, p.length);
    }

    private static boolean comeca(byte[] b, int de, int... esperados) {
        if (b.length < de + esperados.length) {
            return false;
        }
        for (int i = 0; i < esperados.length; i++) {
            if ((b[de + i] & 0xFF) != esperados[i]) {
                return false;
            }
        }
        return true;
    }
}
