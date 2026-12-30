package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.LinkDoComprovante;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PagarRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoRequest;
import br.com.treinos.api.pagamentos.PagamentosDtos.LancamentoResponse;
import br.com.treinos.api.pagamentos.PagamentosDtos.PaginaLancamentos;
import br.com.treinos.api.pagamentos.PagamentosDtos.VersaoRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Lançamentos avulsos: ler com {@code FINANCEIRO_LER}; criar, editar e excluir com {@code FINANCEIRO_ALTERAR}, sempre com a
 * versão. Com a trava "só os próprios alunos", 403: as movimentações são da consultoria inteira.
 */
@RestController
@ExigePagamentos
public class LancamentoController {

    static final String LER = "hasAuthority('PERM_FINANCEIRO_LER') and !hasAuthority('ESCOPO_SO_ALUNOS_PROPRIOS')";
    static final String ALTERAR = LER + " and hasAuthority('PERM_FINANCEIRO_ALTERAR')";
    private static final String COMPROVANTE = "/financeiro/lancamentos/{id}/comprovante";

    private final LancamentoService lancamentos;

    private final ComprovanteService comprovantes;

    public LancamentoController(LancamentoService lancamentos, ComprovanteService comprovantes) {
        this.lancamentos = lancamentos;
        this.comprovantes = comprovantes;
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/lancamentos")
    public PaginaLancamentos listar(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                    @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
                                    @RequestParam(required = false) String tipo,
                                    @RequestParam(required = false) String busca,
                                    @RequestParam(defaultValue = "0") int pagina,
                                    HttpServletRequest http) {
        return lancamentos.listar(de, ate, tipo, categoriasDe(http), busca, pagina);
    }

    /** {@code categoria} repetida: lida crua, porque a categoria é texto livre e pode ter vírgula (o Spring a partiria). */
    private static List<String> categoriasDe(HttpServletRequest http) {
        String[] valores = http.getParameterValues("categoria");
        return valores == null ? List.of() : List.of(valores);
    }

    /** Categorias já usadas, para o filtro da lista. */
    @PreAuthorize(LER)
    @GetMapping("/financeiro/lancamentos/categorias")
    public List<String> categorias() {
        return lancamentos.categorias();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/lancamentos")
    public LancamentoResponse criar(@Valid @RequestBody LancamentoRequest r, @AuthenticationPrincipal UsuarioAutenticado eu) {
        return lancamentos.criar(r, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/lancamentos/{id}")
    public LancamentoResponse alterar(@PathVariable UUID id, @Valid @RequestBody LancamentoRequest r) {
        return lancamentos.alterar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/lancamentos/{id}/pagar")
    public LancamentoResponse pagar(@PathVariable UUID id, @Valid @RequestBody PagarRequest r) {
        return lancamentos.pagar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/lancamentos/{id}/desfazer-pagamento")
    public LancamentoResponse desfazerPagamento(@PathVariable UUID id, @Valid @RequestBody VersaoRequest r) {
        return lancamentos.desfazerPagamento(id, r);
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/financeiro/lancamentos/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id, @RequestParam Long versao,
                        @RequestParam(required = false) EscopoDoLancamento escopo) {
        lancamentos.excluir(id, versao, escopo);
    }

    /** PDF ou JPEG de até 5 MB; substitui o anterior. */
    @PreAuthorize(ALTERAR)
    @PostMapping(value = COMPROVANTE, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public LancamentoResponse anexar(@PathVariable UUID id, @RequestPart("arquivo") MultipartFile arquivo) throws IOException {
        return comprovantes.anexar(id, arquivo.getBytes());
    }

    /** O endereço de leitura curto, pedido no toque. */
    @PreAuthorize(LER)
    @GetMapping(COMPROVANTE)
    public LinkDoComprovante comprovante(@PathVariable UUID id) {
        return comprovantes.link(id);
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping(COMPROVANTE)
    public LancamentoResponse removerComprovante(@PathVariable UUID id) {
        return comprovantes.remover(id);
    }
}
