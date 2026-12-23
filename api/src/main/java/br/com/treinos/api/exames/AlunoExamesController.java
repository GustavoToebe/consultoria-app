package br.com.treinos.api.exames;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.exames.ExameDtos.ExameEntrada;
import br.com.treinos.api.exames.ExameDtos.ExameResponse;
import br.com.treinos.api.exames.ExameDtos.ExamesResponse;
import br.com.treinos.api.exames.ExameDtos.SerieDoMarcador;
import br.com.treinos.api.leitura.LeituraDto;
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
 * "Meus exames": o aluno envia, vê e baixa os próprios (hasRole ALUNO, sempre o aluno da sessão). Só mexe no que ainda não foi
 * conferido pelo treinador (409 {@code EXAME_CONFERIDO}). O app não interpreta nenhum valor.
 */
@RestController
@RequestMapping("/aluno/exames")
public class AlunoExamesController {

    private final ExameService exames;
    private final ArquivoDeExameService arquivos;
    private final LimiteTentativas limite;
    private final LeituraDeExameService leituras;

    public AlunoExamesController(ExameService exames, ArquivoDeExameService arquivos, LimiteTentativas limite,
                                  LeituraDeExameService leituras) {
        this.leituras = leituras;
        this.exames = exames;
        this.arquivos = arquivos;
        this.limite = limite;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping
    public ExamesResponse listar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return exames.listar(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/marcadores")
    public List<SerieDoMarcador> historico(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return exames.historico(AlunoAppService.alunoDaSessao(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public ExameResponse criar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody ExameEntrada entrada) {
        return exames.criar(AlunoAppService.alunoDaSessao(eu), true, entrada);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PutMapping("/{exameId}")
    public ExameResponse alterar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId,
                                 @Valid @RequestBody ExameEntrada entrada) {
        return exames.alterar(AlunoAppService.alunoDaSessao(eu), exameId, true, entrada);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/{exameId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remover(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId) {
        exames.remover(AlunoAppService.alunoDaSessao(eu), exameId, true);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @PostMapping(value = "/{exameId}/arquivos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public ExameResponse anexar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId,
                                @RequestPart("arquivo") MultipartFile arquivo) {
        return arquivos.anexar(AlunoAppService.alunoDaSessao(eu), exameId, true, ExameHttp.bytes(arquivo));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/{exameId}/arquivos/{arquivoId}")
    public ResponseEntity<byte[]> baixar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId,
                                         @PathVariable UUID arquivoId) {
        return ExameHttp.paraDownload(arquivos.original(AlunoAppService.alunoDaSessao(eu), exameId, arquivoId));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/{exameId}/arquivos/{arquivoId}")
    public ExameResponse removerArquivo(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId,
                                        @PathVariable UUID arquivoId) {
        return exames.removerArquivo(AlunoAppService.alunoDaSessao(eu), exameId, arquivoId, true);
    }

    /** Lê o laudo antes de o exame existir: os arquivos não são guardados e nada é gravado. */
    @PreAuthorize("hasRole('ALUNO')")
    @IndisponivelNoTeste
    @PostMapping(value = "/leituras", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LeituraDto lerArquivos(@AuthenticationPrincipal UsuarioAutenticado eu,
                                  @RequestPart("arquivo") List<MultipartFile> laudo) {
        limite.leituraDeExame(eu.consultoriaId(), eu.usuarioId());
        return leituras.dosArquivos(eu, AlunoAppService.alunoDaSessao(eu), laudo.stream().map(ExameHttp::bytes).toList(), true);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @IndisponivelNoTeste
    @PostMapping("/{exameId}/ler")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LeituraDto ler(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID exameId) {
        limite.leituraDeExame(eu.consultoriaId(), eu.usuarioId());
        return leituras.doExame(eu, AlunoAppService.alunoDaSessao(eu), exameId, true);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/leituras/{leituraId}")
    public LeituraDto leitura(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID leituraId) {
        return leituras.buscar(eu, AlunoAppService.alunoDaSessao(eu), leituraId);
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/leituras/{leituraId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelarLeitura(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID leituraId) {
        leituras.cancelar(eu, AlunoAppService.alunoDaSessao(eu), leituraId);
    }
}
