package br.com.treinos.api.cep;

import br.com.treinos.api.auth.CadastroTreinadorService;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/**
 * Busca de CEP do cadastro público de treinador (passo Endereço), sem login: a {@code /enderecos/cep/consultar} exige sessão e
 * quem se cadastra ainda não tem. Mesmo serviço, mesmo cache, mesmas respostas (400 {@code CEP_INVALIDO}, 404
 * {@code CEP_NAO_ENCONTRADO}, 503 {@code CEP_INDISPONIVEL}: o app segue com o endereço digitado) e o mesmo limite por IP
 * ({@link LimiteTentativas#cepConsulta}, 429 com {@code Retry-After}). Com o cadastro fechado responde 404, como o cadastro: assim
 * não vira um repasse público do serviço de CEP. O CEP vai no corpo e nunca a log.
 */
@RestController
public class CepDoCadastroController {

    private final CepService cep;
    private final LimiteTentativas limite;
    private final CadastroTreinadorService cadastro;

    public CepDoCadastroController(CepService cep, LimiteTentativas limite, CadastroTreinadorService cadastro) {
        this.cep = cep;
        this.limite = limite;
        this.cadastro = cadastro;
    }

    @PostMapping("/publico/cadastro-treinador/cep")
    public EnderecoDoCep buscar(@Valid @RequestBody CepController.ConsultaDeCep consulta, HttpServletRequest http) {
        if (!cadastro.aberto()) {
            throw new NaoEncontradoException("Cadastro de treinador fechado.");
        }
        limite.cepConsulta(http.getRemoteAddr());
        return cep.buscar(consulta.cep());
    }
}
