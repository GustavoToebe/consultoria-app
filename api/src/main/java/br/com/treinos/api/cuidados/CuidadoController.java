package br.com.treinos.api.cuidados;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.cuidados.CuidadoDtos.AlergenosDaDieta;
import br.com.treinos.api.cuidados.CuidadoDtos.AlertasDoTreino;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoRequest;
import br.com.treinos.api.cuidados.CuidadoDtos.CuidadoResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.LiberacaoResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.LiberacoesResponse;
import br.com.treinos.api.cuidados.CuidadoDtos.ResolverRequest;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.exames.RegrasDoExame;
import br.com.treinos.api.cuidados.CuidadoDtos.ParaRevisar;
import br.com.treinos.api.cuidados.CuidadoDtos.RevisaoRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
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
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Cuidados de saúde e liberações médicas, pela equipe; as rotas do próprio aluno estão no {@link AlunoCuidadoController}. */
@RestController
public class CuidadoController {

    private static final String LER = "hasAuthority('PERM_ALUNO_SENSIVEL_LER')";
    private static final String ALTERAR = "hasAuthority('PERM_ALUNO_SENSIVEL_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_ALTERAR')";

    private final CuidadoService cuidados;
    private final LiberacaoMedicaService liberacoes;
    private final AlertasDaDietaService alertas;
    private final AlertasDoTreinoService treino;

    public CuidadoController(CuidadoService cuidados, LiberacaoMedicaService liberacoes, AlertasDaDietaService alertas,
                             AlertasDoTreinoService treino) {
        this.treino = treino;
        this.alertas = alertas;
        this.cuidados = cuidados;
        this.liberacoes = liberacoes;
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{alunoId}/cuidados")
    public List<CuidadoResponse> listar(@PathVariable UUID alunoId) {
        return cuidados.listar(alunoId);
    }

    /** O aviso na dieta aparece para quem a lê; o motivo, só com ALUNO_SENSIVEL_LER (o corte é aqui, no servidor). */
    @PreAuthorize("hasAuthority('PERM_DIETA_LER')")
    @GetMapping("/alunos/{alunoId}/cuidados/alimentos")
    public AlergenosDaDieta alimentos(@PathVariable UUID alunoId) {
        return alertas.paraEquipe(alunoId, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_LER')")
    @GetMapping("/alunos/{alunoId}/cuidados/exercicios")
    public AlertasDoTreino exercicios(@PathVariable UUID alunoId) {
        return treino.paraEquipe(alunoId, AcessoAtual.pode("ALUNO_SENSIVEL_LER"));
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/alunos/{alunoId}/cuidados")
    public CuidadoResponse criar(@PathVariable UUID alunoId, @RequestBody @Valid CuidadoRequest request,
                                 @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.criar(alunoId, request, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/alunos/{alunoId}/cuidados/{id}")
    public CuidadoResponse alterar(@PathVariable UUID alunoId, @PathVariable UUID id, @RequestBody @Valid CuidadoRequest request,
                                   @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.alterar(alunoId, id, request, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/alunos/{alunoId}/cuidados/{id}/resolver")
    public CuidadoResponse resolver(@PathVariable UUID alunoId, @PathVariable UUID id, @RequestBody @Valid ResolverRequest request,
                                    @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.resolver(alunoId, id, request, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/alunos/{alunoId}/cuidados/{id}")
    public ResponseEntity<Void> excluir(@PathVariable UUID alunoId, @PathVariable UUID id) {
        cuidados.excluir(alunoId, id);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/alunos/{alunoId}/cuidados/{id}/confirmar")
    public CuidadoResponse confirmar(@PathVariable UUID alunoId, @PathVariable UUID id, @RequestBody @Valid RevisaoRequest request,
                                     @AuthenticationPrincipal UsuarioAutenticado eu) {
        return cuidados.confirmar(alunoId, id, request, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/alunos/{alunoId}/cuidados/{id}/descartar")
    public ResponseEntity<Void> descartar(@PathVariable UUID alunoId, @PathVariable UUID id, @RequestBody @Valid RevisaoRequest request,
                                          @AuthenticationPrincipal UsuarioAutenticado eu) {
        cuidados.descartar(alunoId, id, request, eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(LER)
    @GetMapping("/cuidados/para-revisar")
    public List<ParaRevisar> paraRevisar() {
        return cuidados.paraRevisar();
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{alunoId}/liberacoes-medicas")
    public LiberacoesResponse liberacoes(@PathVariable UUID alunoId) {
        return liberacoes.listar(alunoId);
    }

    /** Multipart: {@code data}, {@code validade}, {@code arquivo} e {@code pedidoId}, todos opcionais, mas data ou arquivo tem de vir. */
    @PreAuthorize(ALTERAR)
    @PostMapping(value = "/alunos/{alunoId}/liberacoes-medicas", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public LiberacaoResponse registrarLiberacao(
            @PathVariable UUID alunoId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate data,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate validade,
            @RequestPart(name = "arquivo", required = false) MultipartFile arquivo,
            @RequestParam(required = false) UUID pedidoId,
            @AuthenticationPrincipal UsuarioAutenticado eu) {
        return liberacoes.registrar(alunoId, data, validade, bytes(arquivo), pedidoId, eu.usuarioId());
    }

    @PreAuthorize(LER)
    @GetMapping("/alunos/{alunoId}/liberacoes-medicas/{id}/arquivo")
    public ResponseEntity<byte[]> anexo(@PathVariable UUID alunoId, @PathVariable UUID id) {
        var anexo = liberacoes.anexo(alunoId, id);
        // Dado de saúde: nunca em cache, nunca farejado como outro tipo, sempre como download.
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(RegrasDoExame.contentType(anexo.tipo())))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", "attachment; filename=\"liberacao." + RegrasDoExame.extensao(anexo.tipo()) + "\"")
                .body(anexo.bytes());
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/alunos/{alunoId}/liberacoes-medicas/{id}")
    public ResponseEntity<Void> excluirLiberacao(@PathVariable UUID alunoId, @PathVariable UUID id) {
        liberacoes.excluir(alunoId, id);
        return ResponseEntity.noContent().build();
    }

    private static byte[] bytes(MultipartFile arquivo) {
        if (arquivo == null) {
            return null;
        }
        try {
            return arquivo.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.", "ARQUIVO_ILEGIVEL");
        }
    }
}
