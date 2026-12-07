package br.com.treinos.api.push;

import br.com.treinos.api.push.ExpoCliente.FalhaNoEnvio;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Convite da pesquisa de satisfação: UM push por aluno convidado, fora da fila {@code push_envio} (como o {@link PushDeReengajamento}),
 * em lotes de até {@value ExpoCliente#MAXIMO_POR_CHAMADA} aparelhos por chamada ao Expo. Chamado SEMPRE fora de transação e depois do
 * commit dos convites; respeita {@code TREINOS_PUSH_HABILITADO} e só alcança quem registrou aparelho (ligou "Avisar no celular").
 * Título e corpo fixos, sem dado pessoal. Falha nunca desfaz o convite (o cartão no Início continua). Só contagens em log.
 */
@Component
public class PushDeSatisfacao {

    private static final Logger LOG = LoggerFactory.getLogger(PushDeSatisfacao.class);

    private final PushRepositorio fila;
    private final ExpoCliente expo;
    private final PushProperties propriedades;
    private final TransactionTemplate transacao;

    PushDeSatisfacao(PushRepositorio fila, ExpoCliente expo, PushProperties propriedades, PlatformTransactionManager transacoes) {
        this.fila = fila;
        this.expo = expo;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Devolve quantos aparelhos aceitaram (0 com a chave desligada, sem token ou falha). */
    public int enviar(UUID consultoriaId, List<UUID> usuarioIds) {
        if (!propriedades.habilitado() || usuarioIds.isEmpty()) {
            return 0;
        }
        List<String> tokens = new ArrayList<>();
        try {
            for (UUID usuarioId : usuarioIds) {
                if (fila.elegivel(consultoriaId, usuarioId)) {
                    tokens.addAll(fila.tokens(consultoriaId, usuarioId));
                }
            }
        } catch (RuntimeException e) {
            LOG.warn("Push da pesquisa de satisfação: tokens não lidos ({}).", e.getClass().getSimpleName());
            return 0;
        }
        int aceitos = 0;
        for (int de = 0; de < tokens.size(); de += ExpoCliente.MAXIMO_POR_CHAMADA) {
            List<String> parte = tokens.subList(de, Math.min(tokens.size(), de + ExpoCliente.MAXIMO_POR_CHAMADA));
            try {
                List<String> erros = expo.enviar(parte, parte.stream().map(t -> TipoDePush.SATISFACAO).toList(),
                        parte.stream().map(t -> TipoDePush.SATISFACAO.corpo()).toList());
                for (int i = 0; i < parte.size(); i++) {
                    String erro = erros.get(i);
                    if (erro == null) {
                        aceitos++;
                    } else if (PushDoExpo.DEVICE_NOT_REGISTERED.equals(erro)) {
                        String token = parte.get(i);
                        try {
                            transacao.executeWithoutResult(s -> fila.apagarTokenInvalido(consultoriaId, token));
                        } catch (RuntimeException e) {
                            LOG.warn("Token inválido não apagado ({}).", e.getClass().getSimpleName());
                        }
                    }
                }
            } catch (FalhaNoEnvio e) {
                LOG.warn("Push da pesquisa de satisfação não enviado ({}).", e.codigo());
            } catch (RuntimeException e) {
                LOG.warn("Push da pesquisa de satisfação não enviado ({}).", e.getClass().getSimpleName());
            }
        }
        return aceitos;
    }
}
