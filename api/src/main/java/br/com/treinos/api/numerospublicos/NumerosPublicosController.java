package br.com.treinos.api.numerospublicos;

import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.numerospublicos.NumerosPublicosRepositorio.Numeros;
import br.com.treinos.api.web.NaoEncontradoException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Contador do site, sem login: só o total de treinadores e de alunos ativos, nunca nada por consultoria. Desligado por padrão
 * ({@code TREINOS_NUMEROS_PUBLICOS_HABILITADO}), responde 404. A landing ({@code www}) lê por GET sem credencial
 * ({@code SecurityConfig}). Falha vira 5xx, nunca zero.
 */
@RestController
@RequestMapping(NumerosPublicosController.CAMINHO)
public class NumerosPublicosController {

    public static final String CAMINHO = "/publico/numeros";

    private final NumerosPublicosService numeros;
    private final LimiteTentativas limite;
    private final boolean habilitado;

    public NumerosPublicosController(NumerosPublicosService numeros, LimiteTentativas limite,
                                     @Value("${treinos.numeros-publicos.habilitado:false}") boolean habilitado) {
        this.numeros = numeros;
        this.limite = limite;
        this.habilitado = habilitado;
    }

    @PreAuthorize("permitAll()")
    @GetMapping
    public Numeros consultar(HttpServletRequest http) {
        if (!habilitado) {
            throw new NaoEncontradoException("Não encontrado.");
        }
        limite.numerosPublicos(http.getRemoteAddr());
        return numeros.atuais();
    }
}
