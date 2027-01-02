package br.com.treinos.api.ciclo;

import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.plataforma.comum.web.ForbiddenException;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

import static org.springframework.http.HttpStatus.NO_CONTENT;

/**
 * Levar embora e apagar o que a própria aluna registrou. Fica fora do {@link ExigeCiclo} de propósito: com o módulo desligado, os dados
 * continuam guardados e continuam sendo dela (LGPD).
 */
@RestController
public class CicloDadosDaAlunaController {

    private final CicloMenstrualService ciclo;

    public CicloDadosDaAlunaController(CicloMenstrualService ciclo) {
        this.ciclo = ciclo;
    }

    @PreAuthorize("hasRole('ALUNO')")
    @DeleteMapping("/aluno/ciclo")
    @ResponseStatus(NO_CONTENT)
    public void apagarTudo(@AuthenticationPrincipal UsuarioAutenticado eu) {
        ciclo.apagarTudo(aluno(eu));
    }

    @PreAuthorize("hasRole('ALUNO')")
    @GetMapping("/aluno/ciclo/exportacao")
    public ResponseEntity<CicloDtos.CicloExportado> exportar(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ciclo.exportar(aluno(eu)));
    }

    private static UUID aluno(UsuarioAutenticado eu) {
        if (eu.alunoId() == null) {
            throw new ForbiddenException("Acesso negado.");
        }
        return eu.alunoId();
    }
}
