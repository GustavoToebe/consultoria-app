package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.ContaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.DadosRequest;
import br.com.treinos.api.web.ValidacaoException;

import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

/**
 * Banco e dados de uma conta. A validação fica aqui, e não em anotações do DTO, para o 422 nunca repetir o valor digitado.
 */
final class RegraDosDadosDaConta {

    static final Set<String> MODALIDADES = Set.of("CORRENTE", "POUPANCA", "PAGAMENTO");

    /** O que o pedido manda fazer com cada campo: {@code null} mantém, {@code ""} apaga, o resto é o valor novo. */
    record Informados(String bancoCodigo, String modalidade, String titular, String agencia, String numero) {

        @Override
        public String toString() {
            return "Informados[]";
        }
    }

    private RegraDosDadosDaConta() {
    }

    static Informados conferir(ContaRequest r) {
        if (r.tipo() == TipoDeConta.DINHEIRO) {
            return new Informados("", "", "", "", "");
        }
        DadosRequest d = r.dados() == null ? new DadosRequest(null, null, null, null) : r.dados();
        String omitido = Boolean.TRUE.equals(r.removerDados()) ? "" : null;
        return new Informados(
                campo(r.bancoCodigo(), null, "bancoCodigo", "Escolha o banco na lista.", v -> v.matches("[0-9]{3}")),
                campo(d.modalidade(), omitido, "dados.modalidade", "Escolha o tipo de conta.", MODALIDADES::contains),
                campo(d.titular(), omitido, "dados.titular", "Use até 100 caracteres no titular.",
                        v -> v.length() <= 100 && v.chars().noneMatch(Character::isISOControl)),
                campo(d.agencia(), omitido, "dados.agencia", "Confira a agência.",
                        v -> v.matches("[0-9Xx .-]{1,10}") && digitos(v) >= 1),
                campo(d.numero(), omitido, "dados.numero", "Confira o número da conta.",
                        v -> v.matches("[0-9Xx .-]{2,20}") && digitos(v) >= 2));
    }

    /** Os últimos dígitos do número: no máximo 4, sempre escondendo ao menos a metade. */
    static String finalDaConta(String numero) {
        String limpo = numero.replaceAll("[^0-9Xx]", "");
        return limpo.substring(limpo.length() - Math.min(4, limpo.length() / 2));
    }

    private static String campo(String valor, String omitido, String campo, String mensagem, Predicate<String> vale) {
        if (valor == null) {
            return omitido;
        }
        String limpo = valor.strip();
        if (!limpo.isEmpty() && !vale.test(limpo)) {
            throw new ValidacaoException("Confira os dados da conta.", "CONTA_INVALIDA",
                    List.of(new ApiError.FieldError(campo, mensagem)));
        }
        return limpo;
    }

    private static long digitos(String valor) {
        return valor.chars().filter(Character::isDigit).count();
    }
}
