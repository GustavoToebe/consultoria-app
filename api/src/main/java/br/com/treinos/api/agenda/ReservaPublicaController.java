package br.com.treinos.api.agenda;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.agenda.ReservaDtos.ConfirmacaoRequest;
import br.com.treinos.api.agenda.ReservaDtos.CredencialRequest;
import br.com.treinos.api.agenda.ReservaDtos.MinhaReserva;
import br.com.treinos.api.agenda.ReservaDtos.PaginaDaReserva;
import br.com.treinos.api.agenda.ReservaDtos.PedidoDeReserva;
import br.com.treinos.api.agenda.ReservaDtos.RemarcacaoRequest;
import br.com.treinos.api.agenda.ReservaDtos.ReservaConfirmada;
import br.com.treinos.api.agenda.ReservaDtos.ReservaRetida;
import br.com.treinos.api.auth.CodigoDeSeisDigitos;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.VerificacaoHumana;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.Formatos;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Reserva sem conta. A consultoria sai sempre do código do link (ou da credencial), no servidor; inexistente, revogado,
 * vencido ou de consultoria suspensa dão o mesmo 404. O limite por IP vem antes de qualquer consulta. A credencial viaja só
 * no corpo, nunca no caminho.
 */
@RestController
@RequestMapping("/publico/agenda")
public class ReservaPublicaController {

    private final ReservaBusca busca;
    private final ReservaPublicaService service;
    private final ReservaEmail emails;
    private final LimiteTentativas limite;
    private final VerificacaoHumana verificacao;

    public ReservaPublicaController(ReservaBusca busca, ReservaPublicaService service, ReservaEmail emails,
                                    LimiteTentativas limite, VerificacaoHumana verificacao) {
        this.busca = busca;
        this.service = service;
        this.emails = emails;
        this.limite = limite;
        this.verificacao = verificacao;
    }

    @PreAuthorize("permitAll()")
    @GetMapping("/{codigo}")
    public PaginaDaReserva pagina(@PathVariable String codigo, HttpServletRequest http) {
        limite.reservaConsulta(http.getRemoteAddr());
        return noLink(codigo, () -> service.pagina(codigo));
    }

    /** Separa o horário e manda o código ao e-mail informado. */
    @PreAuthorize("permitAll()")
    @PostMapping("/{codigo}")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public ReservaRetida pedir(@PathVariable String codigo, @RequestBody @Valid PedidoDeReserva pedido, HttpServletRequest http) {
        verificacao.exigir(pedido.turnstileToken(), http.getRemoteAddr());
        limite.reservaPedido(http.getRemoteAddr());
        String nome = pedido.nome().strip();
        if (nome.length() < 2) {
            throw new BadRequestException("Informe o nome com pelo menos 2 letras.");
        }
        String whatsapp = Formatos.telefone(pedido.whatsapp());
        String email = Emails.normalizar(pedido.email());
        // Os tetos por e-mail são conferidos no serviço, depois do Turnstile: token falso não gasta a cota de ninguém.
        var retida = noLink(codigo, () -> service.reter(codigo, pedido.inicio(), nome, whatsapp, email, pedido.anterior(),
                http.getRemoteAddr()));
        emails.enviar(retida.email());
        return new ReservaRetida(retida.reserva(), (int) CodigoDeSeisDigitos.VALIDADE.toMinutes());
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/{codigo}/confirmar")
    public ReservaConfirmada confirmar(@PathVariable String codigo, @RequestBody @Valid ConfirmacaoRequest request,
                                       HttpServletRequest http) {
        limite.reservaConfirmacao(http.getRemoteAddr());
        var confirmada = noLink(codigo, () -> service.confirmar(codigo, request.reserva(), request.codigo(), http.getRemoteAddr()))
                .orElseThrow(() -> new BadRequestException("Código inválido ou vencido. Confira ou peça outro.", "CODIGO_INVALIDO"));
        emails.enviar(confirmada.email());
        return new ReservaConfirmada(confirmada.credencial());
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/gerenciar")
    public MinhaReserva minha(@RequestBody @Valid CredencialRequest request, HttpServletRequest http) {
        limite.reservaGerenciar(http.getRemoteAddr());
        return naCredencial(request.credencial(), () -> service.minha(request.credencial()));
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/gerenciar/remarcar")
    public MinhaReserva remarcar(@RequestBody @Valid RemarcacaoRequest request, HttpServletRequest http) {
        limite.reservaGerenciar(http.getRemoteAddr());
        var feita = naCredencial(request.credencial(), () -> service.remarcar(request.credencial(), request.inicio()));
        emails.enviar(feita.email());
        return feita.reserva();
    }

    @PreAuthorize("permitAll()")
    @PostMapping("/gerenciar/cancelar")
    public MinhaReserva cancelar(@RequestBody @Valid CredencialRequest request, HttpServletRequest http) {
        limite.reservaGerenciar(http.getRemoteAddr());
        return naCredencial(request.credencial(), () -> service.cancelar(request.credencial()));
    }

    private <T> T noLink(String codigo, Supplier<T> acao) {
        return na(busca.consultoriaDoLink(codigo), acao);
    }

    private <T> T naCredencial(String credencial, Supplier<T> acao) {
        return na(busca.consultoriaDaCredencial(credencial), acao);
    }

    private static <T> T na(Optional<UUID> consultoria, Supplier<T> acao) {
        UUID id = consultoria.orElseThrow(() -> new NaoEncontradoException(ReservaPublicaService.LINK_INVALIDO));
        return TenantContext.executarComo(id, acao);
    }
}
