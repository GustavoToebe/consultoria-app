package br.com.treinos.api.posts;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.FileSystemUtils;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.FileSystemException;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.BiPredicate;
import java.util.stream.Stream;

/**
 * A fila e os vídeos prontos, em arquivos do volume dividido com o contêiner de vídeo ({@code video/trabalhador.sh}, o outro lado
 * deste protocolo): {@code fila/<pedido>/}, {@code fazendo/<pedido>/}, {@code prontos/<pedido>.mp4} e {@code falhas/<pedido>}.
 * O nome do pedido começa pela consultoria e é sempre montado no servidor. Pasta vazia = os vídeos estão desligados.
 */
@Component
class FilaDeVideos {

    enum Situacao { NOVO, PREPARANDO, PRONTO, FALHOU }

    private static final Logger LOG = LoggerFactory.getLogger(FilaDeVideos.class);
    /** Parado há mais que isto, o contêiner não está atendendo. shortcut: cobre umas 20 esperas de 3 min; revisar com fila maior. */
    private static final Duration PRAZO_NA_FILA = Duration.ofMinutes(60);
    private static final Duration SOBRA_DE_MONTAGEM = Duration.ofHours(1);

    private final Path raiz;
    private final Clock clock;

    FilaDeVideos(@Value("${treinos.videos.pasta:}") String pasta, Clock clock) {
        this.raiz = pasta.isBlank() ? null : Path.of(pasta.strip());
        this.clock = clock;
    }

    boolean ligada() {
        return raiz != null;
    }

    Situacao situacao(String pedido) {
        // Na ordem em que o contêiner move o pedido, para a troca de pasta no meio da leitura não virar "novo".
        for (String pasta : List.of("fila", "fazendo")) {
            Path p = raiz.resolve(pasta).resolve(pedido);
            if (Files.exists(p)) {
                return maisVelho(p, PRAZO_NA_FILA) ? Situacao.FALHOU : Situacao.PREPARANDO;
            }
        }
        if (Files.exists(pronto(pedido))) {
            return Situacao.PRONTO;
        }
        return Files.exists(raiz.resolve("falhas").resolve(pedido)) ? Situacao.FALHOU : Situacao.NOVO;
    }

    Path pronto(String pedido) {
        return raiz.resolve("prontos").resolve(pedido + ".mp4");
    }

    /** Pedidos da consultoria esperando ou sendo feitos. */
    long naFila(UUID consultoria) {
        String prefixo = consultoria + ".";
        return Stream.of("fila", "fazendo").flatMap(p -> listar(raiz.resolve(p)).stream())
                .filter(p -> p.getFileName().toString().startsWith(prefixo) && !maisVelho(p, PRAZO_NA_FILA)).count();
    }

    /**
     * Grava o pedido à parte e o põe na fila de uma vez. De quebra, tira os de marca antiga do mesmo material e estilo e as
     * sobras. A validade de 30 dias quem aplica é o contêiner.
     */
    void enfileirar(String pedido, Map<String, byte[]> arquivos) {
        limpar(pedido);
        try {
            Path montando = Files.createDirectories(raiz.resolve("montando").resolve(UUID.randomUUID().toString()));
            for (var a : arquivos.entrySet()) {
                Files.write(montando.resolve(a.getKey()), a.getValue());
            }
            Path destino = Files.createDirectories(raiz.resolve("fila")).resolve(pedido);
            try {
                Files.move(montando, destino, StandardCopyOption.ATOMIC_MOVE);
            } catch (FileSystemException e) {
                FileSystemUtils.deleteRecursively(montando);
                if (!Files.exists(destino)) {
                    throw e; // Senão, outro pedido igual chegou antes.
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private void limpar(String pedido) {
        String mesmo = pedido.substring(0, pedido.lastIndexOf('.') + 1);
        BiPredicate<Path, String> marcaAntiga = (p, nome) -> nome.startsWith(mesmo) && !nome.startsWith(pedido);
        // O de agora também sai da fila e das falhas: é a nova tentativa.
        apagar("fila", (p, nome) -> nome.equals(pedido) || marcaAntiga.test(p, nome));
        apagar("falhas", (p, nome) -> nome.equals(pedido) || marcaAntiga.test(p, nome));
        apagar("prontos", marcaAntiga);
        apagar("montando", (p, nome) -> maisVelho(p, SOBRA_DE_MONTAGEM));
    }

    private void apagar(String pasta, BiPredicate<Path, String> qual) {
        for (Path p : listar(raiz.resolve(pasta))) {
            if (qual.test(p, p.getFileName().toString())) {
                try {
                    FileSystemUtils.deleteRecursively(p);
                } catch (IOException e) {
                    LOG.warn("Sobra de vídeo não saiu ({}).", e.getClass().getSimpleName());
                }
            }
        }
    }

    private static List<Path> listar(Path pasta) {
        try (Stream<Path> itens = Files.list(pasta)) {
            return itens.toList();
        } catch (NoSuchFileException e) {
            return List.of();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Sumiu no meio (o contêiner moveu) conta como novo. */
    private boolean maisVelho(Path p, Duration idade) {
        try {
            return Files.getLastModifiedTime(p).toInstant().isBefore(Instant.now(clock).minus(idade));
        } catch (IOException e) {
            return false;
        }
    }
}
