package br.com.treinos.api.posts;

import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;

/**
 * YouTube Data API v3: {@code search.list} por termo (cota própria de 100 chamadas por dia) e um {@code videos.list} com os dados
 * atuais (1 unidade das 10.000). O endereço é da configuração do servidor, nunca de quem usa o app; redirecionamento não é
 * seguido. A chave vai no cabeçalho, para nunca fazer parte de um endereço; nem ela nem a resposta vão a log.
 */
@Component
class ClienteDoYoutube {

    /** Fixos no código: seis buscas por dia. */
    static final List<String> TERMOS = List.of("treino", "exercício", "musculação", "alimentação", "rotina de treino", "personal trainer");
    /** Seis buscas de oito cabem nos 50 ids de um {@code videos.list}. */
    private static final int POR_TERMO = 8;
    private static final int RESPOSTA_MAXIMA = 1024 * 1024;
    private static final Duration PRAZO = Duration.ofSeconds(20);
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{11}");
    private static final Logger LOG = LoggerFactory.getLogger(ClienteDoYoutube.class);

    /** Os campos como a API os devolveu; {@code publicado}: o dia em Brasília. */
    record Video(String id, String titulo, String canalId, String canal, String descricao, LocalDate publicado, long visualizacoes) {
    }

    private final String chave;
    private final String endereco;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final ExecutorService leitura = Executors.newVirtualThreadPerTaskExecutor();

    ClienteDoYoutube(@Value("${treinos.posts.youtube.chave:}") String chave,
                     @Value("${treinos.posts.youtube.url:https://www.googleapis.com/youtube/v3}") String endereco, JsonMapper json) {
        this.chave = chave.strip();
        this.endereco = endereco;
        this.json = json;
    }

    /** Sem a chave, nada é chamado. */
    boolean configurado() {
        return !chave.isEmpty();
    }

    /** Os candidatos dos últimos 7 dias, sem os que a própria API marca como fora (ao vivo, restrito, infantil ou noutra língua). */
    List<Video> dosUltimosDias(Instant agora) throws IOException, InterruptedException {
        String desde = agora.minus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS).toString();
        Set<String> ids = new LinkedHashSet<>();
        for (String termo : TERMOS) {
            JsonNode achados = pedir("/search?part=snippet&type=video&videoDuration=short&safeSearch=strict&regionCode=BR"
                    + "&relevanceLanguage=pt&order=viewCount&maxResults=" + POR_TERMO + "&publishedAfter=" + codificar(desde)
                    + "&q=" + codificar(termo));
            for (JsonNode item : achados.path("items")) {
                String id = item.path("id").path("videoId").asString("");
                if (ID.matcher(id).matches()) {
                    ids.add(id);
                }
            }
        }
        if (ids.isEmpty()) {
            return List.of();
        }
        List<Video> videos = new ArrayList<>();
        for (JsonNode item : pedir("/videos?part=snippet,contentDetails,statistics,status&id=" + String.join(",", ids)).path("items")) {
            Video video = video(item);
            if (video != null) {
                videos.add(video);
            }
        }
        return videos;
    }

    private static Video video(JsonNode item) {
        String id = item.path("id").asString("");
        JsonNode s = item.path("snippet");
        String titulo = s.path("title").asString("").strip();
        String canalId = s.path("channelId").asString("");
        String canal = s.path("channelTitle").asString("").strip();
        String idioma = s.path("defaultAudioLanguage").asString(s.path("defaultLanguage").asString(""));
        if (!ID.matcher(id).matches() || titulo.isEmpty() || canalId.isEmpty() || canal.isEmpty()
                || !"none".equals(s.path("liveBroadcastContent").asString("none"))
                || (!idioma.isEmpty() && !idioma.startsWith("pt"))
                || "ytAgeRestricted".equals(item.path("contentDetails").path("contentRating").path("ytRating").asString(""))
                || item.path("status").path("madeForKids").asBoolean(false)
                || !"public".equals(item.path("status").path("privacyStatus").asString("public"))) {
            return null;
        }
        String publicado = s.path("publishedAt").asString("");
        if (publicado.isEmpty()) {
            return null;
        }
        return new Video(id, titulo, canalId, canal, s.path("description").asString(""),
                LocalDate.ofInstant(Instant.parse(publicado), Fuso.BRASILIA),
                // A API manda o número como texto.
                item.path("statistics").path("viewCount").asString("0").matches("\\d{1,18}")
                        ? Long.parseLong(item.path("statistics").path("viewCount").asString("0")) : 0);
    }

    /** Prazo e teto valem para a resposta inteira, corpo incluído. */
    private JsonNode pedir(String caminho) throws IOException, InterruptedException {
        HttpRequest pedido = HttpRequest.newBuilder(URI.create(endereco + caminho)).timeout(PRAZO).header("X-Goog-Api-Key", chave).build();
        Future<byte[]> chamada = leitura.submit(() -> {
            HttpResponse<InputStream> resposta = http.send(pedido, HttpResponse.BodyHandlers.ofInputStream());
            try (InputStream corpo = resposta.body()) {
                if (resposta.statusCode() != 200) {
                    // Cota esgotada é 403: só o número vai ao log.
                    LOG.warn("Em alta: o YouTube respondeu {}.", resposta.statusCode());
                    throw new IOException("YouTube indisponível");
                }
                byte[] bytes = corpo.readNBytes(RESPOSTA_MAXIMA + 1);
                if (bytes.length > RESPOSTA_MAXIMA) {
                    throw new IOException("Resposta do YouTube acima do teto");
                }
                return bytes;
            }
        });
        try {
            return json.readTree(chamada.get(PRAZO.toMillis(), TimeUnit.MILLISECONDS));
        } catch (ExecutionException | TimeoutException e) {
            throw new IOException("YouTube indisponível", e);
        } finally {
            chamada.cancel(true); // sem efeito se já terminou; senão aborta a leitura
        }
    }

    private static String codificar(String texto) {
        return URLEncoder.encode(texto, StandardCharsets.UTF_8);
    }
}
