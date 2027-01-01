package br.com.treinos.api.fotos;

import org.junit.jupiter.api.Test;

import static br.com.treinos.api.fotos.Mp4DeTeste.ascii;
import static br.com.treinos.api.fotos.Mp4DeTeste.caixa;
import static br.com.treinos.api.fotos.Mp4DeTeste.ftyp;
import static br.com.treinos.api.fotos.Mp4DeTeste.juntar;
import static br.com.treinos.api.fotos.Mp4DeTeste.mvhd;
import static br.com.treinos.api.fotos.Mp4DeTeste.trilha;
import static br.com.treinos.api.fotos.Mp4DeTeste.u32;
import static br.com.treinos.api.fotos.Mp4DeTeste.video;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class Mp4DoExercicioTest {

    private static final byte[] GPS = ascii("+00.0000+000.0000/");

    private static byte[] arquivo(byte[]... doMoov) {
        return juntar(ftyp("isom"), caixa("moov", juntar(doMoov)), caixa("mdat", new byte[32]));
    }

    private static void recusa(byte[] mp4, String codigo) {
        assertThatThrownBy(() -> Mp4DoExercicio.duracaoEmSegundos(mp4)).isInstanceOfSatisfying(SessaoMidiaException.class,
                e -> assertThat(e.getCodigo()).isEqualTo(codigo));
    }

    private static void comMetadados(byte[] mp4) {
        recusa(mp4, "VIDEO_COM_METADADOS");
    }

    private static void invalido(byte[] mp4) {
        recusa(mp4, "MIDIA_INVALIDA");
    }

    @Test
    void aceitaVideoLimpoEMedeADuracao() {
        assertThat(Mp4DoExercicio.duracaoEmSegundos(video(2_000, 4_000))).isEqualTo(4);
        // Meio segundo arredonda para cima, nunca abaixo de 1.
        assertThat(Mp4DoExercicio.duracaoEmSegundos(video(2_000, 100))).isEqualTo(1);
        // O corte em 20 s termina no quadro: até 20,5 s passa e fica gravado como 20.
        assertThat(Mp4DoExercicio.duracaoEmSegundos(video(2_000, 20_500))).isEqualTo(20);
        // O que o app pode mandar a mais: som, nome de trilha, espaço zerado e moov no fim.
        byte[] nome = caixa("udta", caixa("name", ascii("Video")));
        assertThat(Mp4DoExercicio.duracaoEmSegundos(juntar(ftyp("mp42"), caixa("free", new byte[16]),
                caixa("mdat", new byte[64]), caixa("moov", mvhd(2_000), trilha("vide", nome), trilha("soun"))))).isEqualTo(2);
    }

    @Test
    void aceitaDuracaoDaVersaoLongaDoCabecalho() {
        byte[] longo = caixa("mvhd", u32(0x01000000L), new byte[16], u32(1000), u32(0), u32(5_000), new byte[80]);
        assertThat(Mp4DoExercicio.duracaoEmSegundos(arquivo(longo, trilha("vide")))).isEqualTo(5);
    }

    /**
     * Arquivos de verdade, de uma cor só: o primeiro saiu do ffmpeg com uma localização fictícia e o segundo é ele regravado pelo
     * Mediabunny 1.66.8 com {@code tags: {}}, como o app faz.
     */
    @Test
    void recusaOArquivoComLocalizacaoEAceitaOMesmoRegravadoPeloApp() throws Exception {
        comMetadados(recurso("com-localizacao.mp4"));
        assertThat(Mp4DoExercicio.duracaoEmSegundos(recurso("regravado-pelo-mediabunny.mp4"))).isEqualTo(4);
    }

    private static byte[] recurso(String nome) throws Exception {
        try (var entrada = Mp4DoExercicioTest.class.getResourceAsStream("/video-do-exercicio/" + nome)) {
            return entrada.readAllBytes();
        }
    }

    @Test
    void recusaLocalizacaoOndeOsAparelhosAGravam() {
        // Android e QuickTime: moov/udta/©xyz. 3GPP: loci.
        comMetadados(arquivo(mvhd(4_000), trilha("vide"), caixa("udta", caixa("\u00a9xyz", GPS))));
        comMetadados(arquivo(mvhd(4_000), trilha("vide"), caixa("udta", caixa("loci", GPS))));
        // iPhone: moov/meta com com.apple.quicktime.location.ISO6709.
        comMetadados(arquivo(mvhd(4_000), trilha("vide"),
                caixa("meta", ascii("com.apple.quicktime.location.ISO6709"), GPS)));
        // Dentro da trilha, do mdia, do minf e do stbl.
        comMetadados(arquivo(mvhd(4_000), trilha("vide", caixa("udta", caixa("\u00a9xyz", GPS)))));
        comMetadados(arquivo(mvhd(4_000), trilha("vide", caixa("meta", GPS))));
        comMetadados(arquivo(mvhd(4_000), caixa("trak", caixa("mdia",
                caixa("hdlr", u32(0), u32(0), ascii("vide"), new byte[13]), caixa("minf", caixa("stbl", caixa("uuid", GPS)))))));
        // XMP e blocos de fabricante no topo; caixa desconhecida no moov; sobra escondida num free.
        comMetadados(juntar(video(2_000, 4_000), caixa("uuid", GPS)));
        comMetadados(juntar(video(2_000, 4_000), caixa("udta", GPS)));
        comMetadados(arquivo(mvhd(4_000), trilha("vide"), caixa("smta", GPS)));
        comMetadados(juntar(video(2_000, 4_000), caixa("free", GPS)));
        // Trilha de dados (GPS por quadro de câmeras e celulares).
        comMetadados(arquivo(mvhd(4_000), trilha("vide"), trilha("meta")));
    }

    @Test
    void recusaDuracaoFragmentadoEArquivoQuebrado() {
        invalido(video(2_000, 20_501));
        invalido(video(2_000, 0));
        // Fragmentado: a duração do cabeçalho não diz o tamanho do vídeo.
        invalido(arquivo(mvhd(4_000), trilha("vide"), caixa("mvex")));
        invalido(juntar(video(2_000, 4_000), caixa("moof", new byte[8])));
        invalido(arquivo(mvhd(4_000), trilha("soun")));
        invalido(arquivo(trilha("vide")));
        invalido(juntar(ftyp("qt  "), caixa("moov", mvhd(4_000), trilha("vide"))));
        invalido(juntar(ftyp("isom"), caixa("mdat", new byte[32])));
        invalido(juntar(caixa("moov", mvhd(4_000), trilha("vide")), ftyp("isom")));
        invalido(new byte[64]);
        invalido(ascii("isto não é um vídeo"));
        // Tamanho de caixa que passa do fim, menor que o cabeçalho, e sobra depois da última caixa.
        invalido(juntar(video(2_000, 4_000), u32(500), ascii("free")));
        invalido(juntar(video(2_000, 4_000), u32(4), ascii("free")));
        invalido(juntar(video(2_000, 4_000), new byte[3]));
        invalido(juntar(video(2_000, 4_000), u32(1), ascii("free")));
    }
}
