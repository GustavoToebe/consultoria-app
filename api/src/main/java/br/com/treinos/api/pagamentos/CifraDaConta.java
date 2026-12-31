package br.com.treinos.api.pagamentos;

import br.com.treinos.api.security.CifraAesGcm;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Cifra o titular, a agência e o número das contas com as chaves dos pagamentos, mas com contexto próprio: um valor copiado
 * da API Key (ou de outra consultoria) não decifra aqui. Sem chave, 503.
 */
@Component
class CifraDaConta {

    private static final String SEM_CHAVE = "Não foi possível proteger ou ler os dados da conta. Contate o responsável.";

    private final CifraAesGcm cifra;

    CifraDaConta(PagamentosProperties propriedades) {
        this.cifra = new CifraAesGcm("consultoria:conta-financeira:", propriedades.chaves(), propriedades.chaveAtiva(),
                "TREINOS_PAGAMENTOS_CHAVES", "TREINOS_PAGAMENTOS_CHAVE_ATIVA");
    }

    String cifrar(UUID consultoriaId, String valor) {
        try {
            return cifra.cifrar(consultoriaId, valor);
        } catch (CifraAesGcm.Falha e) {
            throw new CifraIndisponivelException(SEM_CHAVE);
        }
    }

    String decifrar(UUID consultoriaId, String valor) {
        try {
            return cifra.decifrar(consultoriaId, valor);
        } catch (CifraAesGcm.Falha e) {
            throw new CifraIndisponivelException(SEM_CHAVE);
        }
    }
}
