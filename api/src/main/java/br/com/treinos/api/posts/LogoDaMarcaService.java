package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Arrays;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * A logo de quem ainda não tem ({@link ArteDaLogo}): a cor vem sempre da consultoria da sessão. Nada é gravado; "Usar como minha
 * logo" no app envia o PNG pela rota da logo ({@code PUT /consultoria/marca/logo}), com as permissões e as conferências dela.
 */
@Service
public class LogoDaMarcaService {

    /** Uma das cinco, já desenhada para a prévia. */
    public record Previa(String modelo, Arte arte) {
    }

    private final ConsultoriaRepository consultorias;
    private final LimiteTentativas limite;

    public LogoDaMarcaService(ConsultoriaRepository consultorias, LimiteTentativas limite) {
        this.consultorias = consultorias;
        this.limite = limite;
    }

    public List<Previa> previas(String nome) {
        String cor = cor();
        return Arrays.stream(ArteDaLogo.Modelo.values()).map(m -> new Previa(m.name(), ArteDaLogo.previa(m, nome, cor))).toList();
    }

    public byte[] png(UsuarioAutenticado eu, ArteDaLogo.Modelo modelo, ArteDaLogo.Variante variante, String nome) {
        limite.exportacaoDePost(eu.usuarioId());
        ArteDaLogo.Desenho d = ArteDaLogo.montar(modelo, variante, nome, cor());
        return VagaDeDesenho.comVaga(() -> RenderizadorDeArte.png(d.arte(), d.semFundo(), null));
    }

    /** Clara, escura, fundo transparente e quadrada. */
    public byte[] zip(UsuarioAutenticado eu, ArteDaLogo.Modelo modelo, String nome) {
        limite.exportacaoDePost(eu.usuarioId());
        String cor = cor();
        List<ArteDaLogo.Variante> quatro = List.of(ArteDaLogo.Variante.CLARA, ArteDaLogo.Variante.ESCURA,
                ArteDaLogo.Variante.TRANSPARENTE, ArteDaLogo.Variante.QUADRADA);
        List<ArteDaLogo.Desenho> desenhos = quatro.stream().map(v -> ArteDaLogo.montar(modelo, v, nome, cor)).toList();
        return VagaDeDesenho.comVaga(() -> {
            ByteArrayOutputStream saida = new ByteArrayOutputStream();
            try (ZipOutputStream zip = new ZipOutputStream(saida)) {
                String[] nomes = {"logo-clara.png", "logo-escura.png", "logo-fundo-transparente.png", "logo-quadrada.png"};
                for (int i = 0; i < nomes.length; i++) {
                    zip.putNextEntry(new ZipEntry(nomes[i]));
                    zip.write(RenderizadorDeArte.png(desenhos.get(i).arte(), desenhos.get(i).semFundo(), null));
                    zip.closeEntry();
                }
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
            return saida.toByteArray();
        });
    }

    private String cor() {
        return consultorias.findById(TenantContext.get())
                .orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada.")).getCorPrimaria();
    }
}
