package br.com.treinos.api.pagamentos;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.pagamentos.PagamentosDtos.AlunosEmAtraso;
import br.com.treinos.api.pagamentos.PagamentosDtos.Numeros;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaInadimplentes;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaInadimplentesPorAluno;
import br.com.treinos.api.pagamentos.PagamentosDtos.Painel;
import br.com.treinos.api.pagamentos.PagamentosDtos.VisaoGeralResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

/**
 * Painel, números, inadimplentes e exportação. Só agregados e a lista de quem deve; leitura com {@code FINANCEIRO_LER}
 * (as rotas que mostram aluno pedem também {@code ALUNO_LER}).
 */
@RestController
@ExigePagamentos
public class FinanceiroController {

    private static final String LER = "hasAuthority('PERM_FINANCEIRO_LER')";
    private static final String LER_COM_ALUNO = LER + " and hasAuthority('PERM_ALUNO_LER')";

    private final FinanceiroService financeiro;
    private final ExportacaoFinanceiraService exportacao;
    private final LimiteTentativas limite;

    public FinanceiroController(FinanceiroService financeiro, ExportacaoFinanceiraService exportacao, LimiteTentativas limite) {
        this.financeiro = financeiro;
        this.exportacao = exportacao;
        this.limite = limite;
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/numeros")
    public Numeros numeros(@RequestParam(defaultValue = "6") int meses) {
        return financeiro.numeros(meses);
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/painel")
    public Painel painel(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                         @RequestParam(defaultValue = "false") boolean meus,
                         @AuthenticationPrincipal UsuarioAutenticado eu) {
        return financeiro.painel(de, ate, br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/visao-geral")
    public VisaoGeralResponse visaoGeral(@RequestParam(defaultValue = "false") boolean meus,
                                         @AuthenticationPrincipal UsuarioAutenticado eu) {
        return financeiro.visaoGeral(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }

    @PreAuthorize(LER_COM_ALUNO)
    @GetMapping("/financeiro/inadimplentes/por-aluno")
    public PaginaInadimplentesPorAluno inadimplentesPorAluno(@RequestParam(defaultValue = "false") boolean meus,
                                                             @RequestParam(defaultValue = "0") int pagina,
                                                             @RequestParam(defaultValue = "DIAS") String ordem,
                                                             @AuthenticationPrincipal UsuarioAutenticado eu) {
        return financeiro.inadimplentesPorAluno(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()), pagina, ordem);
    }

    /** Formato antigo, por cobrança. Só para o app já instalado; sair quando não houver mais APK antigo. */
    @Deprecated
    @PreAuthorize(LER_COM_ALUNO)
    @GetMapping("/financeiro/inadimplentes")
    public PaginaInadimplentes inadimplentes(@RequestParam(defaultValue = "false") boolean meus,
                                             @RequestParam(defaultValue = "0") int pagina,
                                             @AuthenticationPrincipal UsuarioAutenticado eu) {
        return financeiro.inadimplentes(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()), pagina);
    }

    /** Quem tem cobrança aberta vencida. Só para o app já instalado (o novo usa {@code GET /alunos?emAtraso=true}); sair quando não houver mais APK antigo. */
    @Deprecated
    @PreAuthorize(LER_COM_ALUNO)
    @GetMapping("/financeiro/alunos-em-atraso")
    public AlunosEmAtraso alunosEmAtraso(@RequestParam(defaultValue = "false") boolean meus,
                                         @AuthenticationPrincipal UsuarioAutenticado eu) {
        return financeiro.alunosEmAtraso(br.com.treinos.api.alunos.AlunosDoEscopo.responsavel(meus, eu.usuarioId()));
    }

    /** CSV de cobranças (por vencimento) e lançamentos (por data); mostra o nome do aluno, por isso pede também ALUNO_LER. */
    @PreAuthorize(LER_COM_ALUNO)
    @GetMapping("/financeiro/exportacao")
    public ResponseEntity<byte[]> exportar(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                           @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return anexo(exportacao.exportar(de, ate));
    }

    /** CSV do extrato do período, com o mesmo acesso do extrato na tela (fechado para "só os próprios alunos"). */
    @PreAuthorize(LancamentoController.LER + " and hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/financeiro/exportacao/extrato")
    public ResponseEntity<byte[]> exportarExtrato(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                                  @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                                  @AuthenticationPrincipal UsuarioAutenticado eu) {
        limite.exportacaoDoExtrato(eu.usuarioId());
        return anexo(exportacao.exportarExtrato(de, ate));
    }

    /** CSV do resultado do mês: só categorias e totais, sem aluno. */
    @PreAuthorize(LancamentoController.LER)
    @GetMapping("/financeiro/exportacao/resultado")
    public ResponseEntity<byte[]> exportarResultado(@RequestParam(required = false) String mes,
                                                    @AuthenticationPrincipal UsuarioAutenticado eu) {
        limite.exportacaoDoResultado(eu.usuarioId());
        return anexo(exportacao.exportarResultado(mes));
    }

    private static ResponseEntity<byte[]> anexo(ExportacaoFinanceiraService.Csv csv) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + csv.nomeDoArquivo() + "\"")
                .cacheControl(CacheControl.noStore())
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(csv.conteudo());
    }
}
