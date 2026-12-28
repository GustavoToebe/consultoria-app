package br.com.treinos.api.automacoes;

import br.com.treinos.api.automacoes.AutomacoesDtos.EnviarRequest;
import br.com.treinos.api.automacoes.AutomacoesDtos.Entrega;
import br.com.treinos.api.automacoes.AutomacoesDtos.FiltroDoHistorico;
import br.com.treinos.api.automacoes.AutomacoesDtos.Pagina;
import br.com.treinos.api.automacoes.AutomacoesDtos.Proximos;
import br.com.treinos.api.automacoes.AutomacoesDtos.RegraRequest;
import br.com.treinos.api.automacoes.AutomacoesDtos.RegraResponse;
import br.com.treinos.api.automacoes.AutomacoesDtos.ResolverRequest;
import br.com.treinos.api.automacoes.AutomacoesDtos.ResponderRequest;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.push.PushDeReengajamento;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

/**
 * Automações. As regras falam com todos os alunos em nome da consultoria: a mesma regra do aviso para quem sumiu
 * ({@code MARCA_ALTERAR} e perfil Administrador, para ler e para mudar). A caixa leva resposta do aluno, que pode trazer dado de
 * saúde: ler pede {@code ALUNO_LER}, {@code ALUNO_SENSIVEL_LER} e {@code REGISTRO_LER}; enviar e responder, também
 * {@code REGISTRO_REAGIR}. As rotas do aluno ficam em
 * {@link AlunoAutomacoesController}.
 */
@RestController
public class AutomacoesController {

    private static final String REGRAS = "hasAuthority('PERM_MARCA_ALTERAR')";
    private static final String LER = "hasAuthority('PERM_ALUNO_LER') and hasAuthority('PERM_ALUNO_SENSIVEL_LER') "
            + "and hasAuthority('PERM_REGISTRO_LER')";
    private static final String RESPONDER = LER + " and hasAuthority('PERM_REGISTRO_REAGIR')";

    private final AutomacoesService automacoes;
    private final MarcaService marcas;
    private final PushDeReengajamento push;

    public AutomacoesController(AutomacoesService automacoes, MarcaService marcas, PushDeReengajamento push) {
        this.automacoes = automacoes;
        this.marcas = marcas;
        this.push = push;
    }

    @PreAuthorize(REGRAS)
    @GetMapping("/automacoes/regras")
    public List<RegraResponse> regras(@AuthenticationPrincipal UsuarioAutenticado eu) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.regras();
    }

    @PreAuthorize(REGRAS)
    @GetMapping("/automacoes/regras/{id}/proximos")
    public Proximos proximos(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.proximos(id);
    }

    @PreAuthorize(REGRAS)
    @PostMapping("/automacoes/regras")
    public RegraResponse criar(@AuthenticationPrincipal UsuarioAutenticado eu, @Valid @RequestBody RegraRequest r) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.criar(r);
    }

    @PreAuthorize(REGRAS)
    @PutMapping("/automacoes/regras/{id}")
    public RegraResponse salvar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                @Valid @RequestBody RegraRequest r) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.salvar(id, r);
    }

    @PreAuthorize(REGRAS)
    @PostMapping("/automacoes/regras/{id}/ativar")
    public RegraResponse ativar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.ativar(id);
    }

    @PreAuthorize(REGRAS)
    @PostMapping("/automacoes/regras/{id}/pausar")
    public RegraResponse pausar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        marcas.exigirAdministrador(eu.usuarioId());
        return automacoes.pausar(id);
    }

    @PreAuthorize(REGRAS)
    @DeleteMapping("/automacoes/regras/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void excluir(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id) {
        marcas.exigirAdministrador(eu.usuarioId());
        automacoes.excluir(id);
    }

    @PreAuthorize(LER)
    @GetMapping("/automacoes/revisar")
    public Pagina revisar(@RequestParam(defaultValue = "0") int pagina) {
        return automacoes.paraRevisar(pagina);
    }

    @PreAuthorize(LER)
    @GetMapping("/automacoes/historico")
    public Pagina historico(@RequestParam(defaultValue = "TODAS") FiltroDoHistorico filtro,
                            @RequestParam(defaultValue = "0") int pagina) {
        return automacoes.historico(filtro, pagina);
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/automacoes/entregas/{id}/enviar")
    public Entrega enviar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id, @Valid @RequestBody EnviarRequest r) {
        return avisar(automacoes.enviar(id, r.texto(), eu.usuarioId()));
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/automacoes/entregas/{id}/resolver")
    public Entrega resolver(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id, @RequestBody ResolverRequest r) {
        return automacoes.resolver(id, r.manual(), eu.usuarioId());
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/automacoes/entregas/{id}/vista")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void vista(@PathVariable UUID id) {
        automacoes.vista(id);
    }

    @PreAuthorize(RESPONDER)
    @PostMapping("/automacoes/entregas/{id}/respostas")
    public Entrega responder(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                             @Valid @RequestBody ResponderRequest r) {
        return avisar(automacoes.responder(id, r, eu.usuarioId()));
    }

    /** Depois do commit; à noite a mensagem fica no app e o celular não toca. */
    private Entrega avisar(AutomacoesService.Feito feito) {
        if (feito.celular() != null && RotinaDeAutomacoes.emHorario(LocalTime.now(Fuso.BRASILIA).getHour())) {
            push.avisarMensagem(TenantContext.get(), feito.celular());
        }
        return feito.entrega();
    }
}
