package br.com.treinos.api.posts;

import br.com.treinos.api.arte.Arte;
import br.com.treinos.api.arte.FotoDaArte;
import br.com.treinos.api.arte.RenderizadorDeArte;
import br.com.treinos.api.arte.VagaDeDesenho;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.LogoRepositorio;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import org.springframework.stereotype.Service;

import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * O papel de parede parado ({@link ArteDoPapelDeParede}): nome, cor e logo vêm sempre da consultoria da sessão. Nada é gravado.
 * Fundo escuro leva a segunda logo, quando há (como os posts).
 */
@Service
public class PapelDeParedeService {

    /** Um estilo num formato, já montado. {@code logoEscura}: a prévia usa a segunda logo. */
    public record Previa(String modelo, String formato, Arte arte, boolean logoEscura) {
    }

    private final ConsultoriaRepository consultorias;
    private final LogoRepositorio logos;
    private final LimiteTentativas limite;

    public PapelDeParedeService(ConsultoriaRepository consultorias, LogoRepositorio logos, LimiteTentativas limite) {
        this.consultorias = consultorias;
        this.logos = logos;
        this.limite = limite;
    }

    /** Os cinco estilos nos dois formatos. Não desenha nenhuma imagem. */
    public List<Previa> previas() {
        Consultoria c = consultoria();
        boolean clara = c.getLogoTipo() != null;
        boolean escura = c.getLogoEscuraTipo() != null;
        List<Previa> saida = new ArrayList<>();
        for (var modelo : ArteDaLogo.Modelo.values()) {
            boolean daEscura = modelo.nasceEscuro && escura;
            for (var tela : ArteDoPapelDeParede.Tela.values()) {
                saida.add(new Previa(modelo.name(), tela.name(),
                        ArteDoPapelDeParede.montar(modelo, tela, c.getNome(), c.getCorPrimaria(), clara || daEscura), daEscura));
            }
        }
        return saida;
    }

    public byte[] png(UsuarioAutenticado eu, ArteDaLogo.Modelo modelo, ArteDoPapelDeParede.Tela tela) {
        limite.exportacaoDePost(eu.usuarioId());
        Consultoria c = consultoria();
        LogoRepositorio.Logo guardada = (modelo.nasceEscuro ? logos.lerEscura(c.getId()) : Optional.<LogoRepositorio.Logo>empty())
                .or(() -> logos.ler(c.getId())).orElse(null);
        return VagaDeDesenho.comVaga(() -> {
            BufferedImage logo = guardada == null ? null : FotoDaArte.decodificar(guardada.bytes(), List.of());
            return RenderizadorDeArte.png(ArteDoPapelDeParede.montar(modelo, tela, c.getNome(), c.getCorPrimaria(), logo != null),
                    false, logo);
        });
    }

    private Consultoria consultoria() {
        return consultorias.findById(TenantContext.get()).orElseThrow(() -> new NaoEncontradoException("Consultoria não encontrada."));
    }
}
