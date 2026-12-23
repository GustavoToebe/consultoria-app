package br.com.treinos.api.dominioemail;

import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.dominioemail.DominioDeEmailService.DominioRequest;
import br.com.treinos.api.dominioemail.DominioDeEmailService.DominioResponse;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Domínio de e-mail da própria consultoria: nenhuma rota recebe id de consultoria nem do domínio. */
@RestController
@ExigeDominioDeEmail
@IndisponivelNoTeste
@RequestMapping("/consultoria/dominio-de-email")
public class DominioDeEmailController {

    private static final String PERMISSAO = "hasAuthority('PERM_MARCA_ALTERAR')";

    private final DominioDeEmailService servico;

    public DominioDeEmailController(DominioDeEmailService servico) {
        this.servico = servico;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping
    public ResponseEntity<DominioResponse> obter() {
        return resposta(servico.obter());
    }

    @PreAuthorize(PERMISSAO)
    @PutMapping
    public ResponseEntity<DominioResponse> salvar(@Valid @RequestBody DominioRequest r) {
        return resposta(servico.salvar(r));
    }

    @PreAuthorize(PERMISSAO)
    @PostMapping("/verificar")
    public ResponseEntity<DominioResponse> verificar() {
        return resposta(servico.verificar());
    }

    @PreAuthorize(PERMISSAO)
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remover(@RequestParam(required = false) Long versao) {
        servico.remover(versao);
    }

    private static ResponseEntity<DominioResponse> resposta(DominioResponse corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
