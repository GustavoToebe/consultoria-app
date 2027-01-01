package br.com.treinos.api.fotos;

import br.com.treinos.api.fotos.ArmazenamentoDeFotos.LinkAssinado;
import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.PedidoDeVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.VideoIniciado;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.OptionalLong;
import java.util.Set;
import java.util.UUID;

/**
 * O vídeo curto que vai direto ao bucket (a API limita o corpo a 1 MiB): os limites, o PUT pré-assinado, a conferência do
 * objeto (tamanho e assinatura {@code ftyp}) e a leitura curta. É a peça comum do vídeo do treino ({@link SessaoMidiaService}, que usa
 * os métodos estáticos com as próprias chaves) e do vídeo da tentativa de campeonato (os de instância, por consultoria e id do vídeo,
 * que o servidor sorteia). O vídeo do exercício, do treinador, tem limites próprios e o arquivo inteiro é conferido
 * ({@link Mp4DoExercicio}) e regravado num nome que nunca teve URL de envio. Tudo que fala com o bucket é HTTP: chame fora de transação.
 */
@Component
public class VideoCurto {

    public static final int BYTES_MAXIMO = 25 * 1024 * 1024;
    public static final int SEGUNDOS_MAXIMO = 30;
    public static final int BYTES_DO_EXERCICIO = 5 * 1024 * 1024;
    public static final int SEGUNDOS_DO_EXERCICIO = 20;
    /** Depois disto, a URL de envio já venceu há muito e a fila apaga o que chegou por ela. */
    public static final Duration PRAZO_DO_ENVIO = Duration.ofMinutes(20);
    static final Set<String> TIPOS = Set.of("video/mp4", "video/quicktime");
    // shortcut: o servidor confere o objeto (tamanho e ftyp) só no confirmar; enquanto a URL vale, dá para regravar outro conteúdo
    // do mesmo tamanho depois do OK. A janela curta limita isso; trocar por cópia para uma chave final no confirmar se virar abuso.
    static final Duration VALIDADE_DO_ENVIO = Duration.ofMinutes(5);
    private static final Duration FOLGA_DO_ENVIO = PRAZO_DO_ENVIO.minus(VALIDADE_DO_ENVIO);
    static final Duration VALIDADE_DA_LEITURA = Duration.ofMinutes(5);
    private static final int BYTES_DA_ASSINATURA = 12;
    private static final Logger LOG = LoggerFactory.getLogger(VideoCurto.class);

    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final FotosProperties fotos;
    private final FotoRemocaoRepositorio remocoes;

    public VideoCurto(ObjectProvider<ArmazenamentoDeFotos> armazenamento, FotosProperties fotos, FotoRemocaoRepositorio remocoes) {
        this.armazenamento = armazenamento;
        this.fotos = fotos;
        this.remocoes = remocoes;
    }

    // ---- campeonato ----

    /** 503 {@code FOTOS_INDISPONIVEIS} com o armazenamento desligado; 422 {@code MIDIA_INVALIDA} fora dos limites. */
    public void exigirEnvio(PedidoDeVideo pedido) {
        bucket();
        exigirDentroDosLimites(pedido);
    }

    public VideoIniciado iniciar(UUID consultoriaId, UUID videoId, PedidoDeVideo pedido) {
        return urlDeEnvio(bucket(), ChaveDeFoto.deCampeonato(consultoriaId, videoId), pedido.contentType(), pedido.tamanho());
    }

    /** Como {@link #conferir(ArmazenamentoDeFotos, String, int)}: {@link SessaoMidiaException} = o envio deve ser descartado. */
    public void conferir(UUID consultoriaId, UUID videoId, int tamanho) {
        conferir(bucket(), ChaveDeFoto.deCampeonato(consultoriaId, videoId), tamanho);
    }

    public LinkDoVideo link(UUID consultoriaId, UUID videoId) {
        return urlDeLeitura(bucket(), ChaveDeFoto.deCampeonato(consultoriaId, videoId));
    }

