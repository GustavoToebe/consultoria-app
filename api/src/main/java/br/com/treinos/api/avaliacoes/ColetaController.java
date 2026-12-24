package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.avaliacoes.ColetaDtos.Coleta;
import br.com.treinos.api.avaliacoes.ColetaDtos.Configuracao;
import br.com.treinos.api.avaliacoes.ColetaDtos.IncorporarRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.Link;
import br.com.treinos.api.avaliacoes.ColetaDtos.PedidoRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.VersaoRequest;
import br.com.treinos.api.fotos.FotosDaAvaliacaoService;
import br.com.treinos.api.fotos.VistaDaFoto;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Blocos do formulário, coleta e fotos da avaliação, pela equipe. Mesmas permissões da avaliação: ler com
 * {@code ALUNO_SENSIVEL_LER}; alterar com ela e {@code ALUNO_SENSIVEL_ALTERAR}. De outra consultoria = 404.
 */
@RestController
public class ColetaController {

    private static final String LER = "hasAuthority('PERM_ALUNO_SENSIVEL_LER')";
    private static final String ALTERAR = "hasAuthority('PERM_ALUNO_SENSIVEL_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_ALTERAR')";

    private final ColetaDeAvaliacaoService coletas;
    private final AvaliacaoFisicaService avaliacoes;
    private final FotosDaAvaliacaoService fotos;

    public ColetaController(ColetaDeAvaliacaoService coletas, AvaliacaoFisicaService avaliacoes, FotosDaAvaliacaoService fotos) {
        this.coletas = coletas;
        this.avaliacoes = avaliacoes;
        this.fotos = fotos;
    }

    @PreAuthorize(LER)
    @GetMapping("/avaliacao-configuracao")
    public Configuracao configuracao() {
        return coletas.configuracao();
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/avaliacao-configuracao")
    public Configuracao configurar(@RequestBody Configuracao r) {
        return coletas.configurar(r);
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{alunoId}/coletas-de-avaliacao")
    public List<Coleta> listar(@PathVariable UUID alunoId) {
        return coletas.listar(alunoId);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/alunos/{alunoId}/coletas-de-avaliacao")
    public Coleta pedir(@PathVariable UUID alunoId, @RequestBody PedidoRequest r, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return coletas.pedir(alunoId, r, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/coletas-de-avaliacao/{id}/link")
    public ResponseEntity<Link> gerarLink(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(coletas.gerarLink(id));
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/coletas-de-avaliacao/{id}/cancelar")
    public Coleta cancelar(@PathVariable UUID id, @RequestBody VersaoRequest r, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return coletas.cancelar(id, r.versao(), eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/coletas-de-avaliacao/{id}/recusar")
    public Coleta recusar(@PathVariable UUID id, @RequestBody VersaoRequest r, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return coletas.recusarEnvio(id, r.versao(), eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/coletas-de-avaliacao/{id}/incorporar")
    public Coleta incorporar(@PathVariable UUID id, @RequestBody IncorporarRequest r,
                             @AuthenticationPrincipal UsuarioAutenticado eu) {
        return coletas.incorporar(id, r, eu.usuarioId());
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{alunoId}/avaliacao-fotos/{fotoId}")
    public ResponseEntity<byte[]> foto(@PathVariable UUID alunoId, @PathVariable UUID fotoId) {
        return jpeg(fotos.ler(alunoId, fotoId, f -> true));
    }

    /** Só foto de avaliação: a da coleta é do aluno até a revisão. */
    @PreAuthorize(ALTERAR)
    @DeleteMapping("/alunos/{alunoId}/avaliacao-fotos/{fotoId}")
    public ResponseEntity<Void> removerFoto(@PathVariable UUID alunoId, @PathVariable UUID fotoId) {
        fotos.remover(alunoId, fotoId, f -> f.avaliacaoId() != null);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping(value = "/avaliacoes-fisicas/{id}/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ColetaDtos.FotoCriada subirFoto(@PathVariable UUID id, @RequestParam VistaDaFoto vista,
                                           @RequestPart("arquivo") MultipartFile arquivo) {
        return new ColetaDtos.FotoCriada(avaliacoes.adicionarFoto(id, vista, bytes(arquivo)));
    }

    static byte[] bytes(MultipartFile arquivo) {
        try {
            return arquivo.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    static ResponseEntity<byte[]> jpeg(byte[] bytes) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(MediaType.IMAGE_JPEG).body(bytes);
    }
}
