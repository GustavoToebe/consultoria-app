package br.com.treinos.api.fotos;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Confere os bytes do vídeo de um exercício antes de ele ir aos alunos: MP4 inteiro, com vídeo, de até 20 s e sem lugar onde caiba
 * localização. A regra é por negação: em vez de procurar as chaves de GPS de cada aparelho, recusa todo bloco de metadados, toda
 * trilha que não seja de vídeo ou som e toda caixa que não faz parte do arquivo que o app gera. Fragmentado também não entra,
 * porque a duração do cabeçalho não vale para ele.
 * Limite: o que um aparelho gravar dentro do próprio vídeo codificado (mensagens SEI do H.264) não é lido; regravar o vídeo tira.
 */
final class Mp4DoExercicio {

    /** 20 s, com folga para o corte, que termina no quadro seguinte. */
    private static final double SEGUNDOS_ACEITOS = 20.5;

    private record Caixa(String tipo, int inicio, int fim) { }

    private final ByteBuffer bytes;
    private double segundos;
    private boolean temVideo;

    private Mp4DoExercicio(byte[] mp4) {
        this.bytes = ByteBuffer.wrap(mp4);
    }

    /** A duração medida, em segundos inteiros (1 a 20). Recusa com {@link SessaoMidiaException}. */
    static int duracaoEmSegundos(byte[] mp4) {
        Mp4DoExercicio leitura = new Mp4DoExercicio(mp4);
        leitura.arquivo();
        return (int) Math.clamp(Math.round(leitura.segundos), 1, 20);
    }

    private void arquivo() {
        List<Caixa> topo = caixas(0, bytes.limit());
        if (topo.isEmpty() || !topo.getFirst().tipo().equals("ftyp") || tamanho(topo.getFirst()) < 4
                || texto(topo.getFirst().inicio()).equals("qt  ")) {
            throw invalido();
        }
        int moovs = 0;
        for (Caixa c : topo.subList(1, topo.size())) {
            switch (c.tipo()) {
                case "moov" -> {
                    moovs++;
                    moov(c);
                }
                case "mdat" -> { }
                case "free", "skip", "wide" -> vazia(c);
                case "moof", "mfra", "sidx", "styp", "ftyp" -> throw invalido();
                default -> throw comMetadados();
            }
        }
        if (moovs != 1 || !temVideo || !(segundos > 0)) {
            throw invalido();
        }
        if (segundos > SEGUNDOS_ACEITOS) {
            throw SessaoMidiaException.videoDeExercicioLongo();
        }
    }

    private void moov(Caixa moov) {
        for (Caixa c : caixas(moov.inicio(), moov.fim())) {
            switch (c.tipo()) {
                case "mvhd" -> duracao(c);
                case "trak" -> trilha(c);
                case "iods" -> { }
                case "mvex" -> throw invalido();
                case "free", "skip" -> vazia(c);
                default -> throw comMetadados();
            }
        }
    }

    private void trilha(Caixa trak) {
        for (Caixa c : caixas(trak.inicio(), trak.fim())) {
            switch (c.tipo()) {
                case "tkhd", "edts", "tref" -> { }
                case "mdia" -> midia(c);
                // Só o nome da trilha, que os geradores escrevem.
                case "udta" -> {
                    if (!caixas(c.inicio(), c.fim()).stream().allMatch(f -> f.tipo().equals("name"))) {
                        throw comMetadados();
                    }
                }
                case "free", "skip" -> vazia(c);
                default -> throw comMetadados();
            }
        }
    }

    private void midia(Caixa mdia) {
        for (Caixa c : caixas(mdia.inicio(), mdia.fim())) {
            switch (c.tipo()) {
                case "mdhd", "elng" -> { }
                case "hdlr" -> {
                    if (tamanho(c) < 12) {
                        throw invalido();
                    }
                    String manipulador = texto(c.inicio() + 8);
                    if (!manipulador.equals("vide") && !manipulador.equals("soun")) {
                        throw comMetadados();
                    }
                    temVideo |= manipulador.equals("vide");
                }
                case "minf" -> tabelas(c);
                case "free", "skip" -> vazia(c);
                default -> throw comMetadados();
            }
        }
    }

    /** Dentro do {@code minf} há muitas caixas de codec: só os blocos de metadados são recusados. */
    private void tabelas(Caixa minf) {
        for (Caixa c : caixas(minf.inicio(), minf.fim())) {
            semMetadados(c);
            if (c.tipo().equals("stbl") || c.tipo().equals("dinf")) {
                caixas(c.inicio(), c.fim()).forEach(this::semMetadados);
            }
        }
    }

    private void semMetadados(Caixa c) {
        if (c.tipo().equals("udta") || c.tipo().equals("meta") || c.tipo().equals("uuid")) {
            throw comMetadados();
        }
        if (c.tipo().equals("free") || c.tipo().equals("skip")) {
            vazia(c);
        }
    }

    private void duracao(Caixa mvhd) {
        int versao = tamanho(mvhd) < 1 ? -1 : bytes.get(mvhd.inicio());
        if (versao == 0 && tamanho(mvhd) >= 20) {
            long escala = semSinal(mvhd.inicio() + 12);
            long duracao = semSinal(mvhd.inicio() + 16);
            segundos = escala == 0 || duracao == 0xFFFF_FFFFL ? 0 : (double) duracao / escala;
        } else if (versao == 1 && tamanho(mvhd) >= 32) {
            long escala = semSinal(mvhd.inicio() + 20);
            long duracao = bytes.getLong(mvhd.inicio() + 24);
            segundos = escala == 0 || duracao < 0 ? 0 : (double) duracao / escala;
        } else {
            throw invalido();
        }
    }

    /** As caixas de um trecho, que precisam preenchê-lo exatamente: tamanho 1 é o de 64 bits e 0 vai até o fim. */
    private List<Caixa> caixas(int de, int ate) {
        List<Caixa> achadas = new ArrayList<>();
        int posicao = de;
        while (posicao < ate) {
            if (ate - posicao < 8) {
                throw invalido();
            }
            long tamanho = semSinal(posicao);
            int cabecalho = 8;
            if (tamanho == 1) {
                if (ate - posicao < 16) {
                    throw invalido();
                }
                tamanho = bytes.getLong(posicao + 8);
                cabecalho = 16;
            } else if (tamanho == 0) {
                tamanho = ate - posicao;
            }
            if (tamanho < cabecalho || tamanho > ate - posicao) {
                throw invalido();
            }
            achadas.add(new Caixa(texto(posicao + 4), posicao + cabecalho, posicao + (int) tamanho));
            posicao += (int) tamanho;
        }
        return achadas;
    }

    /** Espaço reservado tem de estar zerado: um programa que "tira" a localização às vezes só renomeia a caixa. */
    private void vazia(Caixa c) {
        for (int i = c.inicio(); i < c.fim(); i++) {
            if (bytes.get(i) != 0) {
                throw comMetadados();
            }
        }
    }

    private static int tamanho(Caixa c) {
        return c.fim() - c.inicio();
    }

    private long semSinal(int posicao) {
        return Integer.toUnsignedLong(bytes.getInt(posicao));
    }

    private String texto(int posicao) {
        return new String(bytes.array(), posicao, 4, StandardCharsets.ISO_8859_1);
    }

    private static SessaoMidiaException invalido() {
        return SessaoMidiaException.videoDeExercicioInvalido();
    }

    private static SessaoMidiaException comMetadados() {
        return SessaoMidiaException.videoComMetadados();
    }
}