    /**
     * Manda o vídeo para a fila de remoção, na transação de quem chama (rollback não apaga nada); nulo é ignorado. Enquanto a URL de
     * envio emitida em {@code urlEmitidaEm} puder valer, a remoção fica para depois dela, com folga para o PUT em curso: apagar antes
     * deixaria o arquivo que ainda vai chegar órfão no bucket.
     */
    public void remover(UUID consultoriaId, UUID videoId, Instant urlEmitidaEm) {
        if (videoId == null) {
            return;
        }
        ObjetoDeFoto objeto = new ObjetoDeFoto(consultoriaId, videoId);
        Instant seguro = depoisDoEnvio(urlEmitidaEm);
        if (seguro.isAfter(Instant.now())) {
            remocoes.agendar(objeto, seguro);
        } else {
            remocoes.enfileirar(List.of(objeto));
        }
    }

    /** A partir de quando remover sem deixar órfão: a URL emitida nessa hora já venceu, com folga para o PUT em curso. */
    static Instant depoisDoEnvio(Instant urlEmitidaEm) {
        return urlEmitidaEm.plus(VALIDADE_DO_ENVIO).plus(FOLGA_DO_ENVIO);
    }

    // ---- vídeo do exercício ----

    /** Há armazenamento para enviar e tocar? */
    public boolean disponivel() {
        return fotos.habilitado() && armazenamento.getIfAvailable() != null;
    }

    /** 503 {@code FOTOS_INDISPONIVEIS} com o armazenamento desligado; 422 {@code MIDIA_INVALIDA} fora dos limites. */
    public void exigirEnvioDeExercicio(PedidoDeVideo pedido) {
        bucket();
        if (pedido.tamanho() < 1 || pedido.tamanho() > BYTES_DO_EXERCICIO || pedido.duracaoSegundos() < 1
                || pedido.duracaoSegundos() > SEGUNDOS_DO_EXERCICIO || !"video/mp4".equals(pedido.contentType())) {
            throw SessaoMidiaException.videoDeExercicioForaDosLimites();
        }
    }

    public VideoIniciado iniciarDeExercicio(UUID consultoriaId, UUID envioId, PedidoDeVideo pedido) {
        return urlDeEnvio(bucket(), ChaveDeFoto.deExercicio(consultoriaId, envioId), pedido.contentType(), pedido.tamanho());
    }

    /** O arquivo inteiro, já conferido, e a duração medida nele. */
    @SuppressWarnings("ArrayRecordComponent")
    public record VideoConferido(byte[] bytes, int duracaoSegundos) { }

