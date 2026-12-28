package br.com.treinos.api.relatorio;

import br.com.treinos.api.relatorio.RelatorioDtos.Relatorio;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/** Relatório do aluno num período, para a prévia e o PDF da ficha. Nada é gravado nem publicado; aluno de outra consultoria = 404. */
@RestController
@RequestMapping("/alunos/{alunoId}/relatorio")
public class RelatorioDoAlunoController {

    private final RelatorioDoAlunoService relatorio;

    public RelatorioDoAlunoController(RelatorioDoAlunoService relatorio) {
        this.relatorio = relatorio;
    }

    /** {@code de} ausente = desde o início; {@code ate} ausente = hoje. */
    @PreAuthorize("hasAuthority('PERM_REGISTRO_LER')")
    @GetMapping
    public ResponseEntity<Relatorio> gerar(@PathVariable UUID alunoId,
                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
                                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(relatorio.gerar(alunoId, de, ate));
    }
}
