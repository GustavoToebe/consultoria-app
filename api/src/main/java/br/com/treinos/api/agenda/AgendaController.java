package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.AgendaDtos.AlunoOcupado;
import br.com.treinos.api.agenda.AgendaDtos.CancelamentoRequest;
import br.com.treinos.api.agenda.AgendaDtos.CompromissoRequest;
import br.com.treinos.api.agenda.AgendaDtos.CompromissoResponse;
import br.com.treinos.api.agenda.AgendaDtos.HistoricoDoCompromissoResponse;
import br.com.treinos.api.agenda.AgendaDtos.SituacaoDoAlunoRequest;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.security.UsuarioAutenticado;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/**
 * Agenda presencial da consultoria da sessão. Ler com {@code AGENDA_LER}; marcar, remarcar, cancelar e mudar a situação de
 * um aluno com {@code AGENDA_ALTERAR}. Compromisso, aluno ou responsável de outra consultoria = 404.
 */
@RestController
@RequestMapping("/agenda/compromissos")
public class AgendaController {

    private final AgendaService agenda;
    private final AlunosDoEscopo alunosDoEscopo;

    public AgendaController(AgendaService agenda, AlunosDoEscopo alunosDoEscopo) {
        this.agenda = agenda;
        this.alunosDoEscopo = alunosDoEscopo;
    }

    /**
     * {@code de}/{@code ate}: dias de Brasília (até 62); {@code situacao} pode repetir (compromissos em que algum aluno está
     * nela); {@code responsavel}: um membro; {@code busca}: nome de aluno ou local (com ela, até 366 dias).
     */
    @PreAuthorize("hasAuthority('PERM_AGENDA_LER')")
    @GetMapping
    public List<CompromissoResponse> listar(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate de,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate ate,
            @RequestParam(required = false) UUID responsavel,
            @RequestParam(required = false) List<String> situacao,
            @RequestParam(required = false) String busca) {
        // Trava "só os próprios alunos": só a agenda de quem pede (o compromisso aberto pelo id é conferido em TravaDosAlunosProprios).
        return agenda.listar(de, ate, AlunosDoEscopo.responsavelDoFiltro(responsavel), situacao, busca);
    }

    /**
     * Quais dos alunos já têm outro compromisso que sobrepõe o horário (só aviso, não bloqueia). {@code ignorar}: o próprio
     * compromisso, ao remarcar. Devolve só id e nome.
     */
    @PreAuthorize("hasAuthority('PERM_AGENDA_LER')")
    @GetMapping("/alunos-ocupados")
    public List<AlunoOcupado> alunosOcupados(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate data,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.TIME) LocalTime hora,
            @RequestParam int duracaoMinutos,
            @RequestParam List<UUID> alunoIds,
            @RequestParam(required = false) UUID ignorar) {
        alunosDoEscopo.exigirTodos(alunoIds);
        return agenda.alunosOcupados(data, hora, duracaoMinutos, alunoIds, ignorar);
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_LER')")
    @GetMapping("/{id}")
    public CompromissoResponse detalhe(@PathVariable UUID id) {
        return agenda.detalhe(id);
    }

    /** O histórico do compromisso (criado, remarcado, realizado, falta, cancelado, reativado), do mais antigo ao mais novo. */
    @PreAuthorize("hasAuthority('PERM_AGENDA_LER')")
    @GetMapping("/{id}/historico")
    public HistoricoDoCompromissoResponse historico(@PathVariable UUID id) {
        return agenda.historico(id);
    }

    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PostMapping
    public CompromissoResponse criar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody @Valid CompromissoRequest request) {
        alunosDoEscopo.exigirTodos(request.alunoIds());
        return agenda.criar(request, eu.usuarioId());
    }

    /**
     * {@code escopo} (padrão {@code ESTA}): numa série, {@code SEGUINTES} ou {@code TODAS} aplicam o pedido às outras
     * ocorrências ainda não terminadas/começadas; num compromisso avulso só {@code ESTA} (senão 400).
     */
    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PutMapping("/{id}")
    public CompromissoResponse alterar(@PathVariable UUID id, @RequestBody @Valid CompromissoRequest request,
                                       @RequestParam(defaultValue = "ESTA") EscopoDaSerie escopo) {
        alunosDoEscopo.exigirTodos(request.alunoIds());
        return agenda.alterar(id, request, escopo);
    }

    /**
     * Exclui o compromisso já cancelado, com o {@code escopo} da série. 409 {@code COMPROMISSO_NAO_CANCELADO},
     * {@code COMPROMISSO_COM_PRESENCA}, {@code AVISO_DE_CANCELAMENTO_NAO_VISTO} ou {@code NADA_A_EXCLUIR}.
     */
    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@PathVariable UUID id, @RequestParam Long versao,
                        @RequestParam(defaultValue = "ESTA") EscopoDaSerie escopo) {
        agenda.excluir(id, versao, escopo);
    }

    /** Cancelar o compromisso inteiro ou reabri-lo ({@code {cancelado, versao}}), com o {@code escopo} da série. */
    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PostMapping("/{id}/situacao")
    public CompromissoResponse situacao(@PathVariable UUID id, @RequestBody @Valid CancelamentoRequest request,
                                        @RequestParam(defaultValue = "ESTA") EscopoDaSerie escopo) {
        return agenda.alterarCancelamento(id, request.cancelado(), request.versao(), escopo);
    }

    /** A situação de um aluno no compromisso ({@code {situacao, versao}}), com o {@code escopo} da série. */
    @PreAuthorize("hasAuthority('PERM_AGENDA_ALTERAR')")
    @PostMapping("/{id}/alunos/{alunoId}/situacao")
    public CompromissoResponse situacaoDoAluno(@PathVariable UUID id, @PathVariable UUID alunoId,
                                               @RequestBody @Valid SituacaoDoAlunoRequest request,
                                               @RequestParam(defaultValue = "ESTA") EscopoDaSerie escopo) {
        return agenda.alterarSituacaoDoAluno(id, alunoId, request.situacao(), request.versao(), escopo);
    }
}
