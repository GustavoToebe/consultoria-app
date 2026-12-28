package br.com.treinos.api.avaliacoes;

import br.com.treinos.api.avaliacoes.ColetaDtos.Coleta;
import br.com.treinos.api.avaliacoes.ColetaDtos.EnvioRequest;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.fotos.FotosDaAvaliacaoService;
import br.com.treinos.api.fotos.VistaDaFoto;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

/** A coleta e as fotos de avaliação do próprio aluno (sempre o da sessão; nunca id de aluno no caminho). */
@RestController
public class ColetaAlunoController {

    private final ColetaDeAvaliacaoService coletas;
    private final FotosDaAvaliacaoService fotos;

    public ColetaAlunoController(ColetaDeAvaliacaoService coletas, FotosDaAvaliacaoService fotos) {
        this.coletas = coletas;
        this.fotos = fotos;
    }

    /** 204 quando não há coleta para agora. */
    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/coleta-de-avaliacao")
    public ResponseEntity<Coleta> aberta(@AuthenticationPrincipal UsuarioAutenticado eu) {
        Coleta c = coletas.doAluno(AlunoAppService.alunoDaSessao(eu));
        return c == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(c);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping(value = "/aluno/coleta-de-avaliacao/{id}/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ColetaDtos.FotoCriada subirFoto(@PathVariable UUID id, @RequestParam VistaDaFoto vista,
                                           @RequestPart("arquivo") MultipartFile arquivo,
                                           @AuthenticationPrincipal UsuarioAutenticado eu) {
        return new ColetaDtos.FotoCriada(coletas.adicionarFoto(AlunoAppService.alunoDaSessao(eu), id, vista,
                ColetaController.bytes(arquivo)));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/aluno/coleta-de-avaliacao/{id}/fotos/{fotoId}")
    public ResponseEntity<Void> removerFoto(@PathVariable UUID id, @PathVariable UUID fotoId,
                                            @AuthenticationPrincipal UsuarioAutenticado eu) {
        coletas.removerFoto(AlunoAppService.alunoDaSessao(eu), id, fotoId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping("/aluno/coleta-de-avaliacao/{id}/enviar")
    public ResponseEntity<Void> enviar(@PathVariable UUID id, @RequestBody EnvioRequest r,
                                       @AuthenticationPrincipal UsuarioAutenticado eu) {
        coletas.enviar(AlunoAppService.alunoDaSessao(eu), id, r);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/avaliacao-fotos/{fotoId}")
    public ResponseEntity<byte[]> foto(@PathVariable UUID fotoId, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return ColetaController.jpeg(fotos.ler(AlunoAppService.alunoDaSessao(eu), fotoId, f -> true));
    }
}
