package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasDefinidas;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContasResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DadosCompletos;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DefinirContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ItensSemContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PadraoRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.PaginaTransferencias;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TransferenciaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TransferenciaResponse;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Contas, "onde cai cada recebimento" e transferências, com as mesmas permissões dos lançamentos. */
@RestController
@ExigePagamentos
public class ContaFinanceiraController {

    private static final String LER = LancamentoController.LER;
    private static final String ALTERAR = LancamentoController.ALTERAR;

    private final ContaFinanceiraService contas;
    private final TransferenciaService transferencias;

    public ContaFinanceiraController(ContaFinanceiraService contas, TransferenciaService transferencias) {
        this.contas = contas;
        this.transferencias = transferencias;
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/contas")
    public ContasResponse listar() {
        return contas.listar();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas")
    public ContaResponse criar(@Valid @RequestBody ContaRequest r) {
        return contas.criar(r);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/contas/{id}")
    public ContaResponse alterar(@PathVariable UUID id, @Valid @RequestBody ContaRequest r) {
        return contas.alterar(id, r);
    }

    /** POST (e não GET) para não valer para quem só lê nem para a sessão de suporte. */
    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas/{id}/dados")
    public DadosCompletos dados(@PathVariable UUID id) {
        return contas.dados(id);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas/{id}/arquivar")
    public ContaResponse arquivar(@PathVariable UUID id) {
        return contas.arquivar(id, true);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas/{id}/desarquivar")
    public ContaResponse desarquivar(@PathVariable UUID id) {
        return contas.arquivar(id, false);
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/financeiro/contas/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id, @RequestParam Long versao) {
        contas.excluir(id, versao);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/contas/padroes")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void definirPadrao(@Valid @RequestBody PadraoRequest r) {
        contas.definirPadrao(r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas/{id}/definir-sem-conta")
    public ContasDefinidas definirSemConta(@PathVariable UUID id, @Valid @RequestBody DefinirContaRequest r) {
        return contas.definirSemConta(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/contas/{id}/definir-sem-conta-itens")
    public ContasDefinidas definirSemContaNosItens(@PathVariable UUID id, @Valid @RequestBody ItensSemContaRequest r) {
        return contas.definirSemContaNosItens(id, r);
    }

    @PreAuthorize(LER)
    @GetMapping("/financeiro/transferencias")
    public PaginaTransferencias transferencias(@RequestParam(defaultValue = "0") int pagina) {
        return transferencias.listar(pagina);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/financeiro/transferencias")
    public TransferenciaResponse transferir(@Valid @RequestBody TransferenciaRequest r,
                                            @AuthenticationPrincipal UsuarioAutenticado eu) {
        return transferencias.criar(r, eu.usuarioId());
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/financeiro/transferencias/{id}")
    public TransferenciaResponse alterarTransferencia(@PathVariable UUID id, @Valid @RequestBody TransferenciaRequest r) {
        return transferencias.alterar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @DeleteMapping("/financeiro/transferencias/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluirTransferencia(@PathVariable UUID id, @RequestParam Long versao) {
        transferencias.excluir(id, versao);
    }
}
