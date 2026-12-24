package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FormatoDaArte;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.Retangulo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.posts.DocumentoDoPost.Foco;
import br.com.treinos.api.posts.DocumentoDoPost.Pagina;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.MuitasRequisicoesException;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * As imagens do rascunho salvo, numeradas na ordem das páginas: um JPEG, ou um ZIP com {@code 01.jpg}, {@code 02.jpg} e o texto
 * da legenda. Nada é gravado nem publicado. Sem transação durante o desenho: ela só abre para ler e para auditar.
 */
@Service
public class ExportacaoDePostService {

    /** Cada desenho segura bitmaps grandes e um processador: até dois por vez, como o {@code REDUZINDO} do mural. */
    static final Semaphore DESENHANDO = new Semaphore(Math.clamp(Runtime.getRuntime().availableProcessors() - 1, 1, 2), true);
    private static final int ESPERA_EM_SEGUNDOS = 2;

    /** Classe, e não record: o byte[] no record é recusado (Error Prone, ArrayRecordComponent). */
    public static final class Arquivo {
        private final byte[] bytes;
        private final String nome;

        Arquivo(byte[] bytes, String nome) {
            this.bytes = bytes;
            this.nome = nome;
        }

        public byte[] bytes() {
            return bytes;
        }

        public String nome() {
            return nome;
        }
    }

    private record Preparo(DocumentoDoPost documento, String legenda, String nomeDaMarca, LogoRepositorio.Logo logo) {
    }

    private final PostEditorialRepository posts;
    private final PostsService servico;
    private final ConsultoriaRepository consultorias;
    private final LogoRepositorio logos;
    private final LimiteTentativas limite;
    private final Auditoria auditoria;
    private final TransactionTemplate leitura;
    private final TransactionTemplate gravacao;

    public ExportacaoDePostService(PostEditorialRepository posts, PostsService servico, ConsultoriaRepository consultorias,
                                   LogoRepositorio logos, LimiteTentativas limite, Auditoria auditoria,
                                   PlatformTransactionManager transacoes) {
        this.posts = posts;
        this.servico = servico;
        this.consultorias = consultorias;
        this.logos = logos;
        this.limite = limite;
        this.auditoria = auditoria;
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
        this.gravacao = new TransactionTemplate(transacoes);
    }

    /** {@code formato} nulo = os três, cada um na sua pasta. */
    public Arquivo exportar(UsuarioAutenticado eu, UUID id, FormatoDaArte formato) {
        limite.exportacaoDePost(eu.usuarioId());
        Preparo p = leitura.execute(status -> preparar(id));
        List<FormatoDaArte> formatos = formato == null ? List.of(FormatoDaArte.values()) : List.of(formato);
        Arquivo arquivo = comVaga(() -> arquivo(id, p, formatos));
        gravacao.executeWithoutResult(status -> auditoria.registrarEvento("POST_EDITORIAL_EXPORTADO", "POST_EDITORIAL", id,
                "Baixou as imagens de um post."));
        return arquivo;
    }

