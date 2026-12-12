package br.com.treinos.api.contratos;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.contratos.ContratoDtos.ArquivarModeloRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.contratos.ContratoDtos.ImportarDocxResponse;
import br.com.treinos.api.contratos.ContratoDtos.ModeloRequest;
import br.com.treinos.api.contratos.ContratoDtos.ModeloResponse;
import br.com.treinos.api.contratos.ContratoDtos.PreviaDoModelo;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Modelos de contrato (D4a): ler com {@code CONTRATO_LER}; criar, editar, arquivar e ver a prévia com {@code CONTRATO_ALTERAR}.
 * Só a equipe. O texto do modelo nunca vai a log.
 */
@RestController
@ExigeContratos
public class ContratoModeloController {

    private static final String LER = "hasAuthority('PERM_CONTRATO_LER')";
    private static final String ALTERAR = "hasAuthority('PERM_CONTRATO_ALTERAR')";

    private final ContratoModeloService modelos;
    private final LimiteTentativas limites;

    public ContratoModeloController(ContratoModeloService modelos, LimiteTentativas limites) {
        this.modelos = modelos;
        this.limites = limites;
    }

    @PreAuthorize(LER)
    @GetMapping("/contratos/modelos")
    public List<ModeloResponse> listar() {
        return modelos.listar();
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/contratos/modelos")
    @ResponseStatus(HttpStatus.CREATED)
    public ModeloResponse criar(@RequestBody ModeloRequest r) {
        return modelos.criar(r);
    }

    @PreAuthorize(ALTERAR)
    @PutMapping("/contratos/modelos/{id}")
    public ModeloResponse alterar(@PathVariable UUID id, @RequestBody ModeloRequest r) {
        return modelos.alterar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/contratos/modelos/{id}/arquivar")
    public ModeloResponse arquivar(@PathVariable UUID id, @RequestBody ArquivarModeloRequest r) {
        return modelos.arquivar(id, r);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping("/contratos/modelos/{id}/previa")
    public PreviaDoModelo previa(@PathVariable UUID id) {
        return modelos.previa(id);
    }

    @PreAuthorize(ALTERAR)
    @PostMapping(value = "/contratos/modelos/importar-docx", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ImportarDocxResponse> importarDocx(@AuthenticationPrincipal UsuarioAutenticado eu,
            @RequestPart(value = "arquivo", required = false) MultipartFile arquivo) {
        limites.importacaoDeContrato(eu.usuarioId());
        if (arquivo == null) {
            throw ImportadorDocxContrato.docxInvalido();
        }
        byte[] bytes;
        try {
            bytes = arquivo.getBytes();
        } catch (IOException e) {
            throw ImportadorDocxContrato.docxInvalido();
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(modelos.importarDocx(arquivo.getOriginalFilename(), bytes));
    }

    /**
     * Mesmo corpo e mesma resposta do Word; o PDF não é gravado. Limites em {@link ImportadorPdfContrato}; o balde por usuário
     * (429) vale para o Word e o PDF juntos, e 2 leituras de PDF por vez na API (503 {@code PDF_IMPORTACAO_OCUPADA}).
     */
    @PreAuthorize(ALTERAR)
    @PostMapping(value = "/contratos/modelos/importar-pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ImportarDocxResponse> importarPdf(@AuthenticationPrincipal UsuarioAutenticado eu,
            @RequestPart(value = "arquivo", required = false) MultipartFile arquivo) {
        limites.importacaoDeContrato(eu.usuarioId());
        String invalido = "Não foi possível ler este PDF. Verifique se é um arquivo PDF válido.";
        if (arquivo == null || arquivo.getSize() > ImportadorPdfContrato.MAX_BYTES) {
            throw ImportadorPdfContrato.invalido(invalido);
        }
        byte[] bytes;
        try {
            bytes = arquivo.getBytes();
        } catch (IOException e) {
            throw ImportadorPdfContrato.invalido(invalido);
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(modelos.importarPdf(arquivo.getOriginalFilename(), bytes));
    }
}
