package br.com.treinos.api.dominioemail;

import java.util.List;

/**
 * Os domínios no provedor de e-mail. Só se trabalha com o id devolvido pelo {@link #criar} da própria consultoria: nunca se
 * procura um domínio pelo nome para adotar o que já existe na conta.
 */
interface ProvedorDeDominios {

    /** Um registro que a dona do domínio cria no DNS. {@code prioridade} só no MX. */
    record RegistroDns(String finalidade, String tipo, String nome, String valor, Integer prioridade, boolean verificado) {
    }

    record DominioNoProvedor(String id, DominioDeEmail.Situacao situacao, List<RegistroDns> registros) {
    }

    enum Falha { JA_REGISTRADO, RECUSADO, NAO_ENCONTRADO, INDISPONIVEL }

    /** Só o tipo e um código curto ({@code HTTP_403}): a resposta do provedor nunca vai a log nem ao cliente. */
    class FalhaNoProvedor extends RuntimeException {
        private static final long serialVersionUID = 1L;

        private final Falha falha;

        FalhaNoProvedor(Falha falha, String codigo) {
            super(codigo, null, false, false);
            this.falha = falha;
        }

        Falha falha() {
            return falha;
        }
    }

    DominioNoProvedor criar(String dominio);

    DominioNoProvedor obter(String id);

    /** Pede a conferência do DNS; o resultado sai depois, no {@link #obter}. */
    void verificar(String id);

    /** Apagar o que já não existe não é erro. */
    void apagar(String id);
}
