package br.com.treinos.api.fotos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.security.UsuarioAutenticado;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.UUID;

/**
 * Fotos antigas do aluno (migração de outra plataforma), lado da equipe. Enviar e remover exigem a permissão própria
 * {@code FOTO_HISTORICA_ALTERAR}; ver os bytes, a mesma de qualquer foto de corpo. A lista vem na linha do tempo
 * ({@code GET /alunos/{alunoId}/fotos}, origem {@code HISTORICO}). Foto de corpo é dado sensível: nunca em cache.
 */
@RestController
public class FotoHistoricaController {

    public record FotoHistoricaCriada(UUID id) { }

    private static final String LE_FOTOS = "hasAuthority('PERM_ATUALIZACAO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')";
    private static final String ALTERA_FOTOS = "hasAuthority('PERM_FOTO_HISTORICA_ALTERAR') and " + LE_FOTOS;

    private final FotoHistoricaService historicas;

    public FotoHistoricaController(FotoHistoricaService historicas) {
        this.historicas = historicas;
    }

    /** {@code data} (AAAA-MM-DD, não futura) e {@code posicao} ({@link PosicaoDaFoto}) vão como parâmetros, junto do arquivo. */
    @PreAuthorize(ALTERA_FOTOS)
    @PostMapping(value = "/alunos/{alunoId}/fotos/historicas", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public FotoHistoricaCriada enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID alunoId,
                                      @RequestParam("data") String data, @RequestParam("posicao") String posicao,
                                      @RequestPart("arquivo") MultipartFile arquivo) {
        try {
            return new FotoHistoricaCriada(historicas.enviar(eu, alunoId, data, posicao, arquivo.getBytes()));
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize(ALTERA_FOTOS)
    @DeleteMapping("/alunos/{alunoId}/fotos/historicas/{fotoId}")
    public ResponseEntity<Void> remover(@PathVariable UUID alunoId, @PathVariable UUID fotoId) {
        historicas.remover(alunoId, fotoId);
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(LE_FOTOS)
    @GetMapping("/alunos/{alunoId}/fotos/historicas/{fotoId}")
    public ResponseEntity<byte[]> ver(@PathVariable UUID alunoId, @PathVariable UUID fotoId) {
        return RespostaDeFoto.de(historicas.lerDoTreinador(alunoId, fotoId));
    }
}
