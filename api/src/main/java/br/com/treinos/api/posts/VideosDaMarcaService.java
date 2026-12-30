package br.com.treinos.api.posts;

import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.consultoria.RedesSociais;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.MuitasRequisicoesException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.awt.image.BufferedImage;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * "Com a sua marca": o vídeo e o papel de parede animado, montados a partir das bases da Central com o estilo escolhido e a marca
 * da consultoria da sessão. O pedido entra na {@link FilaDeVideos}; o contêiner de vídeo o atende. Sem a pasta configurada, sem
 * integração, sem bucket ou sem base, a lista é vazia.
 */
@Service
public class VideosDaMarcaService {

    static final int NA_FILA_POR_CONSULTORIA = 3;
    private static final String PAPEL = "PAPEL_DE_PAREDE";
    private static final String NAO_ENCONTRADO = "Vídeo não encontrado.";

    /** {@code modelo} nulo = papel de parede, que não tem estilo. */
    public record Versao(ArteDaLogo.Modelo modelo, FilaDeVideos.Situacao situacao) {
    }

    /** {@code id}, {@code capa} e legenda são os do material ({@code /posts/materiais/{id}/capa}). */
    public record VideoResponse(UUID id, String titulo, String tipo, String legenda, LocalDate ate, boolean temCapa,
                                List<Versao> versoes) {
    }

    private record Marca(UUID consultoria, String nome, String cor, String arroba, int logoVersao, boolean logo, boolean logoEscura) {
    }

    private final MateriaisService materiais;
    private final FilaDeVideos fila;
    private final ConsultoriaRepository consultorias;
    private final LogoRepositorio logos;
    private final LimiteTentativas limite;
    private final JsonMapper json;

    VideosDaMarcaService(MateriaisService materiais, FilaDeVideos fila, ConsultoriaRepository consultorias, LogoRepositorio logos,
                         LimiteTentativas limite, JsonMapper json) {
        this.materiais = materiais;
        this.fila = fila;
        this.consultorias = consultorias;
        this.logos = logos;
        this.limite = limite;
        this.json = json;
    }

    public List<VideoResponse> listar() {
        List<MateriaisService.ComBase> bases = bases();
        if (bases.isEmpty()) {
            return List.of();
        }
        Marca marca = marca();
        return bases.stream().map(b -> {
            var m = b.material();
            List<ArteDaLogo.Modelo> modelos = papel(b) ? Arrays.asList((ArteDaLogo.Modelo) null)
                    : Arrays.asList(ArteDaLogo.Modelo.values());
            return new VideoResponse(m.id(), m.titulo(), m.tipo(), m.legenda(), m.ate(), b.temCapa(),
                    modelos.stream().map(modelo -> new Versao(modelo, fila.situacao(pedido(marca, b, modelo)))).toList());
        }).toList();
    }

    /** Pronto ou a caminho devolve como está; novo ou com falha entra na fila. */
    public Versao pedir(UUID id, ArteDaLogo.Modelo escolhido) {
        MateriaisService.ComBase base = base(id);
        ArteDaLogo.Modelo modelo = modelo(base, escolhido);
        Marca marca = marca();
        String pedido = pedido(marca, base, modelo);
        FilaDeVideos.Situacao situacao = fila.situacao(pedido);
        if (situacao == FilaDeVideos.Situacao.PRONTO || situacao == FilaDeVideos.Situacao.PREPARANDO) {
            return new Versao(modelo, situacao);
        }
        if (fila.naFila(marca.consultoria()) >= NA_FILA_POR_CONSULTORIA) {
            throw new MuitasRequisicoesException(60, "Espere um dos vídeos em preparo ficar pronto.", "VIDEO_FILA_CHEIA");
        }
        limite.pedidoDeVideo(marca.consultoria());
        Map<String, byte[]> arquivos = new HashMap<>();
        arquivos.put("base.mp4", materiais.bytes(base));
        if (modelo == null) {
            arquivos.put("filtro.txt", ComposicaoDoVideo.filtroDoPapel(marca.cor()).getBytes(StandardCharsets.UTF_8));
        } else {
            RoteiroDeVideo roteiro = roteiro(base).orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
            arquivos.put("filtro.txt", ComposicaoDoVideo.filtro(roteiro).getBytes(StandardCharsets.UTF_8));
            arquivos.putAll(imagens(marca, modelo, roteiro));
        }
        fila.enfileirar(pedido, arquivos);
        return new Versao(modelo, FilaDeVideos.Situacao.PREPARANDO);
    }

