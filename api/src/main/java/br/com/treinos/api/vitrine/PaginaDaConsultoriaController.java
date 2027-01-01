package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AlunoAutorizado;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacoesDaEquipeResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ConsultoriaResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.EscolhaDasAvaliacoesRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.OrdemDaPaginaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.PublicacaoDaConsultoriaRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoDaEquipe;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * A página da consultoria, pela equipe: o que ela escreve, o que aparece e em que ordem. Não há rota que escreva, mude ou apague
 * nota ou texto de avaliação. Os resultados de um aluno vivem sob {@code /alunos/{alunoId}}, onde a trava dos próprios alunos vale.
 */
@RestController
@ExigeVitrine
@ExigeMarketplace
public class PaginaDaConsultoriaController {

    private final PaginaDaConsultoriaService pagina;

    public PaginaDaConsultoriaController(PaginaDaConsultoriaService pagina) {
        this.pagina = pagina;
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER')")
    @GetMapping("/vitrine/consultoria")
    public ConsultoriaResponse ler() {
        return pagina.ler();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @PutMapping("/vitrine/consultoria")
    public ConsultoriaResponse salvar(@RequestBody ConsultoriaRequest request) {
        return pagina.salvar(request);
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @PutMapping("/vitrine/consultoria/publicacao")
    public ConsultoriaResponse publicar(@RequestBody PublicacaoDaConsultoriaRequest request) {
        return pagina.publicar(request.publicada());
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER')")
    @GetMapping("/vitrine/consultoria/capa")
    public ResponseEntity<byte[]> capa() {
        return RespostaDeFoto.de(pagina.capaDaEquipe());
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @PutMapping(value = "/vitrine/consultoria/capa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ConsultoriaResponse trocarCapa(@RequestPart("arquivo") MultipartFile arquivo) {
        try {
            return pagina.gravarCapa(arquivo.getBytes());
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @DeleteMapping("/vitrine/consultoria/capa")
    public ResponseEntity<Void> removerCapa() {
        pagina.removerCapa();
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER')")
    @GetMapping("/vitrine/consultoria/avaliacoes")
    public AvaliacoesDaEquipeResponse avaliacoes() {
        return pagina.avaliacoesDaEquipe();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @PutMapping("/vitrine/consultoria/avaliacoes")
    public ResponseEntity<Void> escolher(@RequestBody EscolhaDasAvaliacoesRequest request) {
        pagina.escolher(request.avaliacoes());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/vitrine/consultoria/autorizados")
    public List<AlunoAutorizado> autorizados() {
        return pagina.autorizados();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER') and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/vitrine/consultoria/resultados")
    public List<ResultadoDaEquipe> resultados() {
        return pagina.listarResultados();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @PutMapping("/vitrine/consultoria/resultados/ordem")
    public ResponseEntity<Void> ordenar(@RequestBody OrdemDaPaginaRequest request) {
        pagina.ordenarResultados(request.ids());
        return ResponseEntity.noContent().build();
    }

    /** Lê fotos do aluno: as mesmas permissões da comparação de fotos, além de mexer na vitrine. */
    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR') and hasAuthority('PERM_ATUALIZACAO_LER') "
            + "and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @PostMapping("/alunos/{alunoId}/vitrine-resultados")
    public ResponseEntity<ResultadoDaEquipe> criar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID alunoId,
                                                   @RequestBody ResultadoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(pagina.criarResultado(eu, alunoId, request));
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')")
    @GetMapping("/alunos/{alunoId}/vitrine-resultados/{id}/imagem")
    public ResponseEntity<byte[]> imagem(@PathVariable UUID alunoId, @PathVariable UUID id) {
        return RespostaDeFoto.de(pagina.imagemDoResultado(alunoId, id));
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @DeleteMapping("/alunos/{alunoId}/vitrine-resultados/{id}")
    public ResponseEntity<Void> apagar(@PathVariable UUID alunoId, @PathVariable UUID id) {
        pagina.apagarResultado(alunoId, id);
        return ResponseEntity.noContent().build();
    }
}
