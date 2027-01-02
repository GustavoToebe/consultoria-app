package br.com.treinos.api.posts;

import br.com.treinos.api.agente.ExigeAgente;
import br.com.treinos.api.posts.PostDtos.Aprendizado;
import br.com.treinos.api.posts.PostDtos.PrevisaoDoAprendizado;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * "Ensinar com os seus posts". Gasta créditos e o resultado vira combinado da consultoria, por isso as três permissões: sem
 * {@code MARCA_ALTERAR} a pessoa pagaria e não conseguiria confirmar (o salvar é o {@code PUT /agente/como-eu-trabalho/POSTS}).
 * 503 com o assistente desligado.
 */
@RestController
@ExigeAgente
public class AprendizadoController {

    private static final String PERMISSAO = "hasAuthority('PERM_POST_ALTERAR') and hasAuthority('PERM_AGENTE_USAR') "
            + "and hasAuthority('PERM_MARCA_ALTERAR')";

    private final AprendizadoService aprendizado;

    public AprendizadoController(AprendizadoService aprendizado) {
        this.aprendizado = aprendizado;
    }

    @PreAuthorize(PERMISSAO)
    @GetMapping("/posts/aprendizado/previsao")
    public PrevisaoDoAprendizado previsao(@RequestParam(defaultValue = "0") int caracteres,
                                          @RequestParam(defaultValue = "0") int prints) {
        return aprendizado.previsao(caracteres, prints);
    }

    /** Campos {@code legenda} e {@code arquivo} repetidos. O mapa, e não a lista, para a vírgula não partir uma legenda só. */
    @PreAuthorize(PERMISSAO)
    @PostMapping(value = "/posts/aprendizado", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Aprendizado ler(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestParam MultiValueMap<String, String> campos,
                           @RequestPart(name = "arquivo", required = false) List<MultipartFile> arquivos) throws IOException {
        List<byte[]> prints = new ArrayList<>();
        // Acima do teto nem lê os bytes: a recusa sai pela contagem.
        for (MultipartFile arquivo : arquivos == null ? List.<MultipartFile>of() : arquivos) {
            prints.add(prints.size() < AprendizadoService.MAXIMO_DE_POSTS ? arquivo.getBytes() : new byte[0]);
        }
        return aprendizado.ler(eu, campos.getOrDefault("legenda", List.of()), prints);
    }
}
