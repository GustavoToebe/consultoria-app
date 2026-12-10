package br.com.treinos.api.equipe;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.auth.CodigoIndisponivelException;
import br.com.treinos.api.auth.SessaoHttp;
import br.com.treinos.api.auth.dto.OtpDtos;
import br.com.treinos.api.auth.dto.LoginResponse;
import br.com.treinos.api.security.DestinoCliente;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
@RestController
public class ConviteEquipePublicoController {
    private final ConviteEquipePublicoService convites;
    private final LimiteTentativas limite;
    private final SessaoHttp sessao;
    private final ConviteEquipeEmail email;
    public ConviteEquipePublicoController(ConviteEquipePublicoService convites,LimiteTentativas limite,SessaoHttp sessao,ConviteEquipeEmail email) {
        this.convites=convites;this.limite=limite;this.sessao=sessao;this.email=email;
    }
    /**
     * Para a tela de aceite: marca da consultoria, papel, e-mail convidado mascarado e se o aceite pede o código. O código vem no corpo
     * (nunca no caminho); 404 igual para qualquer código inválido.
     */
    @PostMapping("/publico/convites-equipe/consultar")
    public EquipeDtos.ConviteEquipePublico consultar(@RequestBody @Valid EquipeDtos.ConsultarConviteRequest r,HttpServletRequest http) {
        limite.conviteEquipeConsulta(http.getRemoteAddr());
        return convites.consultar(r.codigo());
    }
    /**
     * Manda o código de 6 dígitos do aceite ao e-mail do convite (o corpo só leva o código do convite: o destino nunca vem do cliente).
     * 202 {@code {"aceito":true}}; convite inválido, vencido, aceito ou do sistema, o 404 de sempre; reenvio antes de 60 s, 429 com
     * {@code Retry-After}; sem e-mail de verdade, 503 {@code CODIGO_INDISPONIVEL}. Conta no limite por IP do aceite.
     */
    @PostMapping("/publico/convites-equipe/enviar-codigo") @ResponseStatus(HttpStatus.ACCEPTED)
    public OtpDtos.Aceito enviarCodigo(@RequestBody @Valid EquipeDtos.ConsultarConviteRequest r,HttpServletRequest http) {
        limite.convite(http.getRemoteAddr());
        if(!email.codigoDisponivel()) throw new CodigoIndisponivelException();
        var gerado=convites.gerarCodigo(r.codigo()); // transação fechada: o envio não segura conexão do banco
        email.enviarCodigo(gerado.email(),gerado.codigo(),gerado.consultoriaId());
        return OtpDtos.Aceito.SIM;
    }
    /** Aceite com o código, a senha e o código de 6 dígitos do e-mail no corpo; a mesma regra e o mesmo 404 da consulta para código inválido, vencido ou já aceito. */
    @PostMapping("/publico/convites-equipe/aceitar")
    public LoginResponse aceitar(@RequestBody @Valid EquipeDtos.AceitarRequest r,HttpServletRequest http,HttpServletResponse resposta) {
        limite.convite(http.getRemoteAddr());var cliente=DestinoCliente.de(http);
        return sessao.responder(convites.aceitar(r.codigo(),r.senha(),r.codigoEmail()),cliente,resposta);
    }
}
