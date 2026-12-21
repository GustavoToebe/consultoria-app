package br.com.treinos.api.exames;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.exames.ArquivoDeExameService.Original;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/** O que os dois controllers de exame têm em comum na borda HTTP: ler o multipart e devolver o original sem cache. */
final class ExameHttp {

    private ExameHttp() {
    }

    static byte[] bytes(MultipartFile arquivo) {
        try {
            return arquivo.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.", "ARQUIVO_ILEGIVEL");
        }
    }

    /** Laudo é dado de saúde: nunca em cache, nunca farejado como outro tipo, sempre como download. */
    static ResponseEntity<byte[]> paraDownload(Original original) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(original.contentType()))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", "attachment; filename=\"" + original.nomeDoArquivo() + "\"")
                .body(original.bytes());
    }
}
