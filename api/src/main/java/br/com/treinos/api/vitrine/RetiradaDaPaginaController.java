package br.com.treinos.api.vitrine;

import br.com.treinos.api.security.AcessoPausadoInterceptor;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AutorizacaoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.MinhaAvaliacaoResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * O aluno apaga a avaliação e tira o "sim" das fotos. Fora das chaves da vitrine de propósito: retirar consentimento vale mesmo com o
 * recurso desligado. Ligar as fotos passa pelo mesmo caminho e continua exigindo as chaves e o acesso sem trava.
 */
@RestController
public class RetiradaDaPaginaController {

    private final AvaliacaoDoAlunoService avaliacao;
    private final AcessoPausadoInterceptor travas;
    private final VitrineProperties chaves;

    public RetiradaDaPaginaController(AvaliacaoDoAlunoService avaliacao, AcessoPausadoInterceptor travas, VitrineProperties chaves) {
        this.avaliacao = avaliacao;
        this.travas = travas;
        this.chaves = chaves;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/aluno/avaliacao")
    public ResponseEntity<Void> retirarAvaliacao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        avaliacao.retirar(eu);
        return ResponseEntity.noContent().build();
    }

    /** Retirar passa mesmo com o acesso pausado ou encerrado; autorizar, não. */
    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/aluno/avaliacao/fotos")
    public MinhaAvaliacaoResponse autorizarFotos(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                 @RequestBody AutorizacaoRequest request) {
        if (Boolean.TRUE.equals(request.autorizadas())) {
            if (!chaves.habilitada()) {
                throw new VitrineIndisponivelException();
            }
            if (!chaves.marketplaceEfetivo()) {
                throw new MarketplaceIndisponivelException();
            }
            travas.exigirSemTrava(eu);
        }
        return avaliacao.autorizarFotos(eu, request);
    }
}
