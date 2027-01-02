package br.com.treinos.api.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Collections;
import java.util.List;
import java.util.UUID;

/**
 * O push do fim do teste grátis a um administrador: direto, fora da fila {@code push_envio} (como o {@link PushDeSatisfacao}), com o
 * texto fixo do tipo. Uma tentativa só: aviso perdido não sai atrasado. Quem chama já conferiu quem recebe e está fora de transação.
 * Nada de token nem usuário em log.
 */
@Component
public class PushDoTeste {

    private static final Logger LOG = LoggerFactory.getLogger(PushDoTeste.class);

    private final PushRepositorio fila;
    private final ExpoCliente expo;
    private final PushProperties propriedades;
    private final TransactionTemplate transacao;

    PushDoTeste(PushRepositorio fila, ExpoCliente expo, PushProperties propriedades, PlatformTransactionManager transacoes) {
        this.fila = fila;
        this.expo = expo;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public void enviar(UUID consultoriaId, UUID usuarioId, TipoDePush tipo) {
        if (!propriedades.habilitado()) {
            return;
        }
        try {
            List<String> tokens = fila.tokens(consultoriaId, usuarioId);
            if (tokens.isEmpty()) {
                return;
            }
            List<String> erros = expo.enviar(tokens, Collections.nCopies(tokens.size(), tipo),
                    Collections.nCopies(tokens.size(), tipo.corpo()));
            for (int i = 0; i < tokens.size(); i++) {
                if (PushDoExpo.DEVICE_NOT_REGISTERED.equals(erros.get(i))) {
                    String token = tokens.get(i);
                    transacao.executeWithoutResult(s -> fila.apagarTokenInvalido(consultoriaId, token));
                }
            }
        } catch (ExpoCliente.FalhaNoEnvio e) {
            LOG.warn("Push do fim do teste não enviado ({}).", e.codigo());
        } catch (RuntimeException e) {
            LOG.warn("Push do fim do teste não enviado ({}).", e.getClass().getSimpleName());
        }
    }
}
