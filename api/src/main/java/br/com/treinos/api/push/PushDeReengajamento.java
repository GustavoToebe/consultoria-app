package br.com.treinos.api.push;

import br.com.treinos.api.push.ExpoCliente.FalhaNoEnvio;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.UUID;

/**
 * Envio direto (fora da fila {@code push_envio}) do push de reengajamento a um aluno, para a rotina diária saber na hora se chegou
 * a algum aparelho e liberar a reserva do aviso quando não chegou. Chamado SEMPRE fora de transação; respeita
 * {@code TREINOS_PUSH_HABILITADO}. Confere o aluno de novo (ativo, não anonimizado, conta ativa), manda aos tokens dele numa
 * chamada só e apaga o token que o Expo disse não existir ({@code DeviceNotRegistered}). Nada de token, nome ou texto em log.
 */
@Component
public class PushDeReengajamento {

    private static final Logger LOG = LoggerFactory.getLogger(PushDeReengajamento.class);

    private final PushRepositorio fila;
    private final ExpoCliente expo;
    private final PushProperties propriedades;
    private final TransactionTemplate transacao;

    PushDeReengajamento(PushRepositorio fila, ExpoCliente expo, PushProperties propriedades, PlatformTransactionManager transacoes) {
        this.fila = fila;
        this.expo = expo;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    public boolean habilitado() {
        return propriedades.habilitado();
    }

    /** O usuário do aluno tem algum aparelho registrado? (Filtro barato antes de reservar o aviso.) */
    public boolean temToken(UUID consultoriaId, UUID usuarioId) {
        return !fila.tokens(consultoriaId, usuarioId).isEmpty();
    }

    /** Verdadeiro se ao menos um aparelho aceitou. Chave desligada, aluno que deixou de ser elegível, sem token ou falha: falso. */
    public boolean enviar(UUID consultoriaId, UUID usuarioId, String corpo) {
        return enviar(consultoriaId, usuarioId, TipoDePush.REENGAJAMENTO, corpo);
    }

    /** Automações: o aviso fixo de mensagem nova, fora da fila (a mensagem já está no app; este é só o toque no celular). */
    public boolean avisarMensagem(UUID consultoriaId, UUID usuarioId) {
        return enviar(consultoriaId, usuarioId, TipoDePush.MENSAGEM, TipoDePush.MENSAGEM.corpo());
    }

    /** Conversas do WhatsApp: ao membro que quem chama escolheu (e já conferiu), com o texto fixo. */
    public boolean avisarConversa(UUID consultoriaId, UUID usuarioId) {
        return propriedades.habilitado() && enviarAosAparelhos(consultoriaId, fila.tokens(consultoriaId, usuarioId),
                TipoDePush.CONVERSA, TipoDePush.CONVERSA.corpo());
    }

    private boolean enviar(UUID consultoriaId, UUID usuarioId, TipoDePush tipo, String corpo) {
        if (!propriedades.habilitado() || !fila.elegivel(consultoriaId, usuarioId)) {
            return false;
        }
        return enviarAosAparelhos(consultoriaId, fila.tokens(consultoriaId, usuarioId), tipo, corpo);
    }

    /** O envio em si; quem chama já conferiu a chave do push e se a pessoa pode receber. */
    boolean enviarAosAparelhos(UUID consultoriaId, List<String> tokens, TipoDePush tipo, String corpo) {
        if (tokens.isEmpty()) {
            return false;
        }
        // Até 5 aparelhos por usuário (PushService.MAXIMO_DE_TOKENS): sempre cabe numa chamada.
        List<String> parte = tokens.subList(0, Math.min(tokens.size(), ExpoCliente.MAXIMO_POR_CHAMADA));
        List<String> erros;
        try {
            erros = expo.enviar(parte, parte.stream().map(t -> tipo).toList(),
                    parte.stream().map(t -> corpo).toList());
        } catch (FalhaNoEnvio e) {
            LOG.warn("Push direto não enviado ({}).", e.codigo());
            return false;
        } catch (RuntimeException e) {
            LOG.warn("Push direto não enviado ({}).", e.getClass().getSimpleName());
            return false;
        }
        boolean algum = false;
        for (int i = 0; i < parte.size(); i++) {
            String erro = erros.get(i);
            if (erro == null) {
                algum = true;
            } else if (PushDoExpo.DEVICE_NOT_REGISTERED.equals(erro)) {
                String token = parte.get(i);
                try {
                    transacao.executeWithoutResult(s -> fila.apagarTokenInvalido(consultoriaId, token));
                } catch (RuntimeException e) {
                    // Limpeza de token é melhor esforço: não pode soltar a reserva de um push que já saiu.
                    LOG.warn("Token inválido não apagado ({}).", e.getClass().getSimpleName());
                }
            }
        }
        return algum;
    }
}
