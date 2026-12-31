package br.com.treinos.api.fotos;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;

/** MP4 mínimo montado à mão (só caixas, sem imagem nenhuma): o bastante para a conferência do vídeo do exercício. */
public final class Mp4DeTeste {

    private Mp4DeTeste() {
    }

    public static byte[] caixa(String tipo, byte[]... conteudo) {
        byte[] corpo = juntar(conteudo);
        return juntar(u32(corpo.length + 8), tipo.getBytes(StandardCharsets.ISO_8859_1), corpo);
    }

    public static byte[] juntar(byte[]... partes) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        for (byte[] parte : partes) {
            saida.writeBytes(parte);
        }
        return saida.toByteArray();
    }

    public static byte[] u32(long valor) {
        return ByteBuffer.allocate(4).putInt((int) valor).array();
    }

    public static byte[] ascii(String texto) {
        return texto.getBytes(StandardCharsets.ISO_8859_1);
    }

    public static byte[] ftyp(String marca) {
        return caixa("ftyp", ascii(marca), u32(0), ascii("isom"));
    }

    /** {@code mvhd} versão 0 com 1000 unidades por segundo. */
    public static byte[] mvhd(long milissegundos) {
        return caixa("mvhd", u32(0), u32(0), u32(0), u32(1000), u32(milissegundos), new byte[80]);
    }

    public static byte[] trilha(String manipulador, byte[]... extras) {
        byte[] hdlr = caixa("hdlr", u32(0), u32(0), ascii(manipulador), new byte[13]);
        byte[] mdia = caixa("mdia", caixa("mdhd", new byte[24]), hdlr, caixa("minf", caixa("stbl")));
        return caixa("trak", juntar(caixa("tkhd", new byte[84]), mdia, juntar(extras)));
    }

    /** O que o app manda: {@code ftyp}, {@code moov} (só vídeo) e {@code mdat}, completado com zeros até {@code tamanho}. */
    public static byte[] video(int tamanho, long milissegundos) {
        byte[] antes = juntar(ftyp("isom"), caixa("moov", mvhd(milissegundos), trilha("vide")));
        return juntar(antes, caixa("mdat", new byte[tamanho - antes.length - 8]));
    }

    /** Como {@link #video}, mas com a localização onde o Android a grava ({@code moov/udta/©xyz}). */
    public static byte[] videoComLocalizacao(int tamanho) {
        byte[] gps = caixa("udta", caixa("\u00a9xyz", ascii("+00.0000+000.0000/")));
        byte[] antes = juntar(ftyp("isom"), caixa("moov", mvhd(4_000), trilha("vide"), gps));
        return juntar(antes, caixa("mdat", new byte[tamanho - antes.length - 8]));
    }
}
