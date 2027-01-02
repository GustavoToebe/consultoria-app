package br.com.treinos.api.posts;

import br.com.treinos.api.fotos.ArmazenamentoDeFotos;
import br.com.treinos.api.integracao.CentralClient;
import br.com.treinos.api.integracao.IntegracaoProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Busca periódica dos materiais da Central (contrato v1, 6.11), no mesmo desenho dos comunicados: a API chama por HMAC, o retrato
 * é revalidado e falha mantém o que já tem. Os arquivos novos são conferidos (tamanho, SHA-256 e primeiros bytes) e copiados para
 * o bucket; o material só aparece com todos copiados. O que sumiu do retrato é apagado do bucket e do banco. Só existe com a
 * integração ligada; sem bucket (fotos desligadas) não copia nada. A tarefa roda em thread própria: o agendador tem uma thread só,
 * a mesma dos conciliadores de pagamento, do push, do WhatsApp e da agenda. O mesmo retrato traz, opcional, o {@code emAlta} da
 * equipe ({@link EmAlta}), que não depende do bucket.
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class MateriaisDaCentral {

    private static final Logger LOG = LoggerFactory.getLogger(MateriaisDaCentral.class);

    /** Os mesmos tetos da Central. */
    static final int MAXIMO_DE_ITENS = 100;
    static final int BYTES_MAXIMOS = 5 * 1024 * 1024;
    private static final Set<String> TIPOS = Set.of("VIDEO", "ARTE", "PAPEL_DE_PAREDE", "LOGO");
    private static final Set<String> FORMATOS = Set.of("STORIES", "FEED", "COMPUTADOR", "CELULAR", "CLARO", "ESCURO", "CAPA", "BASE");

    private static final Set<String> TIPOS_COM_BASE = Set.of("VIDEO", "PAPEL_DE_PAREDE");

    record ArquivoDoItem(UUID id, String formato, String tipoDeConteudo, int tamanho, String sha256) { }

    /** {@code roteiro} só no vídeo com base ({@code BASE}): o JSON já conferido ({@link RoteiroDeVideo}). */
    record Item(UUID id, String titulo, String tipo, String legenda, LocalDate apareceDe, LocalDate apareceAte,
                Instant publicadoEm, List<ArquivoDoItem> arquivos, String roteiro) { }

    /** Lê fora da thread da rodada, para o prazo total poder cortar um corpo parado. */
    private static final ExecutorService LEITURA = Executors.newVirtualThreadPerTaskExecutor();

    /** Por resposta da Central, corpo incluído: o tempo do {@link CentralClient} só vale até os cabeçalhos. */
    Duration prazo = Duration.ofSeconds(60);

    private final CentralClient central;
    private final IntegracaoProperties propriedades;
    private final MaterialRepositorio repositorio;
    private final ObjectProvider<ArmazenamentoDeFotos> armazenamento;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final ReentrantLock rodando = new ReentrantLock();
    private final EmAlta emAlta;

    MateriaisDaCentral(CentralClient central, IntegracaoProperties propriedades, MaterialRepositorio repositorio,
                       ObjectProvider<ArmazenamentoDeFotos> armazenamento, JsonMapper json, PlatformTransactionManager transacoes,
                       EmAlta emAlta) {
        this.emAlta = emAlta;
        this.central = central;
        this.propriedades = propriedades;
        this.repositorio = repositorio;
        this.armazenamento = armazenamento;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
    }

    static String chave(UUID material, UUID arquivo) {
        return "materiais/" + material + "/" + arquivo;
    }

    @Scheduled(fixedDelayString = "${treinos.materiais.intervalo-ms:600000}", initialDelayString = "${treinos.materiais.atraso-inicial-ms:60000}")
    public void periodica() {
        // Sem rodada dupla: quem não pega a trava em buscar() volta na hora.
        Thread.ofVirtual().name("materiais-da-central").start(this::buscar);
    }

    /** Uma rodada. Nunca lança. Devolve quantos do retrato estão copiados, ou -1 se não houve retrato (nada mudou). */
    public int buscar() {
        ArmazenamentoDeFotos bucket = armazenamento.getIfAvailable();
        if (!rodando.tryLock()) {
            return -1;
        }
        try {
            String base = "/integracao/v1/produtos/" + propriedades.produto() + "/materiais";
            CentralClient.Resposta resposta = baixar(base);
            if (!resposta.sucesso()) {
                LOG.warn("Busca de materiais: a Central respondeu {}; mantém o que está guardado.", resposta.status());
                return -1;
            }
            receberEmAlta(resposta.corpo());
            if (bucket == null) {
                return -1;
            }
            List<Item> retrato = lerRetrato(resposta.corpo());
            if (retrato == null) {
                LOG.warn("Busca de materiais: resposta fora do contrato; mantém o que está guardado.");
                return -1;
            }
            encerrarSumidos(retrato);
            apagarEncerrados(bucket);
            int copiados = 0;
            for (Item item : retrato) {
                if (repositorio.copiado(item.id()) || copiar(base, item, bucket)) {
                    copiados++;
                }
            }
            return copiados;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return -1;
        } catch (IOException | RuntimeException e) {
            LOG.warn("Busca de materiais falhou ({}); mantém o que está guardado.", e.getClass().getSimpleName());
            return -1;
        } finally {
            rodando.unlock();
        }
    }

    /** Sem o campo, fica o que estava; erro aqui não derruba os materiais. */
    private void receberEmAlta(byte[] corpo) {
        try {
            JsonNode lista = json.readTree(corpo).path("emAlta");
            if (lista.isArray()) {
                emAlta.receberDaEquipe(lista);
            }
        } catch (RuntimeException e) {
            LOG.warn("Em alta da Central não lido ({}).", e.getClass().getSimpleName());
        }
    }

    private CentralClient.Resposta baixar(String caminho) throws IOException, InterruptedException {
        Future<CentralClient.Resposta> chamada = LEITURA.submit(() -> central.get(caminho));
        try {
            return chamada.get(prazo.toMillis(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException | ExecutionException e) {
            throw new IOException(e);
        } finally {
            chamada.cancel(true); // sem efeito se já terminou; senão aborta a leitura
        }
    }

    private void encerrarSumidos(List<Item> retrato) {
        Set<UUID> vindos = new HashSet<>();
        retrato.forEach(i -> vindos.add(i.id()));
        repositorio.idsVivos().stream().filter(id -> !vindos.contains(id)).forEach(repositorio::encerrar);
    }

    /** O objeto sai antes da linha: se o bucket falhar, a linha continua oculta e a próxima rodada tenta de novo. */
    private void apagarEncerrados(ArmazenamentoDeFotos bucket) {
        for (UUID id : repositorio.idsEncerrados()) {
            try {
                repositorio.arquivos(id).forEach(a -> bucket.apagar(chave(id, a.id())));
                repositorio.apagar(id);
            } catch (RuntimeException e) {
                LOG.warn("Material encerrado não saiu do bucket ({}); tenta na próxima.", e.getClass().getSimpleName());
            }
        }
    }

    /** Fora de transação: os downloads e o envio ao bucket não seguram conexão do banco. */
    private boolean copiar(String base, Item item, ArmazenamentoDeFotos bucket) throws InterruptedException {
        boolean copiado = false;
        try {
            transacao.executeWithoutResult(s -> repositorio.reservar(item));
            for (ArquivoDoItem a : item.arquivos()) {
                CentralClient.Resposta r = baixar(base + "/" + item.id() + "/arquivos/" + a.id());
                if (!r.sucesso() || !confere(a, r.corpo())) {
                    LOG.warn("Cópia de material: arquivo recusado ou indisponível (status {}).", r.status());
                    return false;
                }
                bucket.gravar(chave(item.id(), a.id()), r.corpo(), a.tipoDeConteudo());
            }
            copiado = repositorio.marcarCopiado(item.id());
            return copiado;
        } catch (IOException | RuntimeException e) {
            LOG.warn("Cópia de material falhou ({}); tenta na próxima.", e.getClass().getSimpleName());
            return false;
        } finally {
            if (!copiado) {
                limparSeRemovido(item, bucket);
            }
        }
    }

    /** Outra instância (blue-green) removeu o material no meio da cópia: o que foi ao bucket ficaria sem linha que o apagasse. */
    private void limparSeRemovido(Item item, ArmazenamentoDeFotos bucket) {
        try {
            if (!repositorio.vivo(item.id())) {
                // shortcut: se o bucket falhar aqui e a linha já saiu, o objeto fica órfão; varrer o prefixo materiais/ se ocorrer.
                item.arquivos().forEach(a -> bucket.apagar(chave(item.id(), a.id())));
            }
        } catch (RuntimeException e) {
            LOG.warn("Objetos de material removido não saíram do bucket ({}).", e.getClass().getSimpleName());
        }
    }

    static boolean confere(ArquivoDoItem a, byte[] bytes) {
        if (bytes.length != a.tamanho()) {
            return false;
        }
        boolean assinatura = switch (a.tipoDeConteudo()) {
            case "image/jpeg" -> bytes.length >= 3 && bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8 && bytes[2] == (byte) 0xFF;
            case "image/png" -> bytes.length >= 8
                    && Arrays.equals(bytes, 0, 8, new byte[]{(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'}, 0, 8);
            case "video/mp4" -> bytes.length >= 12 && new String(bytes, 4, 4, StandardCharsets.US_ASCII).equals("ftyp");
            default -> false;
        };
        try {
            return assinatura && HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)).equals(a.sha256());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Nulo = a resposta não tem a lista {@code materiais} (não confundir com lista vazia, que encerra tudo). */
    List<Item> lerRetrato(byte[] corpo) {
        JsonNode lista = json.readTree(corpo).path("materiais");
        if (!lista.isArray() || lista.size() > MAXIMO_DE_ITENS) {
            return null;
        }
        List<Item> itens = new ArrayList<>();
        for (JsonNode no : lista) {
            item(no).ifPresent(itens::add);
        }
        if (itens.size() < lista.size()) {
            LOG.warn("Busca de materiais: {} item(ns) fora do contrato descartado(s).", lista.size() - itens.size());
        }
        return itens;
    }

    /** Fora do contrato = descartado inteiro. */
    private static Optional<Item> item(JsonNode no) {
        try {
            String titulo = no.path("titulo").asString("").trim();
            String tipo = no.path("tipo").asString("");
            String legenda = texto(no, "legenda");
            JsonNode lista = no.path("arquivos");
            if (titulo.isEmpty() || titulo.length() > 120 || !TIPOS.contains(tipo) || (legenda != null && legenda.length() > 2200)
                    || !lista.isArray() || lista.isEmpty() || lista.size() > FORMATOS.size()) {
                return Optional.empty();
            }
            List<ArquivoDoItem> arquivos = new ArrayList<>();
            Set<String> formatos = new HashSet<>();
            for (JsonNode a : lista) {
                String formato = a.path("formato").asString("");
                String conteudo = a.path("tipoDeConteudo").asString("");
                int tamanho = a.path("tamanho").asInt(0);
                String sha256 = a.path("sha256").asString("");
                if (!FORMATOS.contains(formato) || !formatos.add(formato) || tamanho < 1 || tamanho > BYTES_MAXIMOS
                        || !sha256.matches("[0-9a-f]{64}") || !Set.of("image/jpeg", "image/png", "video/mp4").contains(conteudo)
                        || (formato.equals("CAPA") && conteudo.equals("video/mp4"))
                        || (formato.equals("BASE") && (!conteudo.equals("video/mp4") || !TIPOS_COM_BASE.contains(tipo)))) {
                    return Optional.empty();
                }
                arquivos.add(new ArquivoDoItem(UUID.fromString(a.path("id").asString("")), formato, conteudo, tamanho, sha256));
            }
            String roteiro = null;
            if (tipo.equals("VIDEO") && formatos.contains("BASE")) {
                if (RoteiroDeVideo.ler(no.path("roteiro")).isEmpty()) {
                    return Optional.empty();
                }
                roteiro = no.path("roteiro").toString();
            }
            return Optional.of(new Item(UUID.fromString(no.path("id").asString("")), titulo, tipo, legenda, data(no, "apareceDe"),
                    data(no, "apareceAte"), Instant.parse(no.path("publicadoEm").asString("")), arquivos, roteiro));
        } catch (IllegalArgumentException | DateTimeParseException e) {
            return Optional.empty();
        }
    }

    private static String texto(JsonNode no, String campo) {
        JsonNode valor = no.path(campo);
        return valor.isString() && !valor.asString().isBlank() ? valor.asString() : null;
    }

    private static LocalDate data(JsonNode no, String campo) {
        String valor = texto(no, campo);
        return valor == null ? null : LocalDate.parse(valor);
    }
}
