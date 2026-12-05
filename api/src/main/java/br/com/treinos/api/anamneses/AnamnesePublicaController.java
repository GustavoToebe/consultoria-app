package br.com.treinos.api.anamneses;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.anamneses.AnamneseDtos.AnamnesePublica;
import br.com.treinos.api.anamneses.AnamneseDtos.ConsultarPublicaRequest;
import br.com.treinos.api.anamneses.AnamneseDtos.EnviarPublicaRequest;
import br.com.treinos.api.anamneses.AnamneseDtos.FotoPublicaCriada;
import br.com.treinos.api.auth.LimiteTentativas;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

/**
 * Página pública da anamnese por link de uso único (sem login). O código do link ({@code APP_URL/anamnese#codigo=...}) vai só no corpo,
 * no campo do multipart ou no cabeçalho {@code X-Anamnese-Codigo}: nunca no caminho nem na query (log de acesso, histórico, prévia de
 * link). Tudo {@code no-store}. {@code consultar} devolve só a marca, o primeiro nome e as perguntas: nunca respostas salvas nem dado do
 * cadastro. O código morre ao enviar (pelo link ou logado), dispensar e anonimizar; código inexistente ou já usado: o mesmo 404. Limite
 * por IP separado para consulta, envio e fotos ({@link LimiteTentativas}, 429 + {@code Retry-After}).
 */
@RestController
@RequestMapping("/publico/anamneses")
public class AnamnesePublicaController {

    static final String CABECALHO_DO_CODIGO = "X-Anamnese-Codigo";

    private final AnamnesePublicaService anamneses;
    private final LimiteTentativas limite;

    public AnamnesePublicaController(AnamnesePublicaService anamneses, LimiteTentativas limite) {
        this.anamneses = anamneses;
        this.limite = limite;
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/consultar")
    public ResponseEntity<AnamnesePublica> consultar(@RequestBody @Valid ConsultarPublicaRequest r, HttpServletRequest http) {
        limite.anamnesePublicaConsulta(http.getRemoteAddr());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(anamneses.consultar(r.codigo()));
    }

    /** Imagem de pergunta ou opção citada na versão da anamnese do código ({@code no-store}). */
    @PreAuthorize("permitAll()")
    @PostMapping("/imagens/{imagemId}")
    public ResponseEntity<byte[]> imagem(@PathVariable UUID imagemId, @RequestBody @Valid ConsultarPublicaRequest r,
                                         HttpServletRequest http) {
        limite.anamnesePublicaConsulta(http.getRemoteAddr());
        return anamneses.imagem(r.codigo(), imagemId).resposta();
    }

    /** O mesmo, por GET, com o código no cabeçalho (serve a quem prefere buscar a imagem sem corpo). */
    @PreAuthorize("permitAll()")
    @GetMapping("/imagens/{imagemId}")
    public ResponseEntity<byte[]> imagemPorCabecalho(@PathVariable UUID imagemId,
                                                     @RequestHeader(value = CABECALHO_DO_CODIGO, required = false) String codigo,
                                                     HttpServletRequest http) {
        limite.anamnesePublicaConsulta(http.getRemoteAddr());
        return anamneses.imagem(codigo, imagemId).resposta();
    }

    /** Foto pendente da anamnese do código: JPEG sem metadados, até 1 MB, no máximo 12 por anamnese. O código vai no campo {@code codigo}. */
    @PreAuthorize("permitAll()")
    @PostMapping(value = "/fotos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<FotoPublicaCriada> subirFoto(@RequestPart("codigo") String codigo,
                                                       @RequestPart("arquivo") MultipartFile arquivo, HttpServletRequest http) {
        limite.anamnesePublicaFoto(http.getRemoteAddr());
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(anamneses.subirFoto(codigo, arquivo.getBytes()));
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("permitAll()")
    @DeleteMapping("/fotos/{fotoId}")
    public ResponseEntity<Void> removerFoto(@PathVariable UUID fotoId,
                                            @RequestHeader(value = CABECALHO_DO_CODIGO, required = false) String codigo,
                                            HttpServletRequest http) {
        limite.anamnesePublicaFoto(http.getRemoteAddr());
        anamneses.removerFoto(codigo, fotoId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/enviar")
    public ResponseEntity<Void> enviar(@RequestBody @Valid EnviarPublicaRequest r, HttpServletRequest http) {
        limite.anamnesePublicaEnvio(http.getRemoteAddr());
        anamneses.enviar(r);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
}
