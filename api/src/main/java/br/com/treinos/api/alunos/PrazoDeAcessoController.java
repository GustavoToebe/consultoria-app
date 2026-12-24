package br.com.treinos.api.alunos;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

/** Prazo de acesso do aluno (teste ou liberação por fora). A trava "só os próprios alunos" vale pelo caminho. */
@RestController
public class PrazoDeAcessoController {

    public record PrazoDeAcessoRequest(LocalDate ate, PoliticaDeAcesso.Origem origem) {
    }

    private final PrazoDeAcessoService prazos;

    public PrazoDeAcessoController(PrazoDeAcessoService prazos) {
        this.prazos = prazos;
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_LER')")
    @GetMapping("/alunos/{id}/acesso-ate")
    public PrazoDeAcessoService.AcessoDoAluno ler(@PathVariable UUID id) {
        return prazos.ler(id);
    }

    @PreAuthorize("hasAuthority('PERM_ALUNO_CONVITE')")
    @PutMapping("/alunos/{id}/acesso-ate")
    public PrazoDeAcessoService.AcessoDoAluno definir(@PathVariable UUID id, @RequestBody PrazoDeAcessoRequest request) {
        return prazos.definir(id, request.ate(), request.origem());
    }
}
