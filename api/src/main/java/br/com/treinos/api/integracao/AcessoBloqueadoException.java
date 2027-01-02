package br.com.treinos.api.integracao;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ForbiddenException;

import java.util.List;
import java.util.stream.Stream;

/**
 * 403 {@code ACESSO_BLOQUEADO} pela regra de {@link AcessoPorDireitos}. Com bloqueio estruturado ({@code TESTE_ENCERRADO} ou {@code ATRASO_PAGAMENTO}),
 * o código vai em {@code fieldErrors[0].field}, como o recurso do {@code PlanoException} (o corpo de erro da biblioteca não tem
 * campo extra); sem ele, {@code fieldErrors} fica nulo.
 */
public class AcessoBloqueadoException extends ForbiddenException {

    public static final String CODIGO = "ACESSO_BLOQUEADO";

    private static final long serialVersionUID = 1L;

    private final transient List<ApiError.FieldError> problemas;

    public AcessoBloqueadoException(AcessoPorDireitos.Decisao decisao) {
        this(decisao, List.of());
    }

    /** {@code extras} vão depois do motivo (que fica sempre em {@code fieldErrors[0]}); só com bloqueio estruturado. */
    public AcessoBloqueadoException(AcessoPorDireitos.Decisao decisao, List<ApiError.FieldError> extras) {
        super(decisao.motivo(), CODIGO);
        this.problemas = decisao.bloqueio() == null ? null : Stream.concat(
                Stream.of(new ApiError.FieldError(decisao.bloqueio(), decisao.motivo())), extras.stream()).toList();
    }

    public List<ApiError.FieldError> getProblemas() {
        return problemas;
    }
}
