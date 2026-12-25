package br.com.treinos.api.leitura;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.SaudeNaIa;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.importacao.assistida.LeitorDoPlano;
import br.com.treinos.api.migracao.ExigeMigracaoAssistida;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

/**
 * A leitura única dos editores de treino, dieta e mobilidade: responde na hora com o id e o app consulta até ficar pronta.
 * Cada alvo pede a permissão de quem edita ({@code MODELO_ALTERAR} vale nos três). O exame tem rotas próprias.
 */
@ExigeMigracaoAssistida
@RestController
@RequestMapping("/leituras")
public class LeituraController {

    private static final String QUEM_EDITA = "hasAuthority('PERM_TREINO_ALTERAR') or hasAuthority('PERM_DIETA_ALTERAR') "
            + "or hasAuthority('PERM_MODELO_ALTERAR')";

    private final Leituras leituras;
    private final LeitorDoPlano leitor;
    private final LimiteTentativas limites;

    private final AlunosDoEscopo escopo;
    private final SaudeNaIa saudeNaIa;

    public LeituraController(Leituras leituras, LeitorDoPlano leitor, LimiteTentativas limites, AlunosDoEscopo escopo,
                             SaudeNaIa saudeNaIa) {
        this.escopo = escopo;
        this.saudeNaIa = saudeNaIa;
        this.leituras = leituras;
        this.leitor = leitor;
        this.limites = limites;
    }

    @IndisponivelNoTeste
    @PreAuthorize(QUEM_EDITA)
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    public LeituraDto criar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam Alvo alvo,
                            @RequestParam(required = false) String texto,
                            @RequestPart(required = false) MultipartFile arquivo,
                            @RequestParam(required = false) UUID alunoId,
                            @RequestParam(defaultValue = "false") boolean modelo) throws IOException {
        if (alvo == Alvo.EXAME) {
            throw new BadRequestException("Alvo inválido.", "ALVO_INVALIDO");
        }
        String doAlvo = permissaoDo(alvo);
        if (!AcessoAtual.pode("MODELO_ALTERAR")) {
            AcessoAtual.exigir(doAlvo);
        }
        // sem dizer de quem é, o texto de um aluno passaria por fora do portão
        if (alunoId == null && !modelo) {
            throw new BadRequestException("Informe o aluno, ou que o plano é um modelo.", "ALUNO_OU_MODELO");
        }
        if (alunoId != null) {
            escopo.exigir(alunoId);
            saudeNaIa.impedimentoDe(alunoId); // de outra consultoria é 404 já no pedido
        }
        limites.leituraUnica(eu.consultoriaId(), eu.usuarioId());
        // no editor de um aluno, o texto dele só vai à IA pelo portão do dado de saúde, conferido na hora de ler
        var trabalho = leitor.preparar(alvo, texto, arquivo, AcessoAtual.pode("ERGOGENICO_LER"), () -> alunoId == null ? null
                : saudeNaIa.impedimentoDe(alunoId).map(SaudeNaIa.Impedimento::motivo).orElse(null));
        return leituras.iniciar(alvo, eu.usuarioId(), alunoId,
                codigos -> codigos.contains(doAlvo) || codigos.contains("MODELO_ALTERAR"), trabalho);
    }

    @PreAuthorize(QUEM_EDITA)
    @GetMapping("/{id}")
    public ResponseEntity<LeituraDto> buscar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(leituras.buscar(id, eu.usuarioId(), LeituraController::minha));
    }

    @PreAuthorize(QUEM_EDITA)
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        leituras.cancelar(id, eu.usuarioId(), LeituraController::minha);
    }

    /** Só as dos editores, e só enquanto a pessoa ainda edita aquele alvo. */
    private static boolean minha(Leitura l) {
        return l.getAlvo() != Alvo.EXAME && (AcessoAtual.pode("MODELO_ALTERAR") || AcessoAtual.pode(permissaoDo(l.getAlvo())));
    }

    private static String permissaoDo(Alvo alvo) {
        return alvo == Alvo.DIETA ? "DIETA_ALTERAR" : "TREINO_ALTERAR";
    }
}
