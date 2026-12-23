package br.com.treinos.api.exames;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.exames.ExameDtos.ExameEntrada;
import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.ExamesResponse;
import br.com.treinos.api.exames.ExameDtos.LeituraProposta;
import br.com.treinos.api.exames.ExameDtos.SerieDoMarcador;
import br.com.treinos.api.exames.ExameDtos.SugestoesResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/**
 * Exames de sangue do aluno, lado da equipe. Dado de saúde: além da permissão do exame exige a dos dados sensíveis. Fica sob
 * {@code /alunos/{alunoId}}, então a trava "só os próprios alunos" e o 404 de outra consultoria valem sem código extra.
 */
@RestController
@RequestMapping("/alunos/{alunoId}/exames")
public class ExameTreinadorController {

    private static final String LER = "hasAuthority('PERM_EXAME_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')";
    private static final String ALTERAR = "hasAuthority('PERM_EXAME_ALTERAR') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')";

    private final ExameService exames;
    private final ArquivoDeExameService arquivos;
    private final LimiteTentativas limite;

    public ExameTreinadorController(ExameService exames, ArquivoDeExameService arquivos, LimiteTentativas limite) {
        this.exames = exames;
        this.arquivos = arquivos;
        this.limite = limite;
    }

    @PreAuthorize(LER)
    @GetMapping
    public ExamesResponse listar(@PathVariable UUID alunoId) {
        return exames.listar(alunoId);
    }

    @PreAuthorize(LER)
    @GetMapping("/marcadores")
    public List<SerieDoMarcador> historico(@PathVariable UUID alunoId) {
        return exames.historico(alunoId);
    }

    /** Laboratórios e marcadores já usados na consultoria, para o formulário sugerir (nenhum valor, nenhum aluno). */
    @PreAuthorize(LER)
    @GetMapping("/sugestoes")
    public SugestoesResponse sugestoes(@PathVariable UUID alunoId) {
        return exames.sugestoes(alunoId);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExameResponse criar(@PathVariable UUID alunoId, @Valid @RequestBody ExameEntrada entrada) {
        return exames.criar(alunoId, false, entrada);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/{exameId}")
    public ExameResponse alterar(@PathVariable UUID alunoId, @PathVariable UUID exameId, @Valid @RequestBody ExameEntrada entrada) {
        return exames.alterar(alunoId, exameId, false, entrada);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/{exameId}/conferir")
    public ExameResponse conferir(@PathVariable UUID alunoId, @PathVariable UUID exameId) {
        return exames.conferir(alunoId, exameId);
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/{exameId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remover(@PathVariable UUID alunoId, @PathVariable UUID exameId) {
        exames.remover(alunoId, exameId, false);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping(value = "/{exameId}/arquivos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ExameResponse anexar(@PathVariable UUID alunoId, @PathVariable UUID exameId, @RequestPart("arquivo") MultipartFile arquivo) {
        return arquivos.anexar(alunoId, exameId, false, ExameHttp.bytes(arquivo));
    }

    @PreAuthorize(LER)
    @GetMapping("/{exameId}/arquivos/{arquivoId}")
    public ResponseEntity<byte[]> baixar(@PathVariable UUID alunoId, @PathVariable UUID exameId, @PathVariable UUID arquivoId) {
        return ExameHttp.paraDownload(arquivos.original(alunoId, exameId, arquivoId));
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/{exameId}/arquivos/{arquivoId}")
    public ExameResponse removerArquivo(@PathVariable UUID alunoId, @PathVariable UUID exameId, @PathVariable UUID arquivoId) {
        return exames.removerArquivo(alunoId, exameId, arquivoId, false);
    }

    /** Pede à IA uma proposta de valores; nada é gravado até quem confere salvar pelo {@code PUT}. */
    @PreAuthorize(ALTERAR)
    @IndisponivelNoTeste
    @PostMapping("/{exameId}/ler")
    public LeituraProposta ler(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID alunoId, @PathVariable UUID exameId) {
        limite.leituraDeExame(eu.consultoriaId(), eu.usuarioId());
        return arquivos.lerComIa(alunoId, exameId, false);
    }
}
