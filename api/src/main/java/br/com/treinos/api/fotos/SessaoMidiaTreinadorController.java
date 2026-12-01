package br.com.treinos.api.fotos;

import br.com.treinos.api.fotos.SessaoMidiaDtos.LinkDoVideo;
import br.com.treinos.api.fotos.SessaoMidiaDtos.MidiasResponse;
import br.com.treinos.api.retorno.ExigeRetorno;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Fotos e vídeo do treino concluído, lado do treinador: só leitura. Foto e vídeo podem mostrar o corpo do aluno: além da permissão
 * das sessões concluídas ({@code REGISTRO_LER}), exigem a das fotos de atualização ({@code ALUNO_SENSIVEL_LER}); sem ela, 403 e
 * nenhuma URL (decisão do Gustavo, 30/11). Aluno ou treino de outra consultoria = 404.
 */
@ExigeRetorno
@RestController
@RequestMapping("/alunos/{alunoId}/sessoes-concluidas/{sessaoId}/midias")
public class SessaoMidiaTreinadorController {

    private static final String LER = "hasAuthority('PERM_REGISTRO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER')";

    private final SessaoMidiaService midias;

    public SessaoMidiaTreinadorController(SessaoMidiaService midias) {
        this.midias = midias;
    }

    @PreAuthorize(LER)
    @GetMapping
    public MidiasResponse listar(@PathVariable UUID alunoId, @PathVariable UUID sessaoId) {
        return midias.listarDoTreinador(alunoId, sessaoId);
    }

    @PreAuthorize(LER)
    @GetMapping("/{midiaId}/arquivo")
    public ResponseEntity<byte[]> arquivo(@PathVariable UUID alunoId, @PathVariable UUID sessaoId, @PathVariable UUID midiaId) {
        return RespostaDeFoto.de(midias.arquivoDoTreinador(alunoId, sessaoId, midiaId));
    }

    @PreAuthorize(LER)
    @GetMapping("/{midiaId}/link")
    public ResponseEntity<LinkDoVideo> link(@PathVariable UUID alunoId, @PathVariable UUID sessaoId, @PathVariable UUID midiaId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(midias.linkDoTreinador(alunoId, sessaoId, midiaId));
    }
}
