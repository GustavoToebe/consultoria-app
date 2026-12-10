package br.com.treinos.api.comunicacao.layouts;

import br.com.treinos.api.comunicacao.layouts.LayoutDtos.LayoutRequest;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.LayoutResponse;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.PreVisualizarLayoutRequest;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.PreVisualizarLayoutResponse;
import br.com.treinos.api.comunicacao.layouts.LayoutDtos.TagLayoutResponse;
import br.com.treinos.api.comunicacao.tags.TipoEnvio;
import br.com.treinos.api.comunicacao.tags.TipoLayout;
import br.com.treinos.api.whatsapp.WhatsAppDtos.CatalogoMetaResponse;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Layouts de comunicação da consultoria (WhatsApp, WhatsApp Oficial, E-mail e Impressão).
 * Todas as respostas usam {@code Cache-Control: no-store}.
 */
@RestController
@RequestMapping("/layouts")
public class LayoutEnvioController {

    private final LayoutEnvioService servico;

    public LayoutEnvioController(LayoutEnvioService servico) {
        this.servico = servico;
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_LER')")
    @GetMapping
    public ResponseEntity<List<LayoutResponse>> listar(
            @RequestParam(required = false) TipoLayout tipoLayout,
            @RequestParam(required = false) TipoEnvio tipoEnvio,
            @RequestParam(required = false) Boolean ativo,
            @RequestParam(required = false) String busca) {
        return ok(servico.listar(tipoLayout, tipoEnvio, ativo, busca));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_LER') or hasAuthority('PERM_ALUNO_LER') "
            + "or hasAuthority('PERM_INSCRICAO_LER') or hasAuthority('PERM_FINANCEIRO_LER') "
            + "or hasAuthority('PERM_CONTRATO_LER') or hasAuthority('PERM_ANAMNESE_LER') "
            + "or hasAuthority('PERM_SATISFACAO_LER') or hasAuthority('PERM_AGENDA_LER')")
    @GetMapping("/ativos")
    public ResponseEntity<List<LayoutResponse>> listarAtivos(
            @RequestParam(required = false) TipoLayout tipoLayout,
            @RequestParam(required = false) TipoEnvio tipoEnvio) {
        return ok(servico.listarAtivos(tipoLayout, tipoEnvio));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_LER')")
    @GetMapping("/tags")
    public ResponseEntity<List<TagLayoutResponse>> tags(@RequestParam TipoLayout tipoLayout) {
        return ok(servico.tags(tipoLayout));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_LER')")
    @PostMapping("/pre-visualizar")
    public ResponseEntity<PreVisualizarLayoutResponse> preVisualizar(@RequestBody PreVisualizarLayoutRequest r) {
        return ok(servico.preVisualizar(r));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_ALTERAR') and hasAuthority('PERM_WHATSAPP_ALTERAR')")
    @GetMapping("/whatsapp-oficial/templates")
    public ResponseEntity<CatalogoMetaResponse> templatesWhatsAppOficial() {
        return ok(servico.templatesWhatsAppOficial());
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_LER')")
    @GetMapping("/{id}")
    public ResponseEntity<LayoutResponse> obterPorId(@PathVariable UUID id) {
        return ok(servico.obterPorId(id));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_ALTERAR')")
    @PostMapping
    public ResponseEntity<LayoutResponse> criar(@RequestBody LayoutRequest r) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(servico.criar(r));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_ALTERAR')")
    @PutMapping("/{id}")
    public ResponseEntity<LayoutResponse> atualizar(@PathVariable UUID id, @RequestBody LayoutRequest r) {
        return ok(servico.atualizar(id, r));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_ALTERAR')")
    @PostMapping("/{id}/padrao")
    public ResponseEntity<LayoutResponse> definirPadrao(@PathVariable UUID id,
                                                        @RequestParam(required = false) Long versao) {
        return ok(servico.definirPadrao(id, versao));
    }

    @PreAuthorize("hasAuthority('PERM_LAYOUT_ALTERAR')")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id, @RequestParam(required = false) Long versao) {
        servico.excluir(id, versao);
    }

    private static <T> ResponseEntity<T> ok(T corpo) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(corpo);
    }
}
