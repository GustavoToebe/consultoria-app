package br.com.treinos.api.vitrine;

import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.security.AcessoPausadoInterceptor;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AutorizacaoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.MinhaAvaliacaoResponse;
import br.com.treinos.api.vitrine.VitrineDtos.ItemDoAlunoResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * A vitrine vista pelo aluno: os itens ativos da consultoria dele, só leitura (item inativo ou de outra consultoria = 404), e a
 * avaliação e o "sim" das fotos para a página da consultoria, que são só dele.
 */
@RestController
@ExigeVitrine
public class VitrineAlunoController {

    private final VitrineService vitrine;
    private final FotosDaVitrineService fotos;

    private final AvaliacaoDoAlunoService avaliacao;
    private final AcessoPausadoInterceptor travas;

    public VitrineAlunoController(VitrineService vitrine, FotosDaVitrineService fotos, AvaliacaoDoAlunoService avaliacao,
                                  AcessoPausadoInterceptor travas) {
        this.vitrine = vitrine;
        this.fotos = fotos;
        this.avaliacao = avaliacao;
        this.travas = travas;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @ExigeMarketplace
    @GetMapping("/aluno/avaliacao")
    public MinhaAvaliacaoResponse minhaAvaliacao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return avaliacao.minha(eu);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @ExigeMarketplace
    @PutMapping("/aluno/avaliacao")
    public MinhaAvaliacaoResponse avaliar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody AvaliacaoRequest request) {
        return avaliacao.avaliar(eu, request);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @ExigeMarketplace
    @DeleteMapping("/aluno/avaliacao")
    public ResponseEntity<Void> retirarAvaliacao(@AuthenticationPrincipal UsuarioAutenticado eu) {
        avaliacao.retirar(eu);
        return ResponseEntity.noContent().build();
    }

    /** Retirar passa mesmo com o acesso pausado ou encerrado; autorizar, não. */
    @PreAuthorize("hasRole('ALUNO')")
    @ExigeMarketplace
    @PutMapping("/aluno/avaliacao/fotos")
    public MinhaAvaliacaoResponse autorizarFotos(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                 @RequestBody AutorizacaoRequest request) {
        if (Boolean.TRUE.equals(request.autorizadas())) {
            travas.exigirSemTrava(eu);
        }
        return avaliacao.autorizarFotos(eu, request);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @ExigeMarketplace
    @GetMapping("/aluno/avaliacao/resultados/{id}")
    public ResponseEntity<byte[]> resultado(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return RespostaDeFoto.de(avaliacao.imagem(eu, id));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/vitrine")
    public List<ItemDoAlunoResponse> itens() {
        return vitrine.listarDoAluno();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/vitrine/itens/{id}/foto")
    public ResponseEntity<byte[]> foto(@PathVariable UUID id) {
        return RespostaDeFoto.de(fotos.lerDoAluno(id));
    }
}