    /** Como {@link #conferir}, e ainda lê o arquivo (até 5 MB) para a regra de {@link Mp4DoExercicio}. */
    public VideoConferido conferirDeExercicio(UUID consultoriaId, UUID envioId, int tamanho) {
        ArmazenamentoDeFotos bucket = bucket();
        String chave = ChaveDeFoto.deExercicio(consultoriaId, envioId);
        conferir(bucket, chave, tamanho);
        byte[] bytes;
        try {
            bytes = bucket.ler(chave);
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
        // A URL de envio ainda pode valer: o que foi lido agora precisa ter o tamanho conferido acima.
        if (bytes.length != tamanho) {
            throw SessaoMidiaException.naoEnviada();
        }
        return new VideoConferido(bytes, Mp4DoExercicio.duracaoEmSegundos(bytes));
    }

    public void gravarDeExercicio(UUID consultoriaId, UUID videoId, byte[] bytes) {
        ArmazenamentoDeFotos bucket = bucket();
        try {
            bucket.gravar(ChaveDeFoto.deExercicio(consultoriaId, videoId), bytes, "video/mp4");
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
    }

    public LinkDoVideo linkDeExercicio(UUID consultoriaId, UUID videoId) {
        return urlDeLeitura(bucket(), ChaveDeFoto.deExercicio(consultoriaId, videoId));
    }

    /** Apaga já o que veio pela URL de envio; a remoção agendada na fila cobre a falha e o envio que ainda chegar. */
    public void apagarEnvioDeExercicio(UUID consultoriaId, UUID envioId) {
        try {
            bucket().apagar(ChaveDeFoto.deExercicio(consultoriaId, envioId));
        } catch (RuntimeException falha) {
            LOG.warn("Remoção imediata do envio de vídeo falhou ({}); a fila apaga depois.", falha.getClass().getSimpleName());
        }
    }

    /** O arquivo passou a ser de alguém: desmarca a remoção agendada por {@link #remover}, na transação de quem chama. */
    public void manter(UUID consultoriaId, UUID videoId) {
        remocoes.concluir(new ObjetoDeFoto(consultoriaId, videoId));
    }

    private ArmazenamentoDeFotos bucket() {
        ArmazenamentoDeFotos bucket = fotos.habilitado() ? armazenamento.getIfAvailable() : null;
        if (bucket == null) {
            throw FotoException.indisponivel();
        }
        return bucket;
    }

    // ---- comum ----

    static void exigirDentroDosLimites(PedidoDeVideo pedido) {
        if (pedido == null || pedido.tamanho() == null || pedido.duracaoSegundos() == null || pedido.contentType() == null
                || pedido.tamanho() < 1 || pedido.tamanho() > BYTES_MAXIMO || pedido.duracaoSegundos() < 1
                || pedido.duracaoSegundos() > SEGUNDOS_MAXIMO || !TIPOS.contains(pedido.contentType())) {
            throw SessaoMidiaException.videoForaDosLimites();
        }
    }

    /** PUT pré-assinado, com o tipo e o tamanho assinados. */
    static VideoIniciado urlDeEnvio(ArmazenamentoDeFotos bucket, String chave, String contentType, long tamanho) {
        try {
            LinkAssinado link = bucket.urlParaGravar(chave, contentType, tamanho, VALIDADE_DO_ENVIO);
            return new VideoIniciado(link.url(), link.cabecalhos(), link.expiraEm());
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
    }

    /**
     * Confere o objeto no bucket: existe, tem o tamanho declarado e começa com a assinatura {@code ftyp} de mp4/mov. Objeto ausente ou
     * de outro tamanho = 409 {@code MIDIA_NAO_ENVIADA}; sem {@code ftyp} = 422 {@code MIDIA_INVALIDA} (nos dois quem chama descarta o
     * envio). Armazenamento fora do ar é {@link FotoException} e o envio fica.
     */
    static void conferir(ArmazenamentoDeFotos bucket, String chave, int tamanho) {
        OptionalLong noBucket;
        byte[] inicio;
        try {
            noBucket = bucket.tamanhoDoObjeto(chave);
            inicio = noBucket.isPresent() && noBucket.getAsLong() == tamanho
                    ? bucket.lerInicio(chave, BYTES_DA_ASSINATURA) : new byte[0];
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
        if (noBucket.isEmpty() || noBucket.getAsLong() != tamanho) {
            throw SessaoMidiaException.naoEnviada();
        }
        if (!temAssinaturaFtyp(inicio)) {
            throw SessaoMidiaException.arquivoDeVideoInvalido();
        }
    }

    /** Em mp4 e mov o tipo do primeiro "box" ({@code ftyp}) fica nos bytes 4 a 7. */
    static boolean temAssinaturaFtyp(byte[] inicio) {
        return inicio.length >= 8 && inicio[4] == 'f' && inicio[5] == 't' && inicio[6] == 'y' && inicio[7] == 'p';
    }

    /** Endereço temporário de leitura; nunca em log nem em cache. */
    static LinkDoVideo urlDeLeitura(ArmazenamentoDeFotos bucket, String chave) {
        try {
            LinkAssinado link = bucket.urlParaLer(chave, VALIDADE_DA_LEITURA);
            return new LinkDoVideo(link.url(), link.expiraEm());
        } catch (RuntimeException falha) {
            throw FotoException.falhaNoArmazenamento();
        }
    }
}
