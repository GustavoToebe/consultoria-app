package br.com.treinos.api.consultoria;

import br.com.treinos.api.consultoria.MarcaService.ConsultoriaResponse;
import br.com.treinos.api.consultoria.MarcaService.MarcaRequest;
import br.com.treinos.api.conta.ExigeFuncionalidade;
import br.com.treinos.api.conta.IndisponivelNoTeste;
import br.com.treinos.api.conta.RecursosDoApp;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.plataforma.comum.web.BadRequestException;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** Marca da consultoria do treinador logado (a consultoria vem sempre da sessão). */
@RestController
@RequestMapping("/consultoria")
public class MarcaController {

    private final MarcaService marcas;

    public MarcaController(MarcaService marcas) {
        this.marcas = marcas;
    }

    @PreAuthorize("hasAuthority('PERM_TREINO_LER') or hasAuthority('PERM_DIETA_LER') or hasAuthority('PERM_MODELO_LER') or hasAuthority('PERM_MARCA_ALTERAR')")
    @GetMapping
    public ConsultoriaResponse consultoria(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return marcas.consultoria(eu.consultoriaId());
    }

    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @PutMapping("/marca")
    public ConsultoriaResponse alterarMarca(@AuthenticationPrincipal UsuarioAutenticado eu,
                                           @RequestBody @Valid MarcaRequest request) {
        marcas.exigirAdministrador(eu.usuarioId());
        return marcas.alterarMarca(eu.consultoriaId(), request);
    }

    /** A mesma autorização de quem grava metodologia ({@code PUT /receitas/{id}/conteudo}). */
    @PreAuthorize("hasAuthority('PERM_MODELO_ALTERAR')")
    @PutMapping("/alunos-anotam-aquecimento")
    public ConsultoriaResponse alterarAlunosAnotamAquecimento(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                             @RequestBody @Valid MarcaService.AlunosAnotamAquecimentoRequest request) {
        return marcas.alterarAlunosAnotamAquecimento(eu.consultoriaId(), request.alunosAnotamAquecimento());
    }

    // Só o PUT: o interceptor deixa GET e DELETE livres, então a consultoria que perde o PDF segue lendo o que já configurou.
    @ExigeFuncionalidade(RecursosDoApp.FUNCIONALIDADE_PDF)
    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @PutMapping("/documentos-pdf")
    public ConsultoriaResponse alterarDocumentosPdf(@AuthenticationPrincipal UsuarioAutenticado eu,
                                                    @RequestBody @Valid DocumentosPdfRequest request) {
        marcas.exigirAdministrador(eu.usuarioId());
        return marcas.alterarDocumentosPdf(eu.consultoriaId(), request);
    }

    // {@code escura=true}: a segunda logo, para fundo escuro.
    // Enviar ou trocar a logo fica para depois da assinatura; remover (DELETE) segue livre no teste.
    @IndisponivelNoTeste
    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @PutMapping(value = "/marca/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public MarcaPublica enviarLogo(@AuthenticationPrincipal UsuarioAutenticado eu,
                                   @RequestPart("arquivo") MultipartFile arquivo,
                                   @RequestParam(defaultValue = "false") boolean escura) {
        marcas.exigirAdministrador(eu.usuarioId());
        try {
            return marcas.enviarLogo(eu.consultoriaId(), arquivo.getBytes(), escura);
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("hasAuthority('PERM_MARCA_ALTERAR')")
    @DeleteMapping("/marca/logo")
    public MarcaPublica removerLogo(@AuthenticationPrincipal UsuarioAutenticado eu,
                                    @RequestParam(defaultValue = "false") boolean escura) {
        marcas.exigirAdministrador(eu.usuarioId());
        return marcas.removerLogo(eu.consultoriaId(), escura);
    }
}
