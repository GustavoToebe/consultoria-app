package br.com.treinos.api.arte;

import br.com.treinos.api.web.ValidacaoException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * Foto pronta para entrar numa {@link Arte}: decodificada uma vez, no tamanho que os lugares pedem, e já girada. Só memória:
 * nenhum arquivo temporário.
 */
public final class FotoDaArte {

    /** Zoom, centro e giro já validados ({@link EnquadramentoDaFoto}). */
    public record Enquadramento(double zoom, double centroX, double centroY, int rotacao) {
        boolean deitada() {
            return rotacao == 90 || rotacao == 270;
        }
    }

    private static final int LARGURA_DA_MINIATURA_DO_DESFOQUE = 24;

    private final BufferedImage imagem;
    private final int largura;
    private final int altura;
    private final Enquadramento enquadramento;

    private FotoDaArte(BufferedImage imagem, int largura, int altura, Enquadramento enquadramento) {
        this.imagem = imagem;
        this.largura = largura;
        this.altura = altura;
        this.enquadramento = enquadramento;
    }

    /**
     * @param lugares       todos os lugares em que a foto vai sair (um por formato): a decodificação serve a todos
     * @param enquadramento {@code null} = cobre o lugar pelo meio, sem giro
     */
    public static FotoDaArte preparar(byte[] bytes, List<Retangulo> lugares, Enquadramento enquadramento) {
        Decodificada d = decodificarComTamanho(bytes, lugares.stream().map(l -> alvo(l, enquadramento)).toList());
        return new FotoDaArte(enquadramento == null ? d.imagem() : girar(d.imagem(), enquadramento.rotacao()),
                d.largura(), d.altura(), enquadramento);
    }

    /**
     * Com enquadramento, o lugar cresce com o zoom (a janela na foto encolhe na mesma proporção) e, com a foto deitada, largura
     * e altura trocam, porque a subamostragem olha a foto antes do giro.
     */
    private static Alvo alvo(Retangulo lugar, Enquadramento e) {
        if (e == null) {
            return new Alvo(lugar.largura(), lugar.altura());
        }
        int largura = (int) Math.ceil(lugar.largura() * e.zoom());
        int altura = (int) Math.ceil(lugar.altura() * e.zoom());
        return e.deitada() ? new Alvo(altura, largura) : new Alvo(largura, altura);
    }

    /** A foto no tamanho do lugar. */
    BufferedImage noLugar(int larguraDoLugar, int alturaDoLugar) {
        return enquadramento == null ? recorte(imagem, larguraDoLugar, alturaDoLugar) : enquadrar(larguraDoLugar, alturaDoLugar);
    }

    /**
     * A foto cobrindo o lugar pelo meio, desfocada: reduzida de metade em metade até uma miniatura e ampliada dobrando. Sem
     * filtro de convolução, que deixa a borda sem tratar. A amplitude é a do {@code DESFOQUE_DA_ARTE} do app.
     */
    BufferedImage desfocada(int larguraDoLugar, int alturaDoLugar) {
        BufferedImage atual = recorte(imagem, larguraDoLugar, alturaDoLugar);
        while (atual.getWidth() > LARGURA_DA_MINIATURA_DO_DESFOQUE) {
            atual = escalar(atual, atual.getWidth() / 2, Math.max(1, atual.getHeight() / 2));
        }
        while (atual.getWidth() * 2 < larguraDoLugar) {
            atual = escalar(atual, atual.getWidth() * 2, atual.getHeight() * 2);
        }
        return escalar(atual, larguraDoLugar, alturaDoLugar);
    }