    /** O MP4 pronto, com a marca de agora; 404 enquanto não houver. */
    public Path arquivo(UUID id, ArteDaLogo.Modelo escolhido) {
        MateriaisService.ComBase base = base(id);
        String pedido = pedido(marca(), base, modelo(base, escolhido));
        if (fila.situacao(pedido) != FilaDeVideos.Situacao.PRONTO) {
            throw new NaoEncontradoException(NAO_ENCONTRADO);
        }
        return fila.pronto(pedido);
    }

    /** {@code 0.png}, {@code 1.png}...: a ordem das entradas do filtro. */
    private Map<String, byte[]> imagens(Marca marca, ArteDaLogo.Modelo modelo, RoteiroDeVideo roteiro) {
        // Fundo escuro leva a segunda logo, quando há (como o papel de parede).
        LogoRepositorio.Logo guardada = (modelo.nasceEscuro ? logos.lerEscura(marca.consultoria())
                : Optional.<LogoRepositorio.Logo>empty()).or(() -> logos.ler(marca.consultoria())).orElse(null);
        var telas = ComposicaoDoVideo.imagens(modelo, roteiro, marca.nome(), marca.cor(), marca.arroba(), guardada != null);
        return VagaDeDesenho.comVaga(() -> {
            BufferedImage logo = guardada == null ? null : FotoDaArte.decodificar(guardada.bytes(), List.of());
            Map<String, byte[]> saida = new HashMap<>();
            for (int i = 0; i < telas.size(); i++) {
                var tela = telas.get(i);
                saida.put(i + ".png", RenderizadorDeArte.png(tela.arte(), tela.semFundo(), tela.comLogo() ? logo : null));
            }
            return saida;
        });
    }

    private List<MateriaisService.ComBase> bases() {
        if (!fila.ligada()) {
            return List.of();
        }
        return materiais.comBase().stream().filter(b -> papel(b) || roteiro(b).isPresent()).toList();
    }

    private MateriaisService.ComBase base(UUID id) {
        return bases().stream().filter(b -> b.material().id().equals(id)).findFirst()
                .orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
    }

    private Optional<RoteiroDeVideo> roteiro(MateriaisService.ComBase base) {
        String texto = base.material().roteiro();
        return texto == null ? Optional.empty() : RoteiroDeVideo.ler(json.readTree(texto));
    }

    private static boolean papel(MateriaisService.ComBase base) {
        return PAPEL.equals(base.material().tipo());
    }

    private static ArteDaLogo.Modelo modelo(MateriaisService.ComBase base, ArteDaLogo.Modelo escolhido) {
        if (papel(base)) {
            return null;
        }
        if (escolhido == null) {
            throw PostException.video();
        }
        return escolhido;
    }

    private Marca marca() {
        Consultoria c = consultorias.findById(TenantContext.get())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
        return new Marca(c.getId(), c.getNome(), c.getCorPrimaria(), arroba(c), c.getLogoVersao(), c.getLogoTipo() != null,
                c.getLogoEscuraTipo() != null);
    }

    private static String arroba(Consultoria c) {
        var redes = c.redesPreenchidas();
        try {
            return redes == null ? null : RedesSociais.usuario(RedesSociais.Rede.INSTAGRAM, redes.get("instagram"));
        } catch (RedesSociais.RedeInvalidaException e) {
            return null;
        }
    }

    /**
     * {@code consultoria.material.estilo.resumo}: o resumo leva a base (o roteiro não muda num material publicado) e tudo da marca
     * que aparece. O papel só usa a cor.
     */
    private static String pedido(Marca marca, MateriaisService.ComBase base, ArteDaLogo.Modelo modelo) {
        String visto = modelo == null ? marca.cor() : Stream.of(marca.cor(), marca.nome(), String.valueOf(marca.arroba()),
                marca.logoVersao() + "" + marca.logo() + marca.logoEscura()).collect(Collectors.joining("\n"));
        try {
            byte[] resumo = MessageDigest.getInstance("SHA-256").digest(
                    (ComposicaoDoVideo.VERSAO + "\n" + base.base().id() + "\n" + visto).getBytes(StandardCharsets.UTF_8));
            return marca.consultoria() + "." + base.material().id() + "." + (modelo == null ? "PAPEL" : modelo.name()) + "."
                    + HexFormat.of().formatHex(resumo, 0, 10);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