    /** @throws MuitasRequisicoesException 429 {@code POST_EXPORTACAO_OCUPADA} sem vaga depois da espera curta */
    private static <T> T comVaga(Supplier<T> desenho) {
        boolean vaga = false;
        try {
            vaga = DESENHANDO.tryAcquire(ESPERA_EM_SEGUNDOS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (!vaga) {
            throw new MuitasRequisicoesException(ESPERA_EM_SEGUNDOS, "Muitas imagens sendo preparadas agora. Tente de novo em instantes.",
                    "POST_EXPORTACAO_OCUPADA");
        }
        try {
            return desenho.get();
        } finally {
            DESENHANDO.release();
        }
    }

    private Arquivo arquivo(UUID id, Preparo p, List<FormatoDaArte> formatos) {
        List<Pagina> paginas = p.documento().paginas();
        BufferedImage logo = p.logo() == null ? null : FotoDaArte.decodificar(p.logo().bytes(), List.of());
        return paginas.size() == 1 && formatos.size() == 1
                ? new Arquivo(desenhar(id, p, paginas.getFirst(), formatos, logo).getFirst(), "01.jpg")
                : new Arquivo(zip(id, p, formatos, logo), "post.zip");
    }

    private Preparo preparar(UUID id) {
        PostEditorial post = posts.findById(id).orElseThrow(PostsService::naoEncontrado);
        DocumentoDoPost documento = servico.documento(post);
        Consultoria marca = consultorias.findById(TenantContext.get())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
        return new Preparo(documento, post.getLegenda(), marca.getNome(),
                documento.comMarca() ? logos.ler(TenantContext.get()).orElse(null) : null);
    }

    /** Uma página em cada formato: a foto é lida e decodificada uma vez, e só ela fica na memória. */
    private List<byte[]> desenhar(UUID id, Preparo p, Pagina pagina, List<FormatoDaArte> formatos, BufferedImage logo) {
        List<Arte> artes = formatos.stream()
                .map(f -> ArteDoPost.montar(p.documento(), pagina, f, p.nomeDaMarca(), logo != null)).toList();
        List<Retangulo> lugares = artes.stream().flatMap(a -> a.lugaresDasFotos().stream()).toList();
        List<FotoDaArte> fotos = lugares.isEmpty() ? List.of()
                : List.of(FotoDaArte.preparar(servico.lerImagem(id, pagina.imagemId()), lugares, enquadramento(pagina.foco())));
        return artes.stream().map(a -> RenderizadorDeArte.jpeg(a, fotos, logo)).toList();
    }

    /** Cobre o quadro sem zoom; o foco encosta a imagem numa das bordas. */
    private static FotoDaArte.Enquadramento enquadramento(Foco foco) {
        double x = foco == Foco.ESQUERDA ? 0 : foco == Foco.DIREITA ? 1 : 0.5;
        double y = foco == Foco.CIMA ? 0 : foco == Foco.BAIXO ? 1 : 0.5;
        return new FotoDaArte.Enquadramento(1, x, y, 0);
    }

    private byte[] zip(UUID id, Preparo p, List<FormatoDaArte> formatos, BufferedImage logo) {
        ByteArrayOutputStream saida = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(saida)) {
            List<Pagina> paginas = p.documento().paginas();
            for (int i = 0; i < paginas.size(); i++) {
                List<byte[]> imagens = desenhar(id, p, paginas.get(i), formatos, logo);
                String nome = String.format(Locale.ROOT, "%02d.jpg", i + 1);
                for (int f = 0; f < formatos.size(); f++) {
                    gravar(zip, formatos.size() == 1 ? nome : formatos.get(f).pasta() + "/" + nome, imagens.get(f));
                }
            }
            String textos = textos(p);
            if (!textos.isEmpty()) {
                gravar(zip, "legenda.txt", textos.getBytes(StandardCharsets.UTF_8));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return saida.toByteArray();
    }

    private static void gravar(ZipOutputStream zip, String nome, byte[] bytes) throws IOException {
        zip.putNextEntry(new ZipEntry(nome));
        zip.write(bytes);
        zip.closeEntry();
    }

    /** A legenda e o texto alternativo de cada página: o JPEG não leva nenhum dos dois. */
    private static String textos(Preparo p) {
        List<String> partes = new ArrayList<>();
        if (p.legenda() != null) {
            partes.add(p.legenda());
        }
        List<Pagina> paginas = p.documento().paginas();
        for (int i = 0; i < paginas.size(); i++) {
            if (!paginas.get(i).textoAlternativo().isEmpty()) {
                partes.add(String.format(Locale.ROOT, "Texto alternativo da imagem %02d: %s", i + 1, paginas.get(i).textoAlternativo()));
            }
        }
        return String.join("\r\n\r\n", partes);
    }
}