    private static BufferedImage escalar(BufferedImage origem, int largura, int altura) {
        BufferedImage saida = new BufferedImage(largura, altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(origem, 0, 0, largura, altura, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    /** Tamanho em que a foto vai aparecer na imagem final. */
    public record Alvo(int largura, int altura) {
    }

    /**
     * Decodifica uma vez, já reduzida: se a foto é muito maior do que o maior lugar que ela vai ocupar, o leitor pula
     * linhas e colunas inteiras (subamostragem) e o bitmap grande nem chega a existir. O fator é inteiro e nunca passa de
     * quantas vezes a foto excede o lugar, então o recorte que cobre o lugar continua com pelo menos o tamanho dele e o
     * {@code recorte} só reduz o que sobra (menos de 2x). Sem alvos (a logo), decodifica inteira. Lê de um fluxo em
     * memória: nenhum arquivo temporário.
     */
    public static BufferedImage decodificar(byte[] bytes, List<Alvo> alvos) {
        return decodificarComTamanho(bytes, alvos).imagem();
    }

    /** Largura e altura pelo cabeçalho, sem decodificar os pixels: para recusar a imagem enorme antes. */
    public static Alvo dimensoes(byte[] bytes) {
        try (ImageInputStream entrada = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            ImageReader leitor = ImageIO.getImageReaders(entrada).next();
            try {
                leitor.setInput(entrada, true, true);
                return new Alvo(leitor.getWidth(0), leitor.getHeight(0));
            } finally {
                leitor.dispose();
            }
        } catch (IOException | RuntimeException e) {
            throw imagemInvalida();
        }
    }

    /** A imagem decodificada (talvez reduzida) e as dimensões do arquivo, que o enquadramento usa. */
    private record Decodificada(BufferedImage imagem, int largura, int altura) {
    }

    private static Decodificada decodificarComTamanho(byte[] bytes, List<Alvo> alvos) {
        try (ImageInputStream entrada = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> leitores = ImageIO.getImageReaders(entrada);
            if (!leitores.hasNext()) {
                throw imagemInvalida();
            }
            ImageReader leitor = leitores.next();
            try {
                leitor.setInput(entrada, true, true);
                ImageReadParam parametros = leitor.getDefaultReadParam();
                int largura = leitor.getWidth(0);
                int altura = leitor.getHeight(0);
                int passo = passoDeSubamostragem(largura, altura, alvos);
                if (passo > 1) {
                    parametros.setSourceSubsampling(passo, passo, 0, 0);
                }
                BufferedImage imagem = leitor.read(0, parametros);
                if (imagem == null) {
                    throw imagemInvalida();
                }
                return new Decodificada(imagem, largura, altura);
            } finally {
                leitor.dispose();
            }
        } catch (ValidacaoException e) {
            throw e;
        } catch (IOException | RuntimeException e) {
            throw imagemInvalida();
        }
    }

    /** O JPEG com o lado maior até {@code ladoMaximo}, sem metadados: o tamanho que vai ao assistente de IA. */
    public static byte[] reduzida(byte[] jpeg, int ladoMaximo) {
        // o alvo tem a proporção da foto, para o passo sair do lado maior: passo 1 só abaixo de 2x o lado, e uma foto estreita
        // e alta não é decodificada inteira
        Alvo tamanho = dimensoes(jpeg);
        double proporcao = ladoMaximo / (double) Math.max(tamanho.largura(), tamanho.altura());
        BufferedImage origem = decodificar(jpeg, List.of(new Alvo((int) Math.round(tamanho.largura() * proporcao),
                (int) Math.round(tamanho.altura() * proporcao))));
        double escala = Math.min(1, ladoMaximo / (double) Math.max(origem.getWidth(), origem.getHeight()));
        BufferedImage saida = new BufferedImage(Math.max(1, (int) Math.round(origem.getWidth() * escala)),
                Math.max(1, (int) Math.round(origem.getHeight() * escala)), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(origem, 0, 0, saida.getWidth(), saida.getHeight(), null);
        } finally {
            g.dispose();
        }
        return RenderizadorDeArte.comprimir(saida);
    }

    /** Quantas vezes a foto excede o menor lugar necessário (cobrir o lugar), arredondado para baixo; no mínimo 1. */
    static int passoDeSubamostragem(int largura, int altura, List<Alvo> alvos) {
        double menor = Double.MAX_VALUE;
        for (Alvo alvo : alvos) {
            if (alvo.largura() > 0 && alvo.altura() > 0) {
                menor = Math.min(menor, Math.min(largura / (double) alvo.largura(), altura / (double) alvo.altura()));
            }
        }
        return menor == Double.MAX_VALUE ? 1 : (int) Math.max(1, Math.floor(menor));
    }

    static ValidacaoException imagemInvalida() {
        return new ValidacaoException("Não foi possível montar a imagem.", "IMAGEM_INVALIDA", List.of());
    }

    /** Recorte central que cobre o lugar, já no tamanho dele. */
    private static BufferedImage recorte(BufferedImage origem, int destinoLargura, int destinoAltura) {
        int largura = origem.getWidth();
        int altura = origem.getHeight();
        double alvo = destinoLargura / (double) destinoAltura;
        int recorteLargura;
        int recorteAltura;
        int x;
        int y;
        if (largura / (double) altura > alvo) {
            recorteAltura = altura;
            recorteLargura = Math.max(1, (int) Math.round(altura * alvo));
            x = (largura - recorteLargura) / 2;
            y = 0;
        } else {
            recorteLargura = largura;
            recorteAltura = Math.max(1, (int) Math.round(largura / alvo));
            x = 0;
            y = Math.max(0, (altura - recorteAltura) / 2);
        }
        BufferedImage saida = new BufferedImage(destinoLargura, destinoAltura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.drawImage(origem, 0, 0, destinoLargura, destinoAltura, x, y, x + recorteLargura, y + recorteAltura, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    /**
     * A janela do ajuste ({@link EnquadramentoDaFoto}) escalada para o lugar, com preto onde a foto não chega. Desenha num
     * quadro do tamanho do lugar, para nada vazar no espaço entre as fotos nem na vizinha.
     */
    private BufferedImage enquadrar(int destinoLargura, int destinoAltura) {
        Enquadramento a = enquadramento;
        EnquadramentoDaFoto.Resultado r = EnquadramentoDaFoto.calcular(largura, altura, destinoLargura,
                destinoAltura, a.zoom(), a.centroX(), a.centroY(), a.rotacao());
        BufferedImage saida = new BufferedImage(destinoLargura, destinoAltura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setColor(Color.BLACK);
            g.fillRect(0, 0, destinoLargura, destinoAltura);
            AffineTransform t = AffineTransform.getScaleInstance(r.escala(), r.escala());
            t.translate(-r.x(), -r.y());
            // A imagem pode ter vindo subamostrada: volta para px da foto girada antes da janela.
            t.scale(r.larguraGirada() / imagem.getWidth(), r.alturaGirada() / imagem.getHeight());
            g.drawImage(imagem, t, null);
        } finally {
            g.dispose();
        }
        return saida;
    }

    /** Giro horário em ângulo reto, por vizinho mais próximo: cada pixel só muda de lugar. */
    static BufferedImage girar(BufferedImage origem, int rotacao) {
        if (rotacao == 0) {
            return origem;
        }
        int largura = origem.getWidth();
        int altura = origem.getHeight();
        AffineTransform t = switch (rotacao) {
            case 90 -> AffineTransform.getTranslateInstance(altura, 0);
            case 180 -> AffineTransform.getTranslateInstance(largura, altura);
            case 270 -> AffineTransform.getTranslateInstance(0, largura);
            default -> throw new IllegalArgumentException("rotação fora de 0, 90, 180 e 270");
        };
        t.quadrantRotate(rotacao / 90);
        boolean deitada = rotacao != 180;
        BufferedImage saida = new BufferedImage(deitada ? altura : largura, deitada ? largura : altura, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = saida.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            g.drawImage(origem, t, null);
        } finally {
            g.dispose();
        }
        return saida;
    }
}
