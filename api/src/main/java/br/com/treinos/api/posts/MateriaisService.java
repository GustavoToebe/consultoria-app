package br.com.treinos.api.posts;

import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.integracao.IntegracaoProperties;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.stereotype.Service;

import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * O que o treinador vê dos materiais da Central: globais e só de leitura, sem nada de consultoria. Sem a integração ou sem
 * bucket (fotos desligadas) a lista é vazia e o resto é 404.
 */
@Service
public class MateriaisService {

    private static final Duration VALIDADE_DO_LINK = Duration.ofMinutes(5);
    private static final String CAPA = "CAPA";
    /** A gravação crua que o servidor usa para montar o vídeo com a marca: não é para o treinador baixar. */
    private static final String BASE = "BASE";
    private static final String NAO_ENCONTRADO = "Material não encontrado.";

    public record ArquivoResponse(UUID id, String formato, String tipoDeConteudo, int tamanho) { }

    /** {@code ate} nulo = sem data de fim; {@code arquivos} não traz a capa. */
    public record MaterialResponse(UUID id, String titulo, String tipo, String legenda, LocalDate ate, boolean temCapa,
                                   List<ArquivoResponse> arquivos) { }

    public record Capa(ByteArrayResource corpo, String tipoDeConteudo) { }

    /** A URL dá acesso ao arquivo até vencer: nunca vai a log. */
    public record LinkDoMaterial(String url, Instant expiraEm) {

        @Override
        public String toString() {
            return "LinkDoMaterial[expiraEm=" + expiraEm + "]";
        }
    }

    /** Material com base, para {@link VideosDaMarcaService}. */
    record ComBase(MaterialRepositorio.Material material, MaterialRepositorio.Arquivo base, boolean temCapa) { }

    private final MaterialRepositorio repositorio;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final IntegracaoProperties integracao;

    MateriaisService(MaterialRepositorio repositorio, ObjectProvider<ArmazenamentoDeFotos> armazenamento,
                     IntegracaoProperties integracao) {
        this.repositorio = repositorio;
        this.armazenamento = armazenamento;
        this.integracao = integracao;
    }

    public List<MaterialResponse> listar() {
        if (disponivel() == null) {
            return List.of();
        }
        // shortcut: uma consulta de arquivos por material (até 100, o teto da Central); juntar numa só se o teto subir.
        return repositorio.visiveis(hoje()).stream().flatMap(m -> {
            List<MaterialRepositorio.Arquivo> arquivos = repositorio.arquivos(m.id());
            List<ArquivoResponse> paraBaixar = arquivos.stream().filter(a -> !CAPA.equals(a.formato()) && !BASE.equals(a.formato()))
                    .map(a -> new ArquivoResponse(a.id(), a.formato(), a.tipoDeConteudo(), a.tamanho())).toList();
            // Só a base: aparece em "Com a sua marca" (/posts/videos), não aqui.
            return paraBaixar.isEmpty() && arquivos.stream().anyMatch(a -> BASE.equals(a.formato())) ? Stream.empty()
                    : Stream.of(new MaterialResponse(m.id(), m.titulo(), m.tipo(), m.legenda(), m.ate(), capaDe(arquivos).isPresent(),
                    paraBaixar));
        }).toList();
    }

    List<ComBase> comBase() {
        if (disponivel() == null) {
            return List.of();
        }
        return repositorio.visiveis(hoje()).stream().flatMap(m -> {
            List<MaterialRepositorio.Arquivo> arquivos = repositorio.arquivos(m.id());
            return arquivos.stream().filter(a -> BASE.equals(a.formato())).findFirst().stream()
                    .map(base -> new ComBase(m, base, capaDe(arquivos).isPresent()));
        }).toList();
    }

    byte[] bytes(ComBase base) {
        return bucket().ler(MateriaisDaCentral.chave(base.material().id(), base.base().id()));
    }

    public Capa capa(UUID id) {
        ArmazenamentoDeFotos bucket = bucket();
        tituloVisivel(id);
        MaterialRepositorio.Arquivo capa = capaDe(repositorio.arquivos(id))
                .orElseThrow(() -> new NaoEncontradoException("Este material não tem capa."));
        return new Capa(new ByteArrayResource(bucket.ler(MateriaisDaCentral.chave(id, capa.id()))), capa.tipoDeConteudo());
    }

    public LinkDoMaterial link(UUID id, UUID arquivoId) {
        ArmazenamentoDeFotos bucket = bucket();
        String titulo = tituloVisivel(id);
        MaterialRepositorio.Arquivo arquivo = repositorio.arquivos(id).stream()
                .filter(a -> a.id().equals(arquivoId) && !BASE.equals(a.formato())).findFirst()
                .orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
        var link = bucket.urlParaBaixar(MateriaisDaCentral.chave(id, arquivoId), nomeDoArquivo(titulo, arquivo), VALIDADE_DO_LINK);
        return new LinkDoMaterial(link.url(), link.expiraEm());
    }

    /** A capa enviada ou, sem ela, a primeira imagem. */
    private static Optional<MaterialRepositorio.Arquivo> capaDe(List<MaterialRepositorio.Arquivo> arquivos) {
        return arquivos.stream().filter(a -> CAPA.equals(a.formato())).findFirst()
                .or(() -> arquivos.stream().filter(a -> a.tipoDeConteudo().startsWith("image/")).findFirst());
    }

    /** Só letras, números e hífen: vai no cabeçalho {@code Content-Disposition}. */
    static String nomeDoArquivo(String titulo, MaterialRepositorio.Arquivo arquivo) {
        String nome = Normalizer.normalize(titulo, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        String extensao = switch (arquivo.tipoDeConteudo()) {
            case "image/png" -> ".png";
            case "video/mp4" -> ".mp4";
            default -> ".jpg";
        };
        return (nome.isEmpty() ? "material" : nome) + "-" + arquivo.formato().toLowerCase(Locale.ROOT) + extensao;
    }

    private String tituloVisivel(UUID id) {
        return Optional.ofNullable(repositorio.tituloSeVisivel(id, hoje()))
                .orElseThrow(() -> new NaoEncontradoException(NAO_ENCONTRADO));
    }

    /** O bucket; nulo = materiais desligados (sem integração o retrato não se renova, sem bucket não há arquivo). */
    private ArmazenamentoDeFotos disponivel() {
        return integracao.ativa() ? armazenamento.getIfAvailable() : null;
    }

    private ArmazenamentoDeFotos bucket() {
        ArmazenamentoDeFotos bucket = disponivel();
        if (bucket == null) {
            throw new NaoEncontradoException(NAO_ENCONTRADO);
        }
        return bucket;
    }

    private static LocalDate hoje() {
        return LocalDate.now(Fuso.BRASILIA);
    }
}
